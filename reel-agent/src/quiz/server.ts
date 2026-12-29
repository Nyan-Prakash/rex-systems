import {spawnSync} from 'node:child_process';
import {createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

/**
 * The music quiz: a page that shows a story and a few tracks to play, and asks which track the story should have.
 * The answers are kept in assets/music/taste.json, which is what the choice of a video's music is learned from.
 * Local only: it listens on 127.0.0.1.
 */
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
// MUSIC_DIR is the folder of tracks asked about, when it is not the library itself: tracks being tried out before they are let in.
const musicDir = process.env.MUSIC_DIR ? path.resolve(process.env.MUSIC_DIR) : path.join(root, 'assets', 'music');
const clipsDir = path.join(root, '.cache', 'music-quiz', path.basename(musicDir));
const tasteFile = path.join(musicDir, 'taste.json');
const PORT = Number(process.env.PORT ?? 4340);
const MUSIC_TYPES = ['.mp3', '.m4a', '.wav', '.aac', '.flac', '.ogg'];
/** How many tracks a question offers, how many questions a quiz has, and how long each track is played for, in seconds. */
const OPTIONS = 4, QUESTIONS = Number(process.env.QUESTIONS ?? 16), CLIP_SEC = 25;

type Story = {id: string; title: string; kind: string; text: string};
type Answer = {story: string; kind: string; options: string[]; pick: string | null; at: number};

const tracks = () => readdirSync(musicDir).filter((n) => MUSIC_TYPES.includes(path.extname(n).toLowerCase())).sort();
const answers = (): Answer[] => (existsSync(tasteFile) ? (JSON.parse(readFileSync(tasteFile, 'utf8')) as {answers: Answer[]}).answers : []);

/** The stories asked about: every script that has been written, as it is said, then the ideas not yet written, as they are pitched. */
function stories(): Story[] {
  const dir = path.join(root, 'scripts'), out: Story[] = [];
  if (!existsSync(dir)) return out;
  for (const n of readdirSync(dir).sort()) {
    const file = path.join(dir, n, 'script.json');
    if (!existsSync(file)) continue;
    const s = JSON.parse(readFileSync(file, 'utf8')) as {id: string; idea: {title: string; kind: string}; beats?: {say: string}[]};
    const text = (s.beats ?? []).map((b) => b.say).filter(Boolean).join(' ');
    if (text) out.push({id: s.id, title: s.idea.title, kind: s.idea.kind, text});
  }
  const ideas = path.join(dir, 'ideas.json');
  if (existsSync(ideas)) {
    for (const i of (JSON.parse(readFileSync(ideas, 'utf8')) as {ideas: {id: string; title: string; kind: string; story: string; absurd?: string}[]}).ideas) {
      if (!out.some((s) => s.title === i.title)) out.push({id: i.id, title: i.title, kind: i.kind, text: [i.story, i.absurd].filter(Boolean).join(' ')});
    }
  }
  return out;
}

/** A track's clip for the quiz: 25 seconds from a quarter of the way in, past its introduction, made once and kept. */
function clip(track: string): string {
  const out = path.join(clipsDir, `${track}.mp3`);
  if (!existsSync(out)) {
    mkdirSync(clipsDir, {recursive: true});
    const file = path.join(musicDir, track);
    const length = Number(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], {encoding: 'utf8'}).stdout) || 60;
    const from = Math.max(0, Math.min(length * 0.25, length - CLIP_SEC - 2));
    // Every clip is brought to one loudness, so a track is not picked for being louder.
    spawnSync('ffmpeg', ['-v', 'error', '-y', '-ss', from.toFixed(2), '-t', String(CLIP_SEC), '-i', file, '-vn', '-af', `loudnorm=I=-16:TP=-1.5,afade=t=in:d=0.3,afade=t=out:st=${CLIP_SEC - 1}:d=1`, '-b:a', '160k', out]);
  }
  return out;
}

/** How each track has done: how often it was offered and how often it was picked. */
function standings(all: Answer[]) {
  const s = new Map(tracks().map((t) => [t, {track: t, offered: 0, picked: 0}]));
  for (const a of all) {
    for (const t of a.options) if (s.has(t)) s.get(t)!.offered++;
    if (a.pick && s.has(a.pick)) s.get(a.pick)!.picked++;
  }
  // A track picked every time it was offered twice is ahead of one picked the single time it was offered.
  const rate = (x: {offered: number; picked: number}) => (x.picked + 0.5) / (x.offered + 2);
  return [...s.values()].sort((a, b) => rate(b) - rate(a) || a.track.localeCompare(b.track));
}

/** A number from a string, the same every time, to shuffle with. */
const hash = (s: string) => {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h;
};

/**
 * The next question. Each story is asked about in turn. In the first half the tracks offered are those offered least so
 * far, so every track is heard. In the second half two of the four are the tracks picked most, so the favourites are set
 * against each other and against the rest.
 */
function next(all: Answer[]) {
  const list = stories();
  if (all.length >= QUESTIONS || !list.length) return null;
  const story = list[all.length % list.length];
  const table = standings(all);
  const fresh = [...table].sort((a, b) => a.offered - b.offered || hash(a.track + all.length) - hash(b.track + all.length)).map((t) => t.track);
  const best = all.length >= QUESTIONS / 2 ? table.filter((t) => t.picked > 0).slice(0, 2).map((t) => t.track) : [];
  const options = [...best, ...fresh.filter((t) => !best.includes(t))].slice(0, OPTIONS);
  options.sort((a, b) => hash(a + story.id + all.length) - hash(b + story.id + all.length));
  return {n: all.length + 1, total: QUESTIONS, story, options};
}

const page = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'quiz.html'), 'utf8');
const json = (res: import('node:http').ServerResponse, body: unknown, status = 200) => {
  res.writeHead(status, {'content-type': 'application/json'});
  res.end(JSON.stringify(body));
};

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  try {
    if (req.method === 'GET' && url.pathname === '/') {
      res.writeHead(200, {'content-type': 'text/html; charset=utf-8'});
      return res.end(page);
    }
    if (req.method === 'GET' && url.pathname === '/api/next') {
      const all = answers(), q = next(all);
      return json(res, q ?? {done: true, total: all.length, standings: standings(all)});
    }
    if (req.method === 'GET' && url.pathname.startsWith('/clip/')) {
      const track = decodeURIComponent(url.pathname.slice(6));
      if (!tracks().includes(track)) return json(res, {error: 'no such track'}, 404);
      const file = clip(track);
      res.writeHead(200, {'content-type': 'audio/mpeg', 'content-length': statSync(file).size, 'cache-control': 'max-age=3600'});
      return createReadStream(file).pipe(res);
    }
    if (req.method === 'POST' && (url.pathname === '/api/answer' || url.pathname === '/api/undo')) {
      let body = '';
      for await (const chunk of req) body += chunk;
      const all = answers();
      if (url.pathname === '/api/undo') all.pop();
      else {
        const a = JSON.parse(body) as {pick: string | null}, q = next(all);
        if (!q) return json(res, {error: 'the quiz is finished'}, 400);
        if (a.pick !== null && !q.options.includes(a.pick)) return json(res, {error: 'that track was not offered'}, 400);
        all.push({story: q.story.title, kind: q.story.kind, options: q.options, pick: a.pick, at: Date.now()});
      }
      writeFileSync(tasteFile, JSON.stringify({answers: all}, null, 2));
      return json(res, {ok: true});
    }
    json(res, {error: 'not found'}, 404);
  } catch (e) {
    json(res, {error: (e as Error).message}, 500);
  }
});
// The clips are made ahead, so every question plays at once.
for (const t of tracks()) clip(t);
server.listen(PORT, '127.0.0.1', () => console.log(`Music quiz on http://localhost:${PORT}`));
