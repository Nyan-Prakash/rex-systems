import {spawn, spawnSync, type ChildProcess} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {cpSync, createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {createServer, type IncomingMessage, type ServerResponse} from 'node:http';
import path from 'node:path';
import {pipeline} from 'node:stream/promises';
import {fileURLToPath} from 'node:url';
import * as instagram from '../publish/instagram.ts';
import * as youtube from '../publish/youtube.ts';
import * as scripts from '../scripts/engine.ts';
import * as trials from '../trials/ledger.ts';
import {OPENING_KINDS, OPENING_LABELS, type OpeningKind} from '../openings.ts';
import * as score from '../trials/score.ts';

/**
 * Rex Systems, the web app around the editing pipeline: upload a take, watch the edit run,
 * review the result. It serves one page and a small JSON API, and runs the
 * pipeline (src/pipeline/run.ts) as a child process, one edit at a time.
 * It can also post a finished video to Instagram (src/publish/instagram.ts) and to YouTube
 * (src/publish/youtube.ts), and run tests:
 * versions of a video posted as trial reels, with their numbers read back (src/trials).
 * Local only: it listens on 127.0.0.1.
 */
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const runsDir = path.join(root, 'runs');
const uploadsDir = path.join(root, 'uploads');
if (existsSync(path.join(root, '.env'))) process.loadEnvFile(path.join(root, '.env'));
const PORT = Number(process.env.PORT ?? 4321);
mkdirSync(runsDir, {recursive: true});
mkdirSync(uploadsDir, {recursive: true});

const STEPS = ['transcribe', 'cut', 'direct', 'stage', 'matte', 'composite', 'sfx'] as const;
type Step = (typeof STEPS)[number];
/** The line each step prints when it finishes. */
const FINISHED: Record<Step, RegExp> = {
  transcribe: /^\[transcribe\] \d+ words/,
  cut: /^\[cut\] \d+ segments/,
  matte: /^\[matte\] \d+ frames/,
  direct: /^\[direct\] \d+ scenes/,
  stage: /^\[stage\] (film|no film|skipped)/,
  composite: /^\[composite\] done/,
  sfx: /^\[(sfx|done)\]/,
};

type EditSettings = {
  tightness: 'natural' | 'tight' | 'very-tight';
  removeFillers: boolean;
  animation: 'low' | 'medium' | 'high';
  /** How the animation is drawn. The app only makes the archive style now; edits made before that may be graphics or cartoon, and ones older still have none: graphics. */
  style?: 'graphics' | 'cartoon' | 'archive' | 'blueprint';
  /**
   * How the speaker is shown in the archive style. 'cutout' keeps to the green screen (the speaker cut out in front of
   * the evidence) and no camera (the evidence alone); 'mixed' also uses the full frame and half and half. Edits saved before this existed have none: mixed.
   */
  speaker?: 'mixed' | 'cutout';
  captions: boolean;
  punchIns: boolean;
  sfx: boolean;
  sfxLevel: number;
  music: boolean;
  musicLevel: number;
  film?: string;
};
const DEFAULTS: EditSettings = {tightness: 'natural', removeFillers: true, animation: 'medium', style: 'blueprint', speaker: 'cutout', captions: true, punchIns: true, sfx: true, sfxLevel: 8, music: true, musicLevel: 14};

type Job = {
  name: string;
  source: string;
  /** The script the take was filmed from, when it came through the Scripts tab. */
  script?: string;
  settings: EditSettings;
  status: 'running' | 'done' | 'failed';
  from: Step;
  /** Seconds each finished step took, and the line it printed. */
  steps: Partial<Record<Step, {seconds: number; note: string}>>;
  startedAt: number;
  finishedAt?: number;
  error?: string;
  approved?: boolean;
  /** When the creator marked the video as published. Unset means it is a draft. */
  publishedAt?: number;
  /** What the creator asked to change, newest last. */
  requests?: {at: number; text: string}[];
  /** The latest post to Instagram, or the attempt at one. */
  instagram?: InstagramPost;
  /** The latest upload to YouTube, or the attempt at one. */
  youtube?: YoutubePost;
  /** Archive style: how the first seconds move. */
  opening?: OpeningKind | 'auto';
};
type InstagramPost = {
  status: instagram.Stage | 'published' | 'failed';
  caption: string;
  /** The creator's own first comment, posted under the reel once it is up. */
  comment?: string;
  commentId?: string;
  /** Why the comment did not go up, when the reel did. */
  commentError?: string;
  /** Posted as a trial reel, which only people who do not follow the account see. */
  trial?: boolean;
  /** Which render of final.mp4 was posted (its modified time), so a later re-edit can be told apart. */
  version: number;
  startedAt: number;
  finishedAt?: number;
  username?: string;
  mediaId?: string;
  permalink?: string | null;
  error?: string;
};

type YoutubePost = {
  status: youtube.Stage | 'published' | 'failed';
  title: string;
  description: string;
  /** What was asked for at first; once it is up, what YouTube has it as. */
  privacy: youtube.Privacy;
  /** Which render of final.mp4 was posted (its modified time). */
  version: number;
  startedAt: number;
  finishedAt?: number;
  channel?: string;
  videoId?: string;
  url?: string;
  /** Something YouTube did that was not asked for, such as keeping the video private. */
  note?: string;
  error?: string;
};

const jobFile = (name: string) => path.join(runsDir, name, 'job.json');
const save = (job: Job) => writeFileSync(jobFile(job.name), JSON.stringify(job, null, 2));
const load = (name: string): Job | null => (existsSync(jobFile(name)) ? JSON.parse(readFileSync(jobFile(name), 'utf8')) : null);
const safeName = (s: string) => s.replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);
const running = new Map<string, {child: ChildProcess; log: string[]; stepStart: number}>();

/** Videos being posted to Instagram right now. */
const posting = new Set<string>();
/** Videos being uploaded to YouTube right now. */
const postingYoutube = new Set<string>();
/** Videos Instagram may fetch for the length of one post, by an unguessable path under /public. */
const shared = new Map<string, string>();
/** Connect flows in progress: the state sent to Instagram, and the video to return to. */
const connecting = new Map<string, {back: string; at: number}>();

// An edit left "running" by a server that has since stopped did not finish. Nor did a post.
for (const name of readdirSync(runsDir)) {
  let job = load(name);
  if (job?.status === 'running') save((job = {...job, status: 'failed', error: 'The app was stopped while this edit was running.', finishedAt: Date.now()}));
  if (job?.instagram && job.instagram.status !== 'published' && job.instagram.status !== 'failed')
    save({...job, instagram: {...job.instagram, status: 'failed', finishedAt: Date.now(), error: 'The app was stopped while this video was being posted. Check Instagram before posting it again.'}});
  job = load(name);
  if (job?.youtube && job.youtube.status !== 'published' && job.youtube.status !== 'failed')
    save({...job, youtube: {...job.youtube, status: 'failed', finishedAt: Date.now(), error: 'The app was stopped while this video was being uploaded. Check YouTube Studio before posting it again.'}});
}

const finalVersion = (name: string) => Math.round(statSync(path.join(runsDir, name, 'final.mp4')).mtimeMs);

/** Post a finished video to Instagram in the background, recording each stage in job.json. */
function postToInstagram(name: string, caption: string, shareToFeed: boolean, trial?: instagram.Trial, comment = '') {
  const dir = path.join(runsDir, name), final = path.join(dir, 'final.mp4');
  const update = (patch: Partial<InstagramPost>) => {
    const job = load(name)!;
    const next = {...job.instagram!, ...patch};
    save({...job, instagram: next, ...(next.status === 'published' ? {publishedAt: next.finishedAt} : {})});
  };
  save({...load(name)!, instagram: {status: 'uploading', caption, ...(comment ? {comment} : {}), ...(trial ? {trial: true} : {}), version: finalVersion(name), startedAt: Date.now()}});
  posting.add(name);
  // Instagram wants the index at the front of the file. A heavy file is also made lighter on the way: Instagram
  // compresses every video it is sent, and a smaller upload is quicker and fails less often. It is done off to the
  // side, so the app goes on answering while it runs.
  const upload = path.join(dir, 'instagram.mp4');
  const heavy = statSync(final).size / Math.max(1, videoLength(name) ?? 1) > 1_250_000;
  const lighter = heavy ? ['-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-maxrate', '8M', '-bufsize', '16M', '-pix_fmt', 'yuv420p', '-c:a', 'copy'] : ['-c', 'copy'];
  const prepared = new Promise<string>((resolve) => {
    const child = spawn('ffmpeg', ['-v', 'error', '-y', '-i', final, ...lighter, '-movflags', '+faststart', upload]);
    child.on('error', () => resolve(final));
    child.on('close', (code) => resolve(code === 0 && existsSync(upload) ? upload : final));
  });
  let stage: instagram.Stage = 'uploading';
  const key = randomBytes(24).toString('hex');
  const base = instagram.config().publicBaseUrl;
  prepared
    .then((file) =>
      instagram.publishReel({
        file,
        caption,
        shareToFeed,
        trial,
        coverMs: instagram.coverMs(existsSync(path.join(dir, 'props.json')) ? JSON.parse(readFileSync(path.join(dir, 'props.json'), 'utf8')) : null),
        publicUrl: base ? () => (shared.set(key, file), `${base}/public/${key}/reel.mp4`) : undefined,
        onStage: (s) => update({status: (stage = s)}),
      }),
    )
    .then(async (r) => {
      // The reel is up whatever becomes of the comment, so a comment that fails is a note on the post, not a failed post.
      const said = comment ? await instagram.comment(r.mediaId, comment).then((commentId) => ({commentId}), (err: Error) => ({commentError: err.message})) : {};
      return {...r, ...said};
    })
    .then(
      (r) => update({status: 'published', finishedAt: Date.now(), ...r}),
      (err: Error) => update({status: 'failed', finishedAt: Date.now(), error: err.message + (stage === 'publishing' ? '\nIt may have been posted all the same. Check Instagram before posting it again.' : '')}),
    )
    .finally(() => {
      posting.delete(name);
      shared.delete(key);
      rmSync(upload, {force: true});
    });
}

/** What the tests have shown about opening animations, for the step that chooses them. */
const openingLearned = () =>
  score
    .findings(trials.list())
    .filter((f) => f.variable === 'opening')
    .map((f) => `"${f.label}" won ${f.wins} of ${f.tests}`)
    .join('; ');

function start(job: Job) {
  const s = job.settings;
  const args = [path.join(root, 'src/pipeline/run.ts'), job.source, '--name', job.name, '--from', job.from, '--tightness', s.tightness, '--animation', s.animation, '--sfx-level', String(s.sfxLevel)];
  if (!s.removeFillers) args.push('--keep-fillers');
  if (!s.captions) args.push('--no-captions');
  if (!s.punchIns) args.push('--no-punch-ins');
  if (!s.sfx) args.push('--no-sfx');
  // Edits saved before music existed have no music setting: they get the default.
  if (s.music === false) args.push('--no-music');
  args.push('--music-level', String(s.musicLevel ?? DEFAULTS.musicLevel));
  if (s.style === 'cartoon') args.push('--style', 'cartoon');
  // The archive style shows the sources of the script the take was filmed from, when there is one.
  if (s.style === 'archive' || s.style === 'blueprint') args.push('--style', s.style, ...(job.script ? ['--script', job.script] : []), ...(job.opening ? ['--opening', job.opening, ...(openingLearned() ? ['--opening-learned', openingLearned()] : [])] : []));
  if (s.style === 'archive' && s.speaker === 'cutout') args.push('--layouts', 'cutout_over,full_animation');
  if (s.film) args.push('--film', s.film);
  const child = spawn(path.join(root, 'node_modules/.bin/tsx'), args, {cwd: root, env: process.env});
  const state = {child, log: [] as string[], stepStart: Date.now()};
  running.set(job.name, state);
  save(job);
  let buffer = '';
  const onData = (chunk: Buffer) => {
    buffer += chunk.toString();
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (!line.trim()) continue;
      state.log.push(line);
      if (state.log.length > 400) state.log.shift();
      const step = STEPS.find((st) => !job.steps[st] && FINISHED[st].test(line));
      if (step) {
        job.steps[step] = {seconds: (Date.now() - state.stepStart) / 1000, note: line.replace(/^\[\w+\] /, '')};
        state.stepStart = Date.now();
        save(job);
      }
    }
  };
  child.stdout?.on('data', onData);
  child.stderr?.on('data', onData);
  child.on('close', (code) => {
    running.delete(job.name);
    job.finishedAt = Date.now();
    job.status = code === 0 ? 'done' : 'failed';
    if (code !== 0) job.error = state.log.filter((l) => /error|failed|Usage:/i.test(l)).slice(-3).join('\n') || `The edit stopped with code ${code}.`;
    save(job);
    // The words to post it with are written as soon as there is a video to post: once for a script, shared by its versions.
    if (code === 0 && job.script) void scripts.postCopy(job.script).catch(() => {});
  });
}

/* ---------- tests: versions of a video posted as trial reels ---------- */

/** Copy what a finished trial post produced into the test's record, which is what the numbers are read from. */
function syncTrial(exp: trials.Experiment): trials.Experiment {
  for (const v of exp.variants) {
    const post = load(v.run)?.instagram;
    if (!v.mediaId && post?.trial && post.status === 'published' && post.mediaId)
      exp = trials.patch(exp.id, v.id, (x) => Object.assign(x, {mediaId: post.mediaId, permalink: post.permalink ?? null, postedAt: post.finishedAt})) ?? exp;
  }
  return exp;
}

const videoLength = (name: string): number | null => {
  const out = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path.join(runsDir, name, 'final.mp4')]);
  const n = Number(out.stdout?.toString().trim());
  return out.status === 0 && n > 0 ? Math.round(n * 10) / 10 : null;
};

/** Tests whose versions are being posted one after another right now. */
const batches = new Set<string>();
/** Post the given versions of a test as trial reels, each once the one before it has gone out. It stops at the first that fails. */
async function postAll(id: string, caption: string, runs: string[], comment = '') {
  batches.add(id);
  try {
    for (const run of runs) {
      postToInstagram(run, caption, false, 'MANUAL', comment);
      while (posting.has(run)) await new Promise((r) => setTimeout(r, 2000));
      if (load(run)?.instagram?.status !== 'published') break;
    }
  } finally {
    batches.delete(id);
  }
}

/** Trial reels posted in the last 24 hours, across every test. */
/** Upload a finished video to YouTube in the background, recording each stage in job.json. */
function postToYoutube(name: string, title: string, description: string, privacy: youtube.Privacy) {
  const update = (patch: Partial<YoutubePost>) => {
    const job = load(name)!;
    const next = {...job.youtube!, ...patch};
    // On YouTube for everyone to see counts as published; unlisted and private do not.
    save({...job, youtube: next, ...(next.status === 'published' && next.privacy === 'public' && !job.publishedAt ? {publishedAt: next.finishedAt} : {})});
  };
  save({...load(name)!, youtube: {status: 'uploading', title, description, privacy, version: finalVersion(name), startedAt: Date.now()}});
  postingYoutube.add(name);
  let stage: youtube.Stage = 'uploading';
  youtube
    .publishVideo({file: path.join(runsDir, name, 'final.mp4'), title, description, privacy, onStage: (s) => update({status: (stage = s)})})
    .then(
      (r) => update({status: 'published', finishedAt: Date.now(), ...r}),
      (err: Error) => update({status: 'failed', finishedAt: Date.now(), error: err.message + (stage === 'checking' ? '\nThe video may be on YouTube all the same. Check YouTube Studio before posting it again.' : '')}),
    )
    .finally(() => postingYoutube.delete(name));
}

const trialsToday = () => trials.list().flatMap((e) => e.variants).filter((v) => v.postedAt && Date.now() - v.postedAt < 24 * 3_600_000).length + [...posting].filter((n) => load(n)?.instagram?.trial).length;

function trialView(exp: trials.Experiment) {
  exp = syncTrial(exp);
  return {
    ...exp,
    variants: exp.variants.map((v) => {
      const job = load(v.run), final = path.join(runsDir, v.run, 'final.mp4');
      return {...v, posting: posting.has(v.run), hasFinal: existsSync(final), version: existsSync(final) ? Math.round(statSync(final).mtimeMs) : 0, failed: !v.mediaId && job?.instagram?.trial && job.instagram.status === 'failed' ? job.instagram.error ?? 'The post did not go through.' : null, stage: job?.instagram?.status ?? null};
    }),
    rows: score.rows(exp),
    verdict: score.verdict(exp),
    postedToday: trialsToday(),
    rules: score.RULES,
    next: exp.auto ? ((plan) => (plan?.test.id === exp.id ? {label: plan.variant.label, at: plan.at} : null))(postPlan()) : null,
    autoPosting: loadAuto().settings.posting,
    batch: batches.has(exp.id),
  };
}

/** Finished videos that can go into a new test: not on Instagram yet, and not in a test already. */
function testable() {
  const used = trials.inUse();
  return readdirSync(runsDir)
    .filter((n) => !used.has(n) && !running.has(n) && !posting.has(n) && existsSync(path.join(runsDir, n, 'final.mp4')))
    .map((n) => ({name: n, job: load(n), version: finalVersion(n)}))
    .filter((r) => r.job && r.job.instagram?.status !== 'published')
    .sort((a, b) => b.job!.startedAt - a.job!.startedAt)
    .map((r) => ({name: r.name, version: r.version}));
}

/* ---------- autopilot: from a filmed take to a posted, scored test, with nobody pressing anything ---------- */

type AutoSettings = {
  /** Post the versions by itself. Off until the creator turns it on. */
  posting: boolean;
  /** The hour of the day, local time, versions go out. */
  postHour: number;
  /** Who shows a winner to followers: the creator in the Instagram app, or Instagram by itself when a trial does well. */
  graduation: instagram.Trial;
  /** Post the version that did best to followers as an ordinary reel, once its test has been read at 72 hours. */
  postWinner: boolean;
};
type Production = {
  id: string;
  script: string;
  title: string;
  /** The take as uploaded. */
  source: string;
  settings: EditSettings;
  createdAt: number;
  status: 'splitting' | 'editing' | 'captioning' | 'testing' | 'done' | 'failed';
  /** What the versions differ in: the opening line that was said (one version per opening filmed), or the animation over one opening. */
  test?: 'hook' | 'opening' | 'none';
  /** A version with an opening is cut from the first version's edit: only its opening is drawn again. */
  variants: {label: string; source: string; run: string; opening?: OpeningKind | 'auto'}[];
  /** The animated versions have been added, once the first edit showed which openings fit the story. */
  expanded?: boolean;
  /** Openings that were written but not found in the take. */
  missed?: string[];
  testId?: string;
  error?: string;
  /** Why a finished take has no test. */
  note?: string;
};
type Auto = {settings: AutoSettings; productions: Production[]; lastPostError?: string};
const autoFile = process.env.REX_AUTOPILOT_FILE || path.join(root, 'autopilot.json');
const loadAuto = (): Auto => {
  const d: Partial<Auto> = existsSync(autoFile) ? JSON.parse(readFileSync(autoFile, 'utf8')) : {};
  return {...d, settings: {posting: false, postHour: 18, graduation: 'MANUAL', postWinner: false, ...d.settings}, productions: d.productions ?? []};
};
const saveAuto = (a: Auto) => writeFileSync(autoFile, JSON.stringify(a, null, 2));
/** Change one production on disk, from the newest copy. */
const patchProduction = (id: string, patch: Partial<Production>) => {
  const a = loadAuto();
  a.productions = a.productions.map((p) => (p.id === id ? {...p, ...patch} : p));
  saveAuto(a);
};
const splitting = new Set<string>();

/** Step 1: find each opening in the take and cut one source video per opening. */
function split(p: Production) {
  const hooks = scripts.takeHooks(p.script);
  const out = path.join(uploadsDir, `${p.id}-versions`);
  mkdirSync(out, {recursive: true});
  writeFileSync(path.join(out, 'hooks.json'), JSON.stringify(hooks.map((h) => h.say)));
  writeFileSync(path.join(out, 'body.txt'), scripts.loadScript(p.script)?.beats[1]?.say ?? '');
  splitting.add(p.id);
  const child = spawn(path.join(root, 'node_modules/.bin/tsx'), [path.join(root, 'src/pipeline/variants.ts'), p.source, '--hooks', path.join(out, 'hooks.json'), '--body', path.join(out, 'body.txt'), '--out', out], {cwd: root, env: process.env});
  let log = '';
  child.stdout?.on('data', (c) => (log += c));
  child.stderr?.on('data', (c) => (log += c));
  child.on('close', (code) => {
    splitting.delete(p.id);
    const plan: {found: {index: number; own?: true}[]} | null = code === 0 && existsSync(path.join(out, 'split.json')) ? JSON.parse(readFileSync(path.join(out, 'split.json'), 'utf8')) : null;
    if (!plan) {
      // Say the reason, not the last line of the crash (which is only the Node.js version).
      const why = /No space left on device|ENOSPC/.test(log) ? 'This computer has run out of disk space. Free up a few gigabytes, then upload the take again.'
        : (log.split('\n').find((l) => /^\w*Error: /.test(l.trim()))?.trim().slice(0, 300) ?? log.trim().split('\n').slice(-2).join(' '));
      return patchProduction(p.id, {status: 'failed', error: `The take could not be read. ${why}`.trim()});
    }
    // A take is always made into a video. With no written opening in it, the whole take is the one version.
    const versions = plan.found.length
      ? plan.found.map((f, i) => ({label: f.own ? (plan.found.filter((x) => x.own).length > 1 ? `your own ${plan.found.slice(0, i + 1).filter((x) => x.own).length}` : 'your own') : hooks[f.index].type, source: path.join(out, `variant-${f.index}.mp4`), letter: 'abcdefgh'[f.index]}))
      : [{label: 'your own', source: p.source, letter: 'a'}];
    // Names that are free, so an earlier take of the same script is not overwritten.
    let base = safeName(p.script).slice(0, 34);
    const letters = p.test === 'opening' ? [...'abc'] : p.test === 'none' ? ['a'] : versions.map((v) => v.letter);
    // Free on disk, and not promised to another take that is waiting its turn to be edited.
    const promised = new Set(loadAuto().productions.flatMap((x) => x.variants.map((v) => v.run)));
    for (let n = 2; letters.some((l) => existsSync(path.join(runsDir, `${base}-${l}`)) || promised.has(`${base}-${l}`)); n++) base = `${safeName(p.script).slice(0, 31)}-${n}`;
    // A test of the opening animation is made from one opening line: the first one said. Its other versions are added when this one is edited.
    // With no test asked for, it is one video and stays one: the first opening line, with the opening that fits best.
    if (p.test === 'opening' || p.test === 'none') {
      patchProduction(p.id, {status: 'editing', variants: [{label: p.test === 'none' ? 'the video' : 'best fit', source: versions[0].source, run: `${base}-a`, opening: 'auto'}], missed: []});
      return void tick();
    }
    patchProduction(p.id, {
      status: 'editing',
      variants: versions.map((v) => ({label: v.label, source: v.source, run: `${base}-${v.letter}`})),
      missed: hooks.filter((_, i) => !plan.found.some((f) => f.index === i)).map((h) => h.type),
    });
    void tick();
  });
}

/** Step 2: edit the versions one after another. Step 3: write the caption and create the test. */
function advance(p: Production) {
  if (running.size) return;
  const first = p.variants[0], firstJob = first && load(first.run);
  // The first edit chose the three openings that fit this story best, and was made with the best of them: the other two become versions.
  if (p.test === 'opening' && !p.expanded && firstJob?.status === 'done') {
    const file = path.join(runsDir, first.run, 'openings.json');
    const picked: OpeningKind[] = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')).picked ?? []).filter((k: OpeningKind) => OPENING_KINDS.includes(k)) : [];
    if (picked.length < 2) return patchProduction(p.id, {status: 'done', expanded: true, variants: [{...first, label: picked.length ? OPENING_LABELS[picked[0]] : OPENING_LABELS.evidence}], note: `${picked.length ? 'Only one opening animation fits' : 'No opening animation fits'} this story honestly, so there is one video and no test. It is under Videos, ready to post.`});
    const base = first.run.slice(0, -1);
    p = {...p, expanded: true, variants: picked.slice(0, 3).map((k, i) => (i ? {label: OPENING_LABELS[k], source: first.source, run: `${base}${'abc'[i]}`, opening: k} : {...first, label: OPENING_LABELS[k], opening: k}))};
    patchProduction(p.id, {expanded: true, variants: p.variants});
  }
  const next = p.variants.find((v) => !load(v.run));
  if (next) {
    const dir = path.join(runsDir, next.run);
    if (next !== first && next.opening && firstJob?.status === 'done') {
      // Everything but the picture is the first version's: the same cut, timeline, evidence and cutouts.
      const skip = new Set(['final.mp4', 'picture.mp4', 'instagram.mp4', 'job.json', 'props.json', 'stills.png']);
      cpSync(path.join(runsDir, first.run), dir, {recursive: true, filter: (src: string) => !skip.has(path.basename(src))});
      const kept = Object.fromEntries(Object.entries(firstJob.steps).filter(([k]) => STEPS.indexOf(k as Step) < STEPS.indexOf('composite')));
      return start({name: next.run, source: next.source, script: p.script, settings: p.settings, opening: next.opening, status: 'running', from: 'composite', steps: kept, startedAt: Date.now()});
    }
    mkdirSync(dir, {recursive: true});
    return start({name: next.run, source: next.source, script: p.script, settings: p.settings, opening: next.opening, status: 'running', from: 'transcribe', steps: {}, startedAt: Date.now()});
  }
  // An edit still marked as running is not this app's to judge: wait for it.
  if (p.variants.some((v) => load(v.run)?.status === 'running')) return;
  const ok = p.variants.filter((v) => load(v.run)?.status === 'done' && existsSync(path.join(runsDir, v.run, 'final.mp4')));
  if (!ok.length) return patchProduction(p.id, {status: 'failed', error: `The take was cut, but ${p.variants.length > 1 ? 'none of its versions' : 'it'} could not be edited. Open ${p.variants.length > 1 ? 'them' : 'it'} under Videos to see what went wrong.`});
  // One video is still a video: it is finished, there is just no test to run on it.
  if (ok.length < 2) return patchProduction(p.id, {status: 'done', note: p.test === 'none' ? 'One video, with no test, as asked. It is under Videos, ready to post.' : p.variants.length > 1 ? `Only 1 of the ${p.variants.length} versions could be edited, so there is no test. The one that worked is under Videos.` : 'The take held one opening, so there is one video and no test. It is under Videos, ready to post.'});
  patchProduction(p.id, {status: 'captioning'});
  scripts
    .postCopy(p.script)
    .then((copy) => {
      const exp = trials.create({name: p.title, variable: p.test === 'opening' ? 'opening' : 'hook', caption: instagram.captionProblem(copy.description) ? p.title : copy.description, comment: instagram.commentProblem(copy.comment) ? '' : copy.comment, auto: true, script: p.script, variants: ok.map((v) => ({run: v.run, label: v.label, lengthSec: videoLength(v.run)}))});
      patchProduction(p.id, {status: 'testing', testId: exp.id});
    })
    .catch((err: Error) => patchProduction(p.id, {status: 'failed', error: err.message}));
}

/** The next version the app would post, and when: one a day, at the posting hour, oldest test first. */
function postPlan(a = loadAuto()) {
  const all = trials.list().map(syncTrial);
  // A version whose post was tried and failed is left for the creator: it may have gone out all the same.
  const waiting = (v: trials.Variant) => !v.mediaId && !load(v.run)?.instagram?.trial && existsSync(path.join(runsDir, v.run, 'final.mp4'));
  const exp = all.filter((e) => e.auto && e.variants.some(waiting)).sort((x, y) => x.createdAt - y.createdAt)[0];
  if (!exp) return null;
  const last = Math.max(0, ...all.flatMap((e) => e.variants.map((v) => v.postedAt ?? 0)));
  // Versions go out a day apart at the same hour, so each meets the same audience.
  const at = new Date(Math.max(Date.now(), last + 20 * 3_600_000));
  const inWindow = (d: Date) => d.getHours() >= a.settings.postHour && d.getHours() < a.settings.postHour + 4;
  if (!inWindow(at)) {
    if (at.getHours() >= a.settings.postHour) at.setDate(at.getDate() + 1);
    at.setHours(a.settings.postHour, 0, 0, 0);
  }
  return {test: exp, variant: exp.variants.find(waiting)!, at: at.getTime()};
}

/**
 * The version to show followers: the best of a test the app posted, once every version has been read at 72 hours.
 * A lead inside the noise still has a best version; a test with too few views to compare has none.
 */
function winnerPlan() {
  for (const exp of trials.list().map(syncTrial).sort((x, y) => x.createdAt - y.createdAt)) {
    if (!exp.auto || exp.winnerPost || exp.variants.some((v) => v.graduatedAt || !v.mediaId)) continue;
    const v = score.verdict(exp);
    const variant = v.checkpoint === 72 && (v.state === 'clear' || v.state === 'close') ? exp.variants.find((x) => x.id === v.winner) : undefined;
    if (variant && existsSync(path.join(runsDir, variant.run, 'final.mp4'))) return {test: exp, variant};
  }
  return null;
}

let ticking = false;
/** Move everything along one step. Runs every few seconds, so each stage picks up where the last one left off. */
async function tick() {
  if (ticking) return;
  ticking = true;
  try {
    const a = loadAuto();
    // A take that is part-way through its versions is finished before the next take is begun.
    const begun = (p: Production) => p.variants.some((v) => load(v.run));
    for (const p of [...a.productions].sort((x, y) => Number(begun(y)) - Number(begun(x)))) {
      if (p.status === 'splitting' && !splitting.has(p.id)) split(p);
      else if (p.status === 'editing') advance(p);
    }
    const plan = a.settings.posting && !posting.size ? postPlan(a) : null;
    const won = a.settings.posting && a.settings.postWinner && !posting.size && !(plan && plan.at <= Date.now()) ? winnerPlan() : null;
    if (won) {
      const ig = await instagram.status();
      if (!ig.connected) saveAuto({...loadAuto(), lastPostError: ig.error ?? 'Instagram is not connected.'});
      else {
        // Recorded before the post starts: a post that fails is left for the creator, never tried twice.
        trials.save({...trials.load(won.test.id)!, winnerPost: {variant: won.variant.id, at: Date.now()}});
        postToInstagram(won.variant.run, won.test.caption, true, undefined, won.test.comment);
      }
    } else if (plan && plan.at <= Date.now()) {
      const ig = await instagram.status();
      if (!ig.connected) saveAuto({...loadAuto(), lastPostError: ig.error ?? 'Instagram is not connected.'});
      else {
        saveAuto({...loadAuto(), lastPostError: undefined});
        postToInstagram(plan.variant.run, plan.test.caption, false, a.settings.graduation, plan.test.comment);
      }
    }
  } catch (err) {
    console.error('[autopilot]', (err as Error).message);
  } finally {
    ticking = false;
  }
}
// A caption that was being written when the app stopped is written again.
saveAuto({...loadAuto(), productions: loadAuto().productions.map((p) => (p.status === 'captioning' ? {...p, status: 'editing' as const} : p))});
setInterval(() => void tick(), 15_000).unref();

/** Roughly how long an edit takes, in seconds, when there is nothing better to go on. */
const TYPICAL = {full: 25 * 60, clone: 6 * 60};
/** A take in the works, as the Tests screen draws it: each version, the step it is on, and how long is left. */
function productionView(p: Production) {
  const working = p.status === 'splitting' || p.status === 'editing' || p.status === 'captioning';
  const first = p.variants[0] && load(p.variants[0].run);
  const fullSec = first?.status === 'done' ? Object.values(first.steps).reduce((n, st) => n + (st?.seconds ?? 0), 0) : TYPICAL.full;
  const versions = p.variants.map((v, i) => {
    const job = load(v.run), final = path.join(runsDir, v.run, 'final.mp4'), live = running.has(v.run);
    const state = live ? 'editing' : job?.status ?? (working ? 'waiting' : 'deleted');
    const expected = i === 0 ? fullSec : TYPICAL.clone;
    const elapsed = live && job ? (Date.now() - job.startedAt) / 1000 : 0;
    return {
      label: v.label, run: v.run, state,
      hasFinal: existsSync(final), version: existsSync(final) ? Math.round(statSync(final).mtimeMs) : 0,
      // The step being worked on: the first one this edit has not finished.
      step: live && job ? STEPS.find((st) => STEPS.indexOf(st) >= STEPS.indexOf(job.from) && !job.steps[st]) ?? null : null,
      elapsedSec: Math.round(elapsed),
      leftSec: state === 'editing' ? Math.max(60, Math.round(expected - elapsed)) : state === 'waiting' ? expected : 0,
      error: state === 'failed' ? job?.error ?? null : null,
    };
  });
  // Before the first edit has chosen its openings, the other two versions are still to come.
  const toCome = working && p.test === 'opening' && !p.expanded ? 2 : 0;
  const file = p.variants[0] ? path.join(runsDir, p.variants[0].run, 'openings.json') : '';
  const chosen: {picked?: OpeningKind[]; fit?: Record<string, number>} | null = p.test === 'opening' && file && existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
  return {
    id: p.id, title: p.title, status: p.status, test: p.test ?? 'hook', error: p.error ?? null, note: p.note ?? null, missed: p.missed ?? [], createdAt: p.createdAt,
    versions, toCome,
    leftSec: working ? versions.reduce((n, v) => n + v.leftSec, 0) + toCome * TYPICAL.clone + (p.status === 'splitting' ? TYPICAL.full + 60 : 0) : 0,
    // How well each opening template fits this story, best first, and which were chosen.
    fit: chosen?.fit ? OPENING_KINDS.filter((k) => chosen.fit![k] != null).map((k) => ({label: OPENING_LABELS[k], score: chosen.fit![k], picked: (chosen.picked ?? []).includes(k)})).sort((x, y) => y.score - x.score) : [],
  };
}

function autoView() {
  const a = loadAuto(), plan = postPlan(a);
  return {
    settings: a.settings,
    lastPostError: a.lastPostError ?? null,
    next: plan && {test: plan.test.id, name: plan.test.name, label: plan.variant.label, at: plan.at},
    productions: a.productions.filter((p) => p.status !== 'testing').map(productionView),
    scripts: scripts.listScripts().filter((s) => s.status === 'ready' && scripts.takeHooks(s.id).length).map((s) => ({id: s.id, title: s.title})),
  };
}

// What the tests have shown about openings goes back into how the next ones are written.
/** How the stories already tested did: for each test read at 72 hours, the share of the video watched, averaged over its versions. The ideas page sets these beside ideas of the same kind. */
function testedStories() {
  return trials.list().flatMap((e) => {
    const s = e.script ? scripts.loadScript(e.script) : null;
    if (!s || score.snapshot(e).checkpoint !== 72) return [];
    const xs = score.rows(e).flatMap((r) => (r.watchedPct == null ? [] : [r.watchedPct]));
    return xs.length ? [{title: s.idea.title, kind: s.idea.kind, engine: s.idea.engine, watchedPct: xs.reduce((a, b) => a + b, 0) / xs.length}] : [];
  });
}

scripts.setLearned(() =>
  score
    .findings(trials.list())
    .filter((f) => f.variable === 'hook')
    .map((f) => `"${f.label}" won ${f.wins} of ${f.tests}`)
    .join('; '),
);

let collecting = false;
/**
 * Read the numbers for posted trial reels: by itself at each checkpoint (24 and 72 hours
 * after posting), or for one test straight away when the creator asks.
 */
async function collect(only?: string) {
  if (collecting) return;
  collecting = true;
  try {
    for (const listed of trials.list()) {
      if (only && listed.id !== only) continue;
      for (const v of syncTrial(listed).variants) {
        if (!v.mediaId || !v.postedAt) continue;
        const checkpoints: (trials.Checkpoint | null)[] = only ? [null] : trials.due(v, Date.now());
        if (!checkpoints.length) continue;
        try {
          const metrics = await instagram.insights(v.mediaId);
          const at = Date.now(), hours = Math.round(((at - v.postedAt) / 3_600_000) * 10) / 10;
          trials.patch(listed.id, v.id, (x) => {
            x.readings.push(...checkpoints.map((checkpoint) => ({at, hours, checkpoint, metrics})));
            delete x.readError;
          });
        } catch (err) {
          trials.patch(listed.id, v.id, (x) => (x.readError = (err as Error).message));
        }
      }
    }
  } finally {
    collecting = false;
  }
}
setInterval(() => void collect(), 10 * 60_000).unref();
setTimeout(() => void collect(), 5000).unref();

function view(name: string) {
  const job = load(name);
  const dir = path.join(runsDir, name);
  const read = <T,>(f: string): T | null => (existsSync(path.join(dir, f)) ? JSON.parse(readFileSync(path.join(dir, f), 'utf8')) : null);
  const cut = read<{durationMs: number; segments: unknown[]; removed: {fillers: number; retakeWords: number; silenceMs: number}}>('cut.json');
  const timeline = read<{directedBy: string; scenes: unknown[]}>('timeline.json');
  const sfx = read<unknown[]>('sfx.json');
  const music = read<{track: string}>('music.json');
  const final = path.join(dir, 'final.mp4');
  return {
    name,
    job,
    live: running.has(name),
    posting: posting.has(name),
    postingYoutube: postingYoutube.has(name),
    log: running.get(name)?.log.slice(-12) ?? [],
    hasFinal: existsSync(final),
    version: existsSync(final) ? Math.round(statSync(final).mtimeMs) : 0,
    hasStills: existsSync(path.join(dir, 'stills.png')),
    cut: cut && {seconds: cut.durationMs / 1000, segments: cut.segments.length, ...cut.removed},
    scenes: timeline?.scenes.length ?? null,
    directedBy: timeline?.directedBy ?? null,
    sfxCues: sfx?.length ?? null,
    music: music?.track ?? null,
    /** The title, description and first comment written for this video's script. */
    copy: job?.script ? scripts.savedCopy(job.script) : null,
    writingCopy: !!job?.script && scripts.copyBusy(job.script),
    canWriteCopy: !!job?.script && !!scripts.loadScript(job.script)?.beats.length,
  };
}

const json = (res: ServerResponse, code: number, body: unknown) => {
  res.writeHead(code, {'content-type': 'application/json'});
  res.end(JSON.stringify(body));
};
async function body<T>(req: IncomingMessage): Promise<T> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  return JSON.parse(Buffer.concat(chunks).toString() || '{}');
}

/** Send a file, honouring Range so the video can be scrubbed. */
function sendFile(req: IncomingMessage, res: ServerResponse, file: string, type: string) {
  if (!existsSync(file)) return json(res, 404, {error: 'Not found'});
  const size = statSync(file).size;
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  if (!m) {
    res.writeHead(200, {'content-type': type, 'content-length': size, 'accept-ranges': 'bytes', 'cache-control': 'no-store'});
    return void createReadStream(file).pipe(res);
  }
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (start > end || start >= size) return void res.writeHead(416, {'content-range': `bytes */${size}`}).end();
  res.writeHead(206, {'content-type': type, 'content-length': end - start + 1, 'content-range': `bytes ${start}-${end}/${size}`, 'accept-ranges': 'bytes', 'cache-control': 'no-store'});
  createReadStream(file, {start, end}).pipe(res);
}

/** The earliest step a change of settings makes stale. */
function redoFrom(before: EditSettings, after: EditSettings): Step | null {
  if (before.tightness !== after.tightness || before.removeFillers !== after.removeFillers) return 'cut';
  if (before.animation !== after.animation) return 'direct';
  // The archive style has a timeline of its own, with its screenshots, so going to or from it starts at the director.
  const evidenced = (s: EditSettings) => s.style === 'archive' || s.style === 'blueprint';
  if ((before.style ?? 'graphics') !== (after.style ?? 'graphics') && (evidenced(before) || evidenced(after))) return 'direct';
  // How the speaker is shown is the archive director's choice of layouts, so it starts there too.
  if (after.style === 'archive' && (before.speaker ?? 'mixed') !== (after.speaker ?? 'mixed')) return 'direct';
  // A change of style needs its film staged, or the cutouts its scenes show: both come before the composite.
  if ((before.style ?? 'graphics') !== (after.style ?? 'graphics') || before.film !== after.film) return 'stage';
  if (before.captions !== after.captions || before.punchIns !== after.punchIns) return 'composite';
  if (before.sfx !== after.sfx || before.sfxLevel !== after.sfxLevel || before.music !== after.music || before.musicLevel !== after.musicLevel) return 'sfx';
  return null;
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);

    // Reached through a tunnel (PUBLIC_BASE_URL), the app shows the internet only what Instagram needs.
    const host = (req.headers.host ?? '').replace(/:\d+$/, '');
    // REX_TRUSTED_HOST names one more address the whole app answers at: this machine's private
    // Tailscale name, so the creator's own devices can use it. Never through a Cloudflare tunnel.
    const trusted = (process.env.REX_TRUSTED_HOST ?? '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/[:/].*$/, '');
    const viaCloudflare = Boolean(req.headers['cf-ray'] || req.headers['cf-connecting-ip']);
    const local =
      (['localhost', '127.0.0.1', '[::1]'].includes(host) && !req.headers['x-forwarded-for'] && !req.headers['x-forwarded-host']) ||
      (trusted !== '' && host.toLowerCase() === trusted && !viaCloudflare);

    if (parts[0] === 'public' && parts.length === 3 && req.method === 'GET' && shared.has(parts[1])) return sendFile(req, res, shared.get(parts[1])!, 'video/mp4');

    // Instagram sends the creator back here once they have allowed the app.
    if (parts[0] === 'auth' && parts[1] === 'instagram' && parts[2] === 'callback' && req.method === 'GET') {
      const flow = connecting.get(url.searchParams.get('state') ?? '');
      const code = url.searchParams.get('code');
      const page = (message: string) => res.writeHead(400, {'content-type': 'text/html; charset=utf-8'}).end(`<!doctype html><meta charset="utf-8"><title>Rex Systems</title><body style="font:16px system-ui;max-width:32rem;margin:4rem auto;padding:0 1rem"><h1>Instagram was not connected</h1><p>${message.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`)}</p><p><a href="http://localhost:${PORT}/">Back to Rex Systems</a></p>`);
      if (!flow || Date.now() - flow.at > 15 * 60_000) return void page('This sign-in did not start from this app, or it took too long. Start again from the video.');
      connecting.delete(url.searchParams.get('state')!);
      if (!code) return void page(url.searchParams.get('error_description') ?? 'Instagram did not grant access.');
      try {
        await instagram.connectWithCode(code);
      } catch (err) {
        return void page((err as Error).message);
      }
      return void res.writeHead(302, {location: `http://localhost:${PORT}/#/${flow.back ? `edit/${encodeURIComponent(flow.back)}` : ''}`}).end();
    }

    if (!local) return json(res, 404, {error: 'Not found'});

    if (parts[0] === 'auth' && parts[1] === 'instagram' && parts.length === 2 && req.method === 'GET') {
      if (!(await instagram.status()).canConnect) return json(res, 409, {error: 'Set META_APP_ID, META_APP_SECRET and META_LOGIN_CONFIG_ID in .env first.'});
      const state = randomBytes(24).toString('hex');
      connecting.set(state, {back: safeName(url.searchParams.get('back') ?? ''), at: Date.now()});
      return void res.writeHead(302, {location: instagram.authorizeUrl(state)}).end();
    }

    // Google sends the creator back here, on this machine, once they have allowed the app.
    if (parts[0] === 'auth' && parts[1] === 'youtube' && parts[2] === 'callback' && req.method === 'GET') {
      const flow = connecting.get(url.searchParams.get('state') ?? '');
      const code = url.searchParams.get('code');
      const page = (message: string) => res.writeHead(400, {'content-type': 'text/html; charset=utf-8'}).end(`<!doctype html><meta charset="utf-8"><title>Rex Systems</title><body style="font:16px system-ui;max-width:32rem;margin:4rem auto;padding:0 1rem"><h1>YouTube was not connected</h1><p>${message.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`)}</p><p><a href="http://localhost:${PORT}/">Back to Rex Systems</a></p>`);
      if (!flow || Date.now() - flow.at > 15 * 60_000) return void page('This sign-in did not start from this app, or it took too long. Start again from the video.');
      connecting.delete(url.searchParams.get('state')!);
      if (!code) return void page(url.searchParams.get('error') === 'access_denied' ? 'Google did not grant access.' : url.searchParams.get('error') ?? 'Google did not grant access.');
      try {
        await youtube.connectWithCode(code);
      } catch (err) {
        return void page((err as Error).message);
      }
      return void res.writeHead(302, {location: `http://localhost:${PORT}/#/${flow.back ? `edit/${encodeURIComponent(flow.back)}` : ''}`}).end();
    }
    if (parts[0] === 'auth' && parts[1] === 'youtube' && parts.length === 2 && req.method === 'GET') {
      if (!youtube.status().canConnect) return json(res, 409, {error: 'Set YOUTUBE_CLIENT_ID and YOUTUBE_CLIENT_SECRET in .env first, then restart the app.'});
      const state = randomBytes(24).toString('hex');
      connecting.set(state, {back: safeName(url.searchParams.get('back') ?? ''), at: Date.now()});
      return void res.writeHead(302, {location: youtube.authorizeUrl(state)}).end();
    }

    if (req.method === 'GET' && parts.length === 0) return sendFile(req, res, path.join(root, 'src/server/ui.html'), 'text/html; charset=utf-8');

    if (parts[0] === 'media' && parts.length === 3 && req.method === 'GET') {
      const types: Record<string, string> = {'final.mp4': 'video/mp4', 'stills.png': 'image/png', 'thumb.jpg': 'image/jpeg'};
      const name = safeName(parts[1]);
      if (!types[parts[2]] || name !== parts[1]) return json(res, 404, {error: 'Not found'});
      if (parts[2] === 'thumb.jpg') {
        // A frame from one second in, made once per version of the edit.
        const final = path.join(runsDir, name, 'final.mp4'), thumb = path.join(runsDir, name, 'thumb.jpg');
        if (existsSync(final) && (!existsSync(thumb) || statSync(thumb).mtimeMs < statSync(final).mtimeMs))
          spawnSync('ffmpeg', ['-v', 'error', '-y', '-ss', '1', '-i', final, '-frames:v', '1', '-vf', 'scale=216:-2', thumb]);
      }
      return sendFile(req, res, path.join(runsDir, name, parts[2]), types[parts[2]]);
    }

    if (parts[0] !== 'api') return json(res, 404, {error: 'Not found'});

    if (parts[1] === 'instagram' && parts.length === 2 && req.method === 'GET') return json(res, 200, {...(await instagram.status()), limits: instagram.LIMITS});
    if (parts[1] === 'instagram' && parts[2] === 'disconnect' && req.method === 'POST') {
      if (posting.size) return json(res, 409, {error: 'A video is being posted. Wait for it to finish.'});
      instagram.disconnect();
      return json(res, 200, await instagram.status());
    }

    if (parts[1] === 'youtube' && parts.length === 2 && req.method === 'GET') return json(res, 200, {...youtube.status(), limits: youtube.LIMITS});
    if (parts[1] === 'youtube' && parts[2] === 'disconnect' && req.method === 'POST') {
      if (postingYoutube.size) return json(res, 409, {error: 'A video is being uploaded. Wait for it to finish.'});
      youtube.disconnect();
      return json(res, 200, youtube.status());
    }

    if (parts[1] === 'runs' && parts.length === 2 && req.method === 'GET') {
      const names = readdirSync(runsDir).filter((n) => statSync(path.join(runsDir, n)).isDirectory());
      const list = names.map(view).sort((a, b) => (b.job?.startedAt ?? 0) - (a.job?.startedAt ?? 0));
      return json(res, 200, {runs: list, busy: [...running.keys()][0] ?? null, defaults: DEFAULTS});
    }

    // Upload: the take is the request body, so a large file is streamed to disk and never held in memory.
    if (parts[1] === 'upload' && req.method === 'PUT') {
      const original = url.searchParams.get('filename') ?? 'take.mp4';
      const ext = (path.extname(original).toLowerCase().match(/^\.(mp4|mov|m4v|webm|mkv)$/) ?? [])[0];
      if (!ext) return json(res, 400, {error: 'Upload a video file: mp4, mov, m4v, webm or mkv.'});
      const id = `${Date.now()}-${safeName(path.basename(original, ext)) || 'take'}${ext}`;
      await pipeline(req, createWriteStream(path.join(uploadsDir, id)));
      return json(res, 200, {upload: id, suggestedName: safeName(path.basename(original, ext)) || 'take'});
    }

    if (parts[1] === 'runs' && parts.length === 2 && req.method === 'POST') {
      const b = await body<{upload: string; name: string; settings: Partial<EditSettings>}>(req);
      const source = path.join(uploadsDir, path.basename(b.upload ?? ''));
      const name = safeName(b.name ?? '');
      if (!b.upload || !existsSync(source)) return json(res, 400, {error: 'Upload a take first.'});
      if (!name) return json(res, 400, {error: 'Give the edit a name.'});
      if (existsSync(path.join(runsDir, name))) return json(res, 409, {error: `There is already an edit called "${name}". Pick another name.`});
      if (running.size) return json(res, 409, {error: `"${[...running.keys()][0]}" is still editing. One edit runs at a time.`});
      mkdirSync(path.join(runsDir, name), {recursive: true});
      start({name, source, settings: {...DEFAULTS, ...b.settings}, status: 'running', from: 'transcribe', steps: {}, startedAt: Date.now()});
      return json(res, 200, {name});
    }

    // The scripts engine: the niche, five ideas, and the scripts written from them.
    if (parts[1] === 'niche' && parts.length === 2) {
      if (req.method === 'GET') return json(res, 200, {text: scripts.niche()});
      if (req.method === 'PUT') {
        const b = await body<{text?: string}>(req);
        if (!b.text?.trim()) return json(res, 400, {error: 'The niche cannot be empty.'});
        scripts.saveNiche(b.text);
        return json(res, 200, {text: scripts.niche()});
      }
    }
    if (parts[1] === 'ideas' || parts[1] === 'scripts') {
      try {
        if (parts[1] === 'ideas' && parts.length === 2 && req.method === 'GET') return json(res, 200, {...scripts.ideasView(), scripts: scripts.listScripts(), tested: testedStories()});
        if (parts[1] === 'ideas' && parts[2] === 'regenerate' && req.method === 'POST') {
          const b = await body<{id?: string; note?: string; add?: boolean; five?: boolean}>(req);
          scripts.regenerate(b.id ?? null, b.note ?? '', b.add === true, b.five === true);
          return json(res, 200, scripts.ideasView());
        }
        if (parts[1] === 'ideas' && parts[2] === 'enrich' && parts.length === 3 && req.method === 'POST') {
          scripts.enrich();
          return json(res, 200, scripts.ideasView());
        }
        if (parts[1] === 'ideas' && parts[3] === 'reject' && req.method === 'POST') {
          scripts.removeIdea(parts[2], (await body<{why?: string}>(req)).why ?? '');
          return json(res, 200, scripts.ideasView());
        }
        if (parts[1] === 'ideas' && parts[3] === 'star' && req.method === 'POST') {
          scripts.starIdea(parts[2], (await body<{on?: boolean}>(req)).on === true);
          return json(res, 200, scripts.ideasView());
        }
        if (parts[1] === 'ideas' && parts.length === 3 && req.method === 'DELETE') {
          scripts.removeIdea(parts[2]);
          return json(res, 200, scripts.ideasView());
        }
        if (parts[1] === 'ideas' && parts[3] === 'pick' && req.method === 'POST') return json(res, 200, {script: scripts.pick(parts[2])});
        if (parts[1] === 'scripts' && parts.length >= 3) {
          const id = safeName(parts[2]);
          if (id !== parts[2] || !scripts.loadScript(id)) return json(res, 404, {error: 'No such script.'});
          if (parts.length === 3 && req.method === 'DELETE') {
            if (loadAuto().productions.some((p) => p.script === id && p.status !== 'failed' && p.status !== 'done')) return json(res, 409, {error: 'A take of this script is still being edited. Delete it when that has finished.'});
            scripts.removeScript(id);
            return json(res, 200, {deleted: id});
          }
          if (parts.length === 3 && req.method === 'PUT') scripts.edit(id, (await body<{beats: scripts.Beat[]}>(req)).beats);
          else if (parts[3] === 'rewrite' && req.method === 'POST') scripts.rewrite(id, (await body<{note?: string}>(req)).note ?? '');
          else if (parts[3] === 'openings' && req.method === 'POST') scripts.openings(id);
          else if (parts[3] === 'star' && req.method === 'POST') scripts.star(id, (await body<{on?: boolean}>(req)).on === true);
          else if (parts[3] === 'stage' && req.method === 'POST') scripts.setStage(id, (await body<{stage: scripts.Column}>(req)).stage);
          else if (parts[3] === 'undo' && req.method === 'POST') scripts.undo(id);
          else if (parts[3] === 'chat' && req.method === 'POST') scripts.chat(id, (await body<{message?: string}>(req)).message ?? '');
          else if (!(parts.length === 3 && req.method === 'GET')) return json(res, 404, {error: 'Not found'});
          return json(res, 200, scripts.scriptView(id));
        }
      } catch (err) {
        return json(res, 409, {error: (err as Error).message});
      }
      return json(res, 404, {error: 'Not found'});
    }

    if (parts[1] === 'autopilot' && parts.length === 2) {
      if (req.method === 'PUT') {
        const b = await body<Partial<AutoSettings>>(req), a = loadAuto();
        if (typeof b.posting === 'boolean') a.settings.posting = b.posting;
        if (Number.isInteger(b.postHour) && b.postHour! >= 0 && b.postHour! <= 20) a.settings.postHour = b.postHour!;
        if (b.graduation === 'MANUAL' || b.graduation === 'SS_PERFORMANCE') a.settings.graduation = b.graduation;
        if (typeof b.postWinner === 'boolean') a.settings.postWinner = b.postWinner;
        saveAuto(a);
      } else if (req.method !== 'GET') return json(res, 404, {error: 'Not found'});
      return json(res, 200, autoView());
    }
    // A take of a script: the app cuts it into a version per opening, edits them, and tests them.
    if (parts[1] === 'productions' && parts.length === 2 && req.method === 'POST') {
      const b = await body<{upload?: string; script?: string; test?: string; settings?: Partial<EditSettings>}>(req);
      const source = path.join(uploadsDir, path.basename(b.upload ?? ''));
      const script = scripts.loadScript(safeName(b.script ?? ''));
      if (!b.upload || !existsSync(source)) return json(res, 400, {error: 'Upload a take first.'});
      const test = b.test === 'opening' ? ('opening' as const) : b.test === 'none' ? ('none' as const) : ('hook' as const);
      if (!script || scripts.takeHooks(script.id).length < 2) return json(res, 400, {error: 'Pick a script that has its three openings written.'});
      const p: Production = {id: `${Date.now().toString(36)}${randomBytes(2).toString('hex')}`, script: script.id, title: script.idea.title, source, test, settings: {...DEFAULTS, ...b.settings, ...(test !== 'hook' ? {style: b.settings?.style === 'blueprint' ? ('blueprint' as const) : ('archive' as const)} : {})}, createdAt: Date.now(), status: 'splitting', variants: []};
      const a = loadAuto();
      saveAuto({...a, productions: [...a.productions, p]});
      void tick();
      return json(res, 200, {id: p.id});
    }
    if (parts[1] === 'productions' && parts.length === 3 && req.method === 'DELETE') {
      const a = loadAuto(), p = a.productions.find((x) => x.id === parts[2]);
      if (!p) return json(res, 404, {error: 'Not found'});
      if (p.status !== 'failed' && p.status !== 'done') return json(res, 409, {error: 'This take is still being worked on.'});
      saveAuto({...a, productions: a.productions.filter((x) => x.id !== p.id)});
      return json(res, 200, autoView());
    }

    // Tests: versions of a video posted as trial reels, and what their numbers say.
    if (parts[1] === 'trials') {
      if (parts.length === 2 && req.method === 'GET') {
        const all = trials.list().map(syncTrial);
        return json(res, 200, {tests: all.map((e) => ({id: e.id, name: e.name, variable: e.variable, createdAt: e.createdAt, labels: e.variants.map((v) => v.label), posted: e.variants.filter((v) => v.mediaId).length, verdict: score.verdict(e)})), findings: score.findings(all), videos: testable(), variables: trials.VARIABLES, limits: instagram.LIMITS});
      }
      if (parts.length === 2 && req.method === 'POST') {
        const b = await body<Parameters<typeof trials.create>[0]>(req);
        const ok = new Set(testable().map((v) => v.name));
        const bad = (b.variants ?? []).find((v) => !ok.has(v.run ?? ''));
        if (bad) return json(res, 400, {error: `"${bad.run ?? ''}" is not a finished video that can be tested.`});
        const problem = instagram.captionProblem((b.caption ?? '').trim()) ?? instagram.commentProblem((b.comment ?? '').trim());
        if (problem) return json(res, 400, {error: problem});
        try {
          return json(res, 200, {id: trials.create({...b, variants: (b.variants ?? []).map((v) => ({...v, lengthSec: videoLength(v.run!)}))}).id});
        } catch (err) {
          return json(res, 400, {error: (err as Error).message});
        }
      }
      const exp = trials.load(parts[2] ?? '');
      if (!exp) return json(res, 404, {error: 'No such test.'});
      if (parts.length === 3 && req.method === 'GET') return json(res, 200, trialView(exp));
      if (parts.length === 3 && req.method === 'DELETE') {
        if (exp.variants.some((v) => posting.has(v.run))) return json(res, 409, {error: 'A version is being posted. Wait for it to finish.'});
        trials.remove(exp.id);
        return json(res, 200, {ok: true});
      }
      // Every version not yet posted, one after another, as trial reels.
      if (parts[3] === 'post-all' && req.method === 'POST') {
        const waiting = syncTrial(exp).variants.filter((x) => !x.mediaId && !load(x.run)?.instagram?.trial && existsSync(path.join(runsDir, x.run, 'final.mp4')));
        if (!waiting.length) return json(res, 409, {error: 'Every version of this test has been posted, or tried.'});
        if (batches.has(exp.id) || posting.size) return json(res, 409, {error: 'A video is being posted right now. Wait for it to finish.'});
        if (waiting.some((x) => running.has(x.run))) return json(res, 409, {error: 'A version is still editing.'});
        if (trialsToday() + waiting.length > score.RULES.perDay) return json(res, 409, {error: `That would make more than ${score.RULES.perDay} trial reels in 24 hours. More than that splits the views thin, and Instagram has paused trial reels on accounts that post many in a day.`});
        if (!(await instagram.status()).connected) return json(res, 409, {error: 'Connect Instagram first.'});
        void postAll(exp.id, exp.caption, waiting.map((x) => x.run), exp.comment);
        return json(res, 200, trialView(trials.load(exp.id)!));
      }
      if (parts[3] === 'refresh' && req.method === 'POST') {
        if (!exp.variants.some((v) => v.mediaId) && !syncTrial(exp).variants.some((v) => v.mediaId)) return json(res, 409, {error: 'Nothing in this test has been posted yet.'});
        if (collecting) return json(res, 409, {error: 'Numbers are being read right now. Try again in a moment.'});
        await collect(exp.id);
        return json(res, 200, trialView(trials.load(exp.id)!));
      }
      const v = parts[3] === 'variants' ? syncTrial(exp).variants.find((x) => x.id === parts[4]) : null;
      if (!v) return json(res, 404, {error: 'Not found'});
      if (parts[5] === 'graduated' && req.method === 'POST') {
        const on = (await body<{on?: boolean}>(req)).on !== false;
        if (!v.mediaId) return json(res, 409, {error: 'This version has not been posted.'});
        trials.patch(exp.id, v.id, (x) => (on ? (x.graduatedAt = Date.now()) : delete x.graduatedAt));
        return json(res, 200, trialView(trials.load(exp.id)!));
      }
      // Post one version as a trial reel. Whether followers ever see it stays the creator's call, in the Instagram app.
      if (parts[5] === 'post' && req.method === 'POST') {
        const vjob = load(v.run);
        if (v.mediaId || vjob?.instagram?.status === 'published') return json(res, 409, {error: 'This version is already on Instagram.'});
        if (running.has(v.run)) return json(res, 409, {error: 'This video is still editing.'});
        if (posting.has(v.run)) return json(res, 409, {error: 'This version is already being posted.'});
        if (!vjob || !existsSync(path.join(runsDir, v.run, 'final.mp4'))) return json(res, 409, {error: 'The video for this version is no longer here.'});
        if (trialsToday() >= score.RULES.perDay) return json(res, 409, {error: `${score.RULES.perDay} trial reels have gone out in the last 24 hours. More than that splits the views thin, and Instagram has paused trial reels on accounts that post many in a day. Post this one tomorrow.`});
        if (!(await instagram.status()).connected) return json(res, 409, {error: 'Connect Instagram first.'});
        postToInstagram(v.run, exp.caption, false, 'MANUAL', exp.comment);
        return json(res, 200, trialView(trials.load(exp.id)!));
      }
      return json(res, 404, {error: 'Not found'});
    }

    const name = safeName(parts[2] ?? '');
    if (parts[1] !== 'runs' || !name || name !== parts[2] || !existsSync(path.join(runsDir, name))) return json(res, 404, {error: 'No such edit.'});

    if (parts.length === 3 && req.method === 'GET') return json(res, 200, view(name));

    // Delete a video. Its folder is moved to .trash/runs rather than erased, so it can be put back by hand.
    if (parts.length === 3 && req.method === 'DELETE') {
      if (running.has(name)) return json(res, 409, {error: 'This video is still editing. Stop the edit first.'});
      if (posting.has(name)) return json(res, 409, {error: 'This video is being posted to Instagram. Wait for it to finish.'});
      if (postingYoutube.has(name)) return json(res, 409, {error: 'This video is being uploaded to YouTube. Wait for it to finish.'});
      // A version that goes missing while its take is being worked on would be edited all over again.
      const take = loadAuto().productions.find((p) => ['splitting', 'editing', 'captioning'].includes(p.status) && p.variants.some((v) => v.run === name));
      if (take) return json(res, 409, {error: `The app is still editing the versions of "${take.title}". Delete this one when they have finished.`});
      const test = trials.list().map(syncTrial).find((e) => e.variants.some((v) => v.run === name && !v.mediaId));
      if (test) return json(res, 409, {error: `This video is a version in the test "${test.name}" and has not been posted yet. Delete the test first.`});
      const trash = path.join(root, '.trash', 'runs');
      mkdirSync(trash, {recursive: true});
      renameSync(path.join(runsDir, name), path.join(trash, `${name}-${Date.now().toString(36)}`));
      // A finished take with none of its videos left has nothing more to say.
      const a = loadAuto();
      saveAuto({...a, productions: a.productions.filter((p) => !((p.status === 'done' || p.status === 'failed') && p.variants.length && p.variants.every((v) => !existsSync(path.join(runsDir, v.run)))))});
      return json(res, 200, {deleted: name});
    }

    const job = load(name);
    if (!job) return json(res, 409, {error: 'This edit was made outside the app, so the app does not know its take.'});

    if (parts[3] === 'approve' && req.method === 'POST') {
      const b = await body<{approved: boolean}>(req);
      save({...job, approved: b.approved !== false});
      return json(res, 200, view(name));
    }

    // Write the title, description and first comment again. It answers when they are written.
    if (parts[3] === 'copy' && req.method === 'POST') {
      if (!job.script || !scripts.loadScript(job.script)?.beats.length) return json(res, 409, {error: 'This video has no script, so there are no verified facts to write from.'});
      await scripts.postCopy(job.script, !scripts.copyBusy(job.script));
      return json(res, 200, view(name));
    }

    // Post the finished video to Instagram as a Reel. It answers at once; the post carries on in the background.
    if (parts[3] === 'instagram' && req.method === 'POST') {
      const b = await body<{caption?: string; comment?: string; shareToFeed?: boolean}>(req);
      const caption = (b.caption ?? '').trim(), comment = (b.comment ?? '').trim();
      if (running.has(name)) return json(res, 409, {error: 'This video is still editing.'});
      if (posting.has(name)) return json(res, 409, {error: 'This video is already being posted.'});
      if (!existsSync(path.join(runsDir, name, 'final.mp4'))) return json(res, 409, {error: 'There is no finished video to post yet.'});
      if (job.instagram?.status === 'published' && job.instagram.version === finalVersion(name)) return json(res, 409, {error: 'This version of the video is already on Instagram.'});
      if (trials.inUse().has(name)) return json(res, 409, {error: 'This video is part of a test. Post it from the test, so it goes out as a trial reel.'});
      const problem = instagram.captionProblem(caption) ?? instagram.commentProblem(comment);
      if (problem) return json(res, 400, {error: problem});
      if (!(await instagram.status()).connected) return json(res, 409, {error: 'Connect Instagram first.'});
      postToInstagram(name, caption, b.shareToFeed !== false, undefined, comment);
      return json(res, 200, view(name));
    }

    // Upload the finished video to YouTube. It answers at once; the upload carries on in the background.
    if (parts[3] === 'youtube' && req.method === 'POST') {
      const b = await body<{title?: string; description?: string; privacy?: string}>(req);
      const title = (b.title ?? '').trim(), description = (b.description ?? '').trim();
      const privacy = youtube.PRIVACY.find((p) => p === b.privacy);
      if (!privacy) return json(res, 400, {error: 'Choose who can see the video.'});
      if (running.has(name)) return json(res, 409, {error: 'This video is still editing.'});
      if (postingYoutube.has(name)) return json(res, 409, {error: 'This video is already being uploaded.'});
      if (!existsSync(path.join(runsDir, name, 'final.mp4'))) return json(res, 409, {error: 'There is no finished video to post yet.'});
      if (job.youtube?.status === 'published' && job.youtube.version === finalVersion(name)) return json(res, 409, {error: 'This version of the video is already on YouTube.'});
      const problem = youtube.titleProblem(title) ?? youtube.descriptionProblem(description);
      if (problem) return json(res, 400, {error: problem});
      if (!youtube.status().connected) return json(res, 409, {error: 'Connect YouTube first.'});
      postToYoutube(name, title, description, privacy);
      return json(res, 200, view(name));
    }

    // Published or draft: a label the creator sets. Posting to Instagram sets it too.
    if (parts[3] === 'publish' && req.method === 'POST') {
      const b = await body<{published: boolean}>(req);
      const publish = b.published !== false;
      if (publish && running.has(name)) return json(res, 409, {error: 'This video is still editing.'});
      if (publish && !existsSync(path.join(runsDir, name, 'final.mp4'))) return json(res, 409, {error: 'There is no finished video to publish yet.'});
      save({...job, publishedAt: publish ? Date.now() : undefined});
      return json(res, 200, view(name));
    }

    // "Ask for changes": new settings, and the edit is redone from the first step they affect.
    if (parts[3] === 'changes' && req.method === 'POST') {
      const b = await body<{settings: Partial<EditSettings>; note?: string; from?: Step}>(req);
      if (running.size) return json(res, 409, {error: `"${[...running.keys()][0]}" is still editing. One edit runs at a time.`});
      if (posting.has(name)) return json(res, 409, {error: 'This video is being posted to Instagram. Wait for it to finish.'});
      if (postingYoutube.has(name)) return json(res, 409, {error: 'This video is being uploaded to YouTube. Wait for it to finish.'});
      if (!existsSync(job.source)) return json(res, 409, {error: 'The original take is no longer on this machine.'});
      const settings = {...job.settings, ...b.settings};
      const from = b.from && STEPS.includes(b.from) ? b.from : redoFrom(job.settings, settings);
      const requests = b.note?.trim() ? [...(job.requests ?? []), {at: Date.now(), text: b.note.trim()}] : job.requests;
      if (!from) {
        save({...job, requests});
        return json(res, 200, {...view(name), unchanged: true});
      }
      const kept = Object.fromEntries(STEPS.slice(0, STEPS.indexOf(from)).filter((s) => job.steps[s]).map((s) => [s, job.steps[s]]));
      start({...job, settings, requests, from, steps: kept, status: 'running', approved: false, publishedAt: undefined, startedAt: Date.now(), finishedAt: undefined, error: undefined});
      return json(res, 200, view(name));
    }

    if (parts[3] === 'stop' && req.method === 'POST') {
      running.get(name)?.child.kill();
      return json(res, 200, {ok: true});
    }
    return json(res, 404, {error: 'Not found'});
  } catch (err) {
    json(res, 500, {error: (err as Error).message});
  }
});

server.listen(PORT, '127.0.0.1', () => console.log(`Rex Systems is at http://localhost:${PORT}`));
