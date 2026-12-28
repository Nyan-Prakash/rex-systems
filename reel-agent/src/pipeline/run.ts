import {copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {parseArgs} from 'node:util';
import {plan as planSheet} from '../blueprint/plan';
import {archiveBrand, blueprintBrand, defaults, type Settings} from '../config';
import {cutoutClips, cutoutSpans, type CutoutClip} from '../cutouts';
import {LAYOUTS, type Layout, type ReelProps, type Scene, type Word} from '../types';
import {detectSilences, planCut, renderCut, type CutResult} from './cleancut';
import {direct} from './direct';
import {directArchive} from './evidence';
import {hookTitle} from './hook';
import {OPENING_KINDS, writeOpenings, type OpeningKind} from './opening';
import {OPENING_TEMPLATES} from '../openings';
import {checkFilm, madeFile, madeName, register} from './filmcheck';
import {matteClips} from './matte';
import {stageFilm} from './stage';
import {render} from './render';
import {FILM_SFX} from '../films/sfx';
import {mixSound, pickMusic} from './mix';
import {cuesFromScenes, cuesFromSheet, writeSfx, type SfxCue} from './sfx';
import {contactSheet} from './stills';
import {transcribeWords} from './transcribe';
import {log, probeDuration, run} from './util';

const {values, positionals} = parseArgs({
  allowPositionals: true,
  options: {
    name: {type: 'string'},
    from: {type: 'string', default: 'transcribe'},
    to: {type: 'string', default: 'sfx'},
    'max-seconds': {type: 'string'},
    tightness: {type: 'string'},
    'keep-fillers': {type: 'boolean', default: false},
    layouts: {type: 'string'},
    animation: {type: 'string'},
    style: {type: 'string'},
    'matting-model': {type: 'string'},
    'whisper-model': {type: 'string'},
    'no-captions': {type: 'boolean', default: false},
    'no-punch-ins': {type: 'boolean', default: false},
    'no-claude': {type: 'boolean', default: false},
    draft: {type: 'string'},
    film: {type: 'string'},
    evidence: {type: 'string'},
    script: {type: 'string'},
    opening: {type: 'string'},
    'opening-learned': {type: 'string'},
    'no-sfx': {type: 'boolean', default: false},
    'sfx-level': {type: 'string', default: '8'},
    sfx: {type: 'string'},
    'synth-sfx': {type: 'boolean', default: false},
    music: {type: 'string'},
    'no-music': {type: 'boolean', default: false},
    'music-level': {type: 'string', default: '14'},
  },
});

const STEPS = ['transcribe', 'cut', 'direct', 'stage', 'matte', 'composite', 'sfx'] as const;
type Step = (typeof STEPS)[number];

const input = positionals[0];
if (!input || !existsSync(input) || !STEPS.includes(values.from as Step) || !STEPS.includes(values.to as Step)) {
  console.error(`Usage: npm run edit -- <raw-take.mp4> [options]

  --name <run>            run folder name (default: the file name)
  --from <step>           redo from: ${STEPS.join(' | ')} (earlier steps are reused)
  --to <step>             stop after this step
  --max-seconds <n>       only use the first n seconds of the take
  --tightness <t>         natural | tight | very-tight   (default tight)
  --keep-fillers          keep um / uh
  --layouts <a,b>         any of ${LAYOUTS.join(',')}
  --animation <amount>    low | medium | high            (default medium)
  --style <s>             graphics | cartoon | archive | blueprint   (default graphics; cartoon is Lemo-Opuscar Mid-century, archive shows real evidence
                          on a desk, blueprint lays it out on one sheet of blue paper that a camera travels over)
  --script <id>           the script this take was filmed from (scripts/<id>): the archive and blueprint styles screenshot its sources
  --opening <kind>        archive and blueprint styles: how the first seconds move: auto (the template that fits the story best) | ${OPENING_KINDS.join(' | ')}
  --evidence <folder>     images a --draft timeline's evidence inserts use, copied to the run as evidence/
  --matting-model <m>     modnet | ben2-base             (default modnet)
  --whisper-model <m>     e.g. base.en, small.en         (default small.en)
  --film <name>           composite the animation-led film src/films/<name>.ts
  --draft <file.json>     use this timeline draft instead of asking Claude
  --sfx <file.json>       sound cues [{t, kind, gain?}] to use instead of the film's or the automatic ones
  --sfx-level <dB>        how far the loudest effect sits below the loudest speech (default 8)
  --music <file>          music track to use instead of one from assets/music
  --music-level <dB>      how far the music sits below the voice, before it dips for speech (default 14)
  --no-captions  --no-punch-ins  --no-claude  --no-sfx  --no-music
  --synth-sfx             use the built-in synthesized sounds, not the files in assets/sfx`);
  process.exit(1);
}

/** The blueprint style: the archive style's evidence, drawn its own way. The speaker is only ever cut out in front of the sheet, or out of shot. */
const sheet = values.style === 'blueprint';
const evidenced = values.style === 'archive' || sheet;
/** The openings the blueprint style can draw: the ones made of type. The others are built from props, which that style has none of. */
const SHEET_OPENINGS: OpeningKind[] = ['evidence', 'pile', 'number', 'versus', 'countdown', 'stack', 'quiz'];

const settings: Settings = {
  ...defaults,
  cutTightness: (values.tightness as Settings['cutTightness']) ?? defaults.cutTightness,
  removeFillers: !values['keep-fillers'],
  layoutsEnabled: sheet ? ['cutout_over', 'full_animation'] : values.layouts ? (values.layouts.split(',').filter((l) => LAYOUTS.includes(l as Layout)) as Layout[]) : defaults.layoutsEnabled,
  animationAmount: (values.animation as Settings['animationAmount']) ?? defaults.animationAmount,
  mattingModel: (values['matting-model'] as Settings['mattingModel']) ?? defaults.mattingModel,
  whisperModel: values['whisper-model'] ?? defaults.whisperModel,
  captions: !values['no-captions'],
  punchIns: !values['no-punch-ins'],
  film: values.film,
};
if (settings.layoutsEnabled.length === 0) throw new Error('No valid layouts enabled');

const root = process.cwd();
const cacheDir = path.join(root, '.cache');
const name = values.name ?? path.basename(input, path.extname(input)).replace(/[^\w-]+/g, '_').slice(0, 40);
const dir = path.join(root, 'runs', name);
const pub = path.join(dir, 'public');
mkdirSync(pub, {recursive: true});
const f = (n: string) => path.join(dir, n);
const readJson = <T,>(n: string): T => JSON.parse(readFileSync(f(n), 'utf8'));
const writeJson = (n: string, v: unknown) => writeFileSync(f(n), JSON.stringify(v, null, 2));
const fromIndex = STEPS.indexOf(values.from as Step);
const todo = (step: Step, ...outputs: string[]) => STEPS.indexOf(step) >= fromIndex || outputs.some((o) => !existsSync(o));
const stopAfter = (step: Step) => {
  if (values.to === step) process.exit(0);
};
const t0 = Date.now();
const took = (since: number) => `${((Date.now() - since) / 1000).toFixed(1)}s`;

// Source: optionally trimmed, so a long take can be tried cheaply.
let source = path.resolve(input);
if (values['max-seconds']) {
  const trimmed = f('source.mp4');
  if (todo('transcribe', trimmed)) run('ffmpeg', ['-v', 'error', '-y', '-i', source, '-t', values['max-seconds'], '-c', 'copy', trimmed]);
  source = trimmed;
}

// 1. Transcribe
if (todo('transcribe', f('words.raw.json'))) {
  const t = Date.now();
  const words = await transcribeWords({input: source, wavOut: f('audio.wav'), cacheDir, model: settings.whisperModel});
  writeJson('words.raw.json', words);
  log('transcribe', `${words.length} words in ${took(t)}`);
}
const rawWords = readJson<Word[]>('words.raw.json');
if (rawWords.length === 0) throw new Error('No speech found in the take');
stopAfter('transcribe');

// 2. Clean cut
const cutFile = path.join(pub, 'cut.mp4');
if (todo('cut', f('cut.json'), cutFile)) {
  const t = Date.now();
  const cut = planCut(rawWords, settings, probeDuration(source) * 1000, detectSilences(f('audio.wav')));
  renderCut(source, cutFile, cut, settings);
  writeJson('cut.json', cut);
  log('cut', `${cut.segments.length} segments, ${(cut.durationMs / 1000).toFixed(1)}s kept; removed ${cut.removed.fillers} fillers, ${cut.removed.retakeWords} retake words, ${(cut.removed.silenceMs / 1000).toFixed(1)}s in ${took(t)}`);
}
const cut = readJson<CutResult>('cut.json');
const durationMs = cut.durationMs;
stopAfter('cut');

// 3. Direct
const scriptFile = values.script ? path.join(root, 'scripts', values.script.replace(/[^\w-]+/g, ''), 'script.json') : undefined;
if (todo('direct', f('timeline.json'))) {
  const t = Date.now();
  // The archive style reads the script's sources and screenshots them; a draft already names its evidence.
  const archive = evidenced && !values.draft;
  const made = archive
    ? await directArchive(cut.words, {...settings, layoutsEnabled: settings.layoutsEnabled.filter((l) => l !== 'corner')}, durationMs, {
        useClaude: !values['no-claude'],
        scriptFile,
        publicDir: pub,
        sheet,
      })
    : direct(cut.words, settings, durationMs, {
        useClaude: !values['no-claude'],
        draft: values.draft ? JSON.parse(readFileSync(values.draft, 'utf8')) : undefined,
      });
  const {scenes, words, by} = made;
  const closing = 'closing' in made ? made.closing : values.draft ? (JSON.parse(readFileSync(values.draft, 'utf8')).closing as string | undefined) : undefined;
  writeJson('timeline.json', {directedBy: by, scenes, words, closing, lead: 'lead' in made ? made.lead : undefined});
  log('direct', `${scenes.length} scenes by ${by}${'note' in made ? `, ${made.note}` : ''} in ${took(t)}`);
}
const {scenes, words: captionWords, closing, lead} = readJson<{scenes: Scene[]; words: Word[]; closing?: string; lead?: {src: string; aspect: number; credit: string}}>('timeline.json');
for (const s of scenes) log('timeline', `${(s.startMs / 1000).toFixed(1).padStart(5)}s ${s.layout.padEnd(14)} ${s.insert.type.padEnd(8)} ${s.line.slice(0, 70)}`);
stopAfter('direct');

// 3b. The opening. Every kind keeps the speaker cut out until it ends, so versions of one take that differ
// only in their opening share their cutouts.
const wanted = evidenced && (values.opening === 'auto' || OPENING_KINDS.includes(values.opening as OpeningKind)) ? (values.opening as OpeningKind | 'auto') : undefined;
if (values.opening && !wanted) throw new Error(`--opening is auto or one of ${OPENING_KINDS.join(', ')}, and needs --style archive or blueprint`);
const openings = wanted ? writeOpenings(f('openings.json'), scriptFile, captionWords, values['opening-learned'], sheet ? SHEET_OPENINGS.filter((k) => k !== 'evidence' && k !== 'quiz' && (k !== 'pile' || lead)) : OPENING_TEMPLATES.filter((k) => k !== 'pile'), sheet && lead ? 'pile' : undefined) : undefined;
// "auto" is the opening that fits this story best, or the plain one when none does.
// A take with a photo of its subject opens on it: the photo and its proof, before any opening made of type alone.
let openingKind: OpeningKind | undefined = wanted === 'auto' ? (sheet ? (lead && openings!.made.pile ? 'pile' : openings!.picked.find((k) => SHEET_OPENINGS.includes(k) && k !== 'pile')) : openings!.picked[0]) ?? 'evidence' : wanted;
if (openingKind === 'pile' && !lead) {
  log('opening', 'no photo of the subject was found for this take, so it cannot open on one');
  openingKind = sheet ? openings?.picked.find((k) => SHEET_OPENINGS.includes(k) && k !== 'pile') ?? 'evidence' : 'evidence';
}
if (sheet && openingKind && !SHEET_OPENINGS.includes(openingKind)) {
  log('opening', `the blueprint style has no "${openingKind}" opening, so this take opens on its evidence`);
  openingKind = 'evidence';
}
if (openings) {
  for (const s of scenes) if (s.startMs < openings.endMs && s.layout !== 'cutout_over') s.layout = 'cutout_over';
  log('opening', `${openingKind}; chosen for this take: ${openings.picked.join(', ') || 'none fits'}`);
}
let opening = openingKind && openingKind !== 'evidence' ? openings!.made[openingKind] : undefined;
if (opening?.kind === 'pile' && lead) {
  // The proof under the photo is what the take would have opened on: its first piece of evidence.
  const first = scenes[0]?.insert;
  opening = {...opening, photo: lead, page: first?.type === 'evidence' && first.treatment !== 'scroll' ? {src: first.src, aspect: first.aspect, credit: first.credit, marks: first.marks ?? [], dark: first.dark} : undefined};
}
if (openingKind && openingKind !== 'evidence' && !opening) throw new Error(`No "${openingKind}" opening was written for this take`);

// The blueprint style ends on the whole sheet, with the speaker out of shot.
if (sheet && closing && scenes.length > 1) scenes[scenes.length - 1].layout = 'full_animation';

// 4. Stage: a cartoon gets a film of its own, written for this take and checked frame by frame.
// Without one (no Claude, or a film that does not run) the cartoon is drawn from the timeline instead.
const cartoon = values.style === 'cartoon' && !settings.film;
let filmSfx: SfxCue[] | undefined;
if (!cartoon) log('stage', 'skipped: only a cartoon is staged');
else {
  const t = Date.now();
  const sec = durationMs / 1000;
  let made = !todo('stage') ? await checkFilm(madeFile(name), sec) : null;
  if (made?.ok) {
    register(name, true);
    log('stage', 'film kept from the last edit');
  } else if (values['no-claude']) {
    register(name, false);
    log('stage', 'no film: Claude is turned off, so the cartoon is drawn from the timeline');
  } else {
    const r = await stageFilm({run: name, words: captionWords, durationSec: sec, log: (line) => log('stage', `… ${line}`)});
    if (r.ok) {
      made = await checkFilm(madeFile(name), sec);
      log('stage', `film staged by Claude in ${took(t)}: ${r.note}`);
    } else log('stage', `no film: ${r.reason}. The cartoon is drawn from the timeline instead`);
  }
  if (made?.ok) {
    settings.film = madeName(name);
    filmSfx = made.sfx;
  }
}
stopAfter('stage');

// 5. Cut out the speaker, only where the timeline shows the cutout.
const fgFile = path.join(pub, 'foreground.webm');
const totalFrames = Math.round((durationMs / 1000) * settings.fps);
// A new cut, or --from matte, makes every cutout stale. A new timeline does not: what it still needs is reused.
const rematte = fromIndex <= STEPS.indexOf('cut') || values.from === 'matte';
let cutouts: CutoutClip[] | undefined;
if (!rematte && existsSync(fgFile)) {
  // An edit made when the whole take was cut out: that cutout covers any timeline.
  log('matte', `0 frames: the cutout of the whole take is reused`);
} else {
  rmSync(fgFile, {force: true});
  const t = Date.now();
  // A film shows the speaker by its own face cues; an edit by its scenes' layouts.
  if (settings.film) {
    const {FILMS} = await import('../films');
    if (!FILMS[settings.film]) throw new Error(`No film called "${settings.film}" in src/films`);
    cutouts = cutoutSpans(FILMS[settings.film].face.filter((c) => c.mode === 'cutout').map((c) => ({startMs: c.from * 1000, endMs: c.to * 1000})), settings.fps, totalFrames);
  } else {
    // In the archive style the speaker glides back to full frame after a cutout scene, so the cutout runs on a little.
    const tail = sheet ? 600 : values.style === 'archive' ? 500 : 0;
    cutouts = cutoutClips(scenes.map((s) => ({...s, endMs: s.endMs + tail})), settings.fps, totalFrames);
  }
  const r = await matteClips({input: cutFile, publicDir: pub, clips: cutouts, fps: settings.fps, model: settings.mattingModel, cacheDir, force: rematte});
  const share = Math.round((cutouts.reduce((n, c) => n + c.frames, 0) / Math.max(1, totalFrames)) * 100);
  log('matte', `${r.frames} frames with ${settings.mattingModel} in ${took(t)}: ${cutouts.length} cutout ${cutouts.length === 1 ? 'stretch' : 'stretches'} cover ${share}% of the video${r.reused ? `, ${r.reused} reused` : ''}`);
}
stopAfter('matte');

// 6. Animate and composite (the inserts are rendered inside the composition)
const props: ReelProps = {
  video: 'cut.mp4',
  foreground: 'foreground.webm',
  cutouts,
  durationMs,
  fps: settings.fps,
  width: settings.width,
  height: settings.height,
  words: captionWords,
  scenes,
  brand: sheet ? blueprintBrand : values.style === 'archive' ? archiveBrand : settings.brand,
  captions: settings.captions,
  punchIns: settings.punchIns,
  // The words the script wrote for the screen during the opening, if this take says one of its openings.
  // The blueprint style sets them under the whole sheet, which it opens on, so it takes them with an animated opening too.
  hook: evidenced && (sheet || !opening) ? hookTitle(scriptFile, captionWords) : undefined,
  opening,
  film: settings.film,
  style: values.style === 'cartoon' ? 'cartoon' : values.style === 'archive' ? 'archive' : sheet ? 'blueprint' : undefined,
  closing: sheet ? closing : undefined,
};
if (values.evidence) cpSync(path.resolve(values.evidence), path.join(pub, 'evidence'), {recursive: true, filter: (p) => !/\/raw(\/|$)/.test(p)});
writeJson('props.json', props);
// The composite is kept as picture.mp4 so the sound can be redone without re-rendering.
const picture = f('picture.mp4');
if (todo('composite', picture)) {
  const t = Date.now();
  await render({publicDir: pub, output: picture, props});
  log('composite', `done in ${took(t)}`);
}
stopAfter('composite');

// 7. Sound: effects and music, mixed under the voice.
const musicDir = path.join(root, 'assets', 'music');
if (values.music && !existsSync(values.music)) throw new Error(`No music file at ${values.music}`);
const musicFile = values['no-music'] ? null : values.music ? path.resolve(values.music) : pickMusic(musicDir, name);
if (!values['no-music'] && !musicFile) log('music', 'no tracks in assets/music, so this video has no music');
let cueCount = 0;
if (values['no-sfx']) rmSync(f('sfx.json'), {force: true});
else {
  // An animated opening has its own sounds: the scenes under it make none until it has gone.
  // The blueprint style makes its sounds from where its camera is: air as it travels, a tick as type lands.
  const sheetCues = () => {
    const p = planSheet(props);
    const lands = [...(opening ? [Math.round((opening.hitMs / 1000) * settings.fps)] : []), ...p.stops.filter((s, k) => k > 0 && s.card.type !== 'evidence').map((s) => s.at - 6), ...(p.map ? [p.map.at - 8] : [])];
    return cuesFromSheet([...(p.peek ? [p.peek] : []), ...p.stops.slice(1), ...(p.map ? [p.map] : []), ...(p.home ? [p.home] : [])], lands, settings.fps);
  };
  const sceneCues = () => (sheet ? sheetCues() : opening ? [...cuesFromScenes(scenes).filter((c) => c.t * 1000 >= opening.endMs), {t: opening.hitMs / 1000, kind: 'thud' as const}, {t: opening.endMs / 1000, kind: 'whoosh' as const}] : cuesFromScenes(scenes));
  const cues: SfxCue[] = values.sfx ? JSON.parse(readFileSync(values.sfx, 'utf8')) : filmSfx ?? ((settings.film && FILM_SFX[settings.film]) || sceneCues());
  writeJson('sfx.json', cues);
  cueCount = writeSfx(f('sfx.wav'), cues, durationMs / 1000, values['synth-sfx'] ? undefined : path.join(root, 'assets', 'sfx'));
}
if (values['no-sfx'] && !musicFile) copyFileSync(picture, f('final.mp4'));
else {
  const r = mixSound({
    video: picture,
    output: f('final.mp4'),
    durationSec: durationMs / 1000,
    sfx: values['no-sfx'] ? undefined : {wav: f('sfx.wav'), level: Number(values['sfx-level'])},
    music: musicFile ? {file: musicFile, level: Number(values['music-level'])} : undefined,
  });
  if (r.sfxDb != null) log('sfx', `${cueCount} cues mixed at ${r.sfxDb.toFixed(1)} dB`);
  if (r.musicDb != null) log('music', `${path.basename(musicFile!)} mixed at ${r.musicDb.toFixed(1)} dB`);
}
if (musicFile) writeJson('music.json', {track: path.basename(musicFile)});
else rmSync(f('music.json'), {force: true});

// 8 (first half). Stills for review.
const stillTimes = settings.film
  ? Array.from({length: 30}, (_, i) => 0.7 + (i * (durationMs / 1000 - 1.1)) / 29)
  : scenes.map((s) => (s.startMs + Math.min(s.endMs, s.startMs + 2400)) / 2000);
contactSheet(f('final.mp4'), f('stills.png'), stillTimes);
log('done', `${path.relative(root, f('final.mp4'))} (${(durationMs / 1000).toFixed(1)}s) in ${took(t0)} total; stills at ${path.relative(root, f('stills.png'))}`);
process.exit(0);
