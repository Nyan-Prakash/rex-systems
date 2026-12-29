import {spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, rmSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {z} from 'zod';
import {CARD_W, CLIP_LEAD} from '../blueprint/plan';
import type {Word} from '../types';
import {askClaude} from './direct';
import {log} from './util';

/**
 * Footage for a story: film of the thing itself, such as the advertisement or the news report of the day, found on
 * YouTube. The story is searched for, the short videos that come back are fetched and split into their shots, Claude
 * looks at one frame of every shot and says which are worth showing, and the director may then ask for any of those
 * by number. A shot that is asked for is cut to its scene's length, silent. Needs yt-dlp; without it there is no footage.
 */

/** One shot of a video that may be shown: where it is, and what is in it. */
export type Shot = {n: number; video: string; file: string; from: number; to: number; shows: string; credit: string};
type Video = {id: string; seconds: number; channel: string; title: string};

/** Videos longer than this are somebody's film about the story, not the footage itself. */
const MAX_VIDEO_S = 300;
const MAX_VIDEOS = 12;
const MAX_SHOTS_A_VIDEO = 36;
/** A shot shorter than this is over before it can be seen. */
const MIN_SHOT_S = 1.2;
/** A longer shot is offered in pieces of this length, so each frame Claude sees stands for a stretch that could be shown whole. */
const PIECE_S = 6;
/** How far a shot may be slowed to last out its line. */
const SLOWEST = 0.6;
/** The tallest a clip stands behind the speaker: taller footage is cropped to this. */
const MOST_H = 600;
const FPS = 30;

/** The lines of a search's answer as videos. A live stream or a playlist has no length and is left out. */
export function parseSearch(out: string): Video[] {
  return out
    .split('\n')
    .map((l) => l.split('\t'))
    .filter((p) => p.length >= 4 && /^[\w-]{11}$/.test(p[0]) && Number.isFinite(Number(p[1])))
    .map(([id, seconds, channel, ...title]) => ({id, seconds: Number(seconds), channel, title: title.join(' ')}));
}

/** The videos worth fetching: the short ones, the best of each search in turn, none twice. */
export function candidates(searches: Video[][], most = MAX_VIDEOS): Video[] {
  const short = searches.map((s) => s.filter((v) => v.seconds >= 4 && v.seconds <= MAX_VIDEO_S));
  const out: Video[] = [];
  for (let k = 0; out.length < most && short.some((s) => k < s.length); k++) for (const s of short) if (s[k] && !out.some((v) => v.id === s[k].id) && out.length < most) out.push(s[k]);
  return out;
}

/** A video's shots, from the times of its cuts: long ones in pieces, the ones too short to see left out, and no more than `most`, spread over the video. */
export function shotsFromCuts(cuts: number[], seconds: number, most = MAX_SHOTS_A_VIDEO): {from: number; to: number}[] {
  const edges = [0, ...cuts.filter((c) => c > 0.2 && c < seconds - 0.2).sort((a, b) => a - b), seconds];
  const shots: {from: number; to: number}[] = [];
  for (let i = 0; i + 1 < edges.length; i++) {
    const [a, b] = [edges[i], edges[i + 1]];
    const pieces = Math.max(1, Math.round((b - a) / PIECE_S));
    for (let k = 0; k < pieces; k++) {
      const [from, to] = [a + ((b - a) * k) / pieces, a + ((b - a) * (k + 1)) / pieces];
      if (to - from >= MIN_SHOT_S) shots.push({from: +from.toFixed(3), to: +to.toFixed(3)});
    }
  }
  if (shots.length <= most) return shots;
  return Array.from({length: most}, (_, k) => shots[Math.floor((k * shots.length) / most)]);
}

/**
 * How a shot is cut to last `need` seconds: from where, how much of it, and at what speed. A shot that is long enough
 * is shown from its start at its own speed; a shorter one is shown whole and slowed, no further than is watchable.
 * Two frames are left off each end, where the shot before or after can bleed in.
 */
export function clipPlan(shot: {from: number; to: number}, need: number): {from: number; take: number; speed: number} {
  const trim = 2 / FPS;
  const from = shot.from + trim;
  const length = Math.max(0.2, shot.to - shot.from - 2 * trim);
  if (length >= need) return {from, take: need, speed: 1};
  return {from, take: length, speed: Math.max(SLOWEST, length / need)};
}

/** The black bars round a picture, as ffmpeg's cropdetect reports them: the last and steadiest answer it gave. */
export function parseCrop(stderr: string, w: number, h: number): {w: number; h: number; x: number; y: number} {
  const whole = {w, h, x: 0, y: 0};
  const m = [...stderr.matchAll(/crop=(\d+):(\d+):(\d+):(\d+)/g)].pop();
  if (!m) return whole;
  const c = {w: +m[1], h: +m[2], x: +m[3], y: +m[4]};
  // A crop that takes most of the picture is a dark shot, not a border.
  if (c.w < w * 0.5 || c.h < h * 0.5 || c.w > w || c.h > h) return whole;
  return c.w > w * 0.96 && c.h > h * 0.96 ? whole : c;
}

/** The part of a picture shown on a card: all of it, or its middle if it is taller than a card may stand. */
export function cardCrop(c: {w: number; h: number; x: number; y: number}): {w: number; h: number; x: number; y: number; aspect: number} {
  const least = CARD_W / MOST_H;
  if (c.w / c.h >= least) return {...c, aspect: c.w / c.h};
  const h = Math.floor(c.w / least / 2) * 2;
  return {w: c.w, h, x: c.x, y: c.y + Math.floor((c.h - h) / 2), aspect: c.w / h};
}

const sh = (cmd: string, args: string[], timeout = 120_000) => spawnSync(cmd, args, {encoding: 'utf8', maxBuffer: 1 << 26, timeout});

const queriesSchema = z.object({queries: z.array(z.string().min(3)).min(1).max(4)});
const lookSchema = z.object({
  videos: z.array(z.object({video: z.string(), use: z.boolean(), credit: z.string().default('')})),
  shots: z.array(z.object({n: z.number().int(), shows: z.string().min(2)})).default([]),
});

/** What is known of the story beyond what is said aloud, so a search can use a name the speaker leaves out, and footage of something else can be told apart. */
const known = (about: string) => (about ? `\n\nWhat the script's research established about the story:\n${about}` : '');

const queryPrompt = (said: string, about: string) => `Below is what the speaker says in a short reel about a true business story. Footage of the thing itself is wanted to show while they speak: the company's own advertisement, the news report of the day, a press conference, the product on film.

Write 4 YouTube searches most likely to find such footage, each 3 to 8 words, and each after a different kind of film: one for the advertisement of this campaign or product, one for news footage of these events, one for the campaign or product by its own name and year, one for the event by the name people know it by. Every search is about this one story: name the company, the campaign or product, the country and the year, as the speaker or the research gives them, and never search for the company's other advertising. Do not search for explanations or documentaries about the story.

Reply with only a JSON object, no prose and no code fence: {"queries":["...","...","...","..."]}

What the speaker says:
${said}${known(about)}`;

const lookPrompt = (said: string, about: string, videos: (Video & {sheet: string; first: number; last: number})[]) => `Footage is wanted for a short reel about a true business story: film of the thing itself, to show while the speaker talks. These videos were found on YouTube. Each has a contact sheet: one frame from each of its shots, with the shot's number on it.

Read every sheet with the Read tool, then say which videos and which shots may be shown.

${videos.map((v) => `Video ${v.id}: "${v.title}", uploaded by ${v.channel}, ${Math.round(v.seconds)}s. Shots ${v.first} to ${v.last}. Sheet: ${v.sheet}`).join('\n')}

A video may be used only if it is footage from the time of the story itself: an advertisement, a news broadcast, a press conference, an interview of the day, film of the place or the product. Do not use:
- somebody's later video about the story: an explainer, a documentary, a list, a reaction, a slideshow of stills, anything drawn or generated;
- a video with a watermark or a channel's name across the picture;
- a recording of a screen, with a player's buttons or a wide border round the picture;
- a video about something else, or about another campaign, product or event of the same company than the one the speaker is talking about. An advertisement for a different promotion is not this story's advertisement, even from the same company in the same year: go by the name of the campaign in the title and in the frames.

From the videos that may be used, list every shot worth showing. Leave out a shot that is black, torn by static, a title card added by the uploader, or too blurred to read as anything.
- "shows": what is in the frame, plainly, in 12 words or fewer, such as "hands pouring bottle caps marked Number Fever" or "crowd outside a Pepsi plant gate". Say only what can be seen or read in the frame, or what the video's title makes certain. Do not name a person unless the title or the frame does.
- "credit", for each video used: what the footage is and its year, as a line to show under it, such as "Pepsi TV advertisement · 1992" or "Philippine TV news · May 1992". Do not name the uploader. Leave the year out if nothing gives it.

Reply with only a JSON object, no prose and no code fence:
{"videos":[{"video":"abc123def45","use":true,"credit":"Pepsi TV advertisement · 1992"},{"video":"xyz987uvw65","use":false}],"shots":[{"n":4,"shows":"hands pouring bottle caps marked Number Fever"}]}

What the speaker says:
${said}${known(about)}`;

/** Where a video's shots change, in seconds. */
function cutsOf(file: string): number[] {
  const r = sh('ffmpeg', ['-hide_banner', '-i', file, '-an', '-vf', "scale=320:-2,select='gt(scene,0.3)',showinfo", '-f', 'null', '-']);
  return [...(r.stderr ?? '').matchAll(/pts_time:([\d.]+)/g)].map((m) => Number(m[1]));
}

const probe = (file: string) => {
  const [w, h, d] = sh('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'csv=p=0', file]).stdout.trim().split(/[\s,]+/).map(Number);
  return {w, h, seconds: d};
};

/** One frame from each shot, numbered, on one sheet. */
function sheet(file: string, shots: {n: number; from: number; to: number}[], out: string) {
  const tmp = `${out}.frames`;
  rmSync(tmp, {recursive: true, force: true});
  mkdirSync(tmp, {recursive: true});
  shots.forEach((s, k) => {
    const label = `drawtext=text='${s.n}':fontcolor=yellow:fontsize=44:x=8:y=6:box=1:boxcolor=black@0.8:boxborderw=6`;
    sh('ffmpeg', ['-v', 'error', '-y', '-ss', (s.from + (s.to - s.from) * 0.4).toFixed(3), '-i', file, '-frames:v', '1', '-vf', `scale=320:240:force_original_aspect_ratio=decrease,pad=320:240:(ow-iw)/2:(oh-ih)/2,${label}`, path.join(tmp, `${String(k).padStart(3, '0')}.png`)]);
  });
  const cols = Math.min(6, shots.length);
  sh('ffmpeg', ['-v', 'error', '-y', '-framerate', '1', '-i', path.join(tmp, '%03d.png'), '-vf', `tile=${cols}x${Math.ceil(shots.length / cols)}`, '-frames:v', '1', '-q:v', '3', out]);
  rmSync(tmp, {recursive: true, force: true});
}

/**
 * Find footage for a take. `dir` is where its contact sheets and the list of what was found are kept, `cacheDir`
 * where fetched videos are, so a take edited again fetches nothing twice, `about` what the script's research found. Nothing found, or anything going wrong,
 * is an empty list: the reel is then made from pages and photos alone.
 */
export function findFootage(words: Word[], opts: {dir: string; cacheDir: string; about?: string}): Shot[] {
  try {
    if (sh('yt-dlp', ['--version']).status !== 0) {
      log('footage', 'yt-dlp is not installed, so no footage is looked for (brew install yt-dlp)');
      return [];
    }
    const said = words.map((w) => w.text).join(' ');
    const about = (opts.about ?? '').slice(0, 4000);
    const {queries} = queriesSchema.parse(askClaude(queryPrompt(said, about)));
    const searches = queries.map((q) => parseSearch(sh('yt-dlp', [`ytsearch10:${q}`, '--flat-playlist', '--print', '%(id)s\t%(duration)s\t%(channel)s\t%(title)s']).stdout ?? ''));
    const found = candidates(searches);
    log('footage', `searched ${queries.map((q) => `"${q}"`).join(', ')}: ${found.length} short videos`);
    if (!found.length) return [];
    mkdirSync(opts.cacheDir, {recursive: true});
    rmSync(opts.dir, {recursive: true, force: true});
    mkdirSync(opts.dir, {recursive: true});
    const looked: (Video & {file: string; sheet: string; first: number; last: number; shots: {n: number; from: number; to: number}[]})[] = [];
    let n = 0;
    for (const v of found) {
      const file = path.join(opts.cacheDir, `${v.id}.mp4`);
      // YouTube turns a fetch away now and then for no reason that lasts, so each is tried twice.
      for (let tries = 0; tries < 2 && !existsSync(file); tries++) sh('yt-dlp', ['-q', '--no-playlist', '-f', 'bv*[height<=720][ext=mp4]+ba[ext=m4a]/b[height<=720]/b', '--merge-output-format', 'mp4', '-o', file, `https://www.youtube.com/watch?v=${v.id}`], 180_000);
      if (!existsSync(file)) {
        log('footage', `${v.id}: could not be fetched`);
        continue;
      }
      const shots = shotsFromCuts(cutsOf(file), probe(file).seconds).map((s) => ({...s, n: ++n}));
      if (!shots.length) continue;
      const out = path.join(opts.dir, `sheet-${v.id}.jpg`);
      sheet(file, shots, out);
      if (existsSync(out)) looked.push({...v, file, sheet: out, first: shots[0].n, last: shots[shots.length - 1].n, shots});
    }
    if (!looked.length) return [];
    const seen = lookSchema.parse(askClaude(lookPrompt(said, about, looked), {look: true}));
    const usable: Shot[] = [];
    for (const v of looked) {
      const verdict = seen.videos.find((x) => x.video === v.id);
      if (!verdict?.use) continue;
      for (const s of v.shots) {
        const shows = seen.shots.find((x) => x.n === s.n)?.shows.trim();
        if (shows) usable.push({n: s.n, video: v.id, file: v.file, from: s.from, to: s.to, shows: shows.slice(0, 120), credit: verdict.credit.trim().slice(0, 60) || 'Archive footage'});
      }
    }
    writeFileSync(path.join(opts.dir, 'footage.json'), JSON.stringify({queries, videos: looked.map(({shots: _s, file: _f, ...v}) => ({...v, use: Boolean(seen.videos.find((x) => x.video === v.id)?.use)})), shots: usable}, null, 2));
    log('footage', `${usable.length} shots worth showing, from ${new Set(usable.map((s) => s.video)).size} of ${looked.length} videos`);
    return usable;
  } catch (e) {
    log('footage', `none: ${(e as Error).message.slice(0, 300)}`);
    return [];
  }
}

/** The footage the director may ask for, as it is listed in the brief. */
export const footageListing = (shots: Shot[]) => shots.map((s) => `  shot ${s.n} (${(s.to - s.from).toFixed(1)}s): ${s.shows}. From: ${s.credit}`).join('\n');

/**
 * Cut a shot for a scene `sceneMs` long, as `outBase`.mp4, with its first frame beside it as `outBase`.jpg. The clip
 * is silent, as wide as a card, and long enough to start while the camera is still on its way and last out the line.
 */
export function cutClip(shot: Shot, sceneMs: number, outBase: string): {aspect: number} | {error: string} {
  const need = sceneMs / 1000 + CLIP_LEAD / FPS + 0.3;
  const p = clipPlan(shot, need);
  const {w, h} = probe(shot.file);
  if (!w || !h) return {error: 'the video could not be read'};
  const bars = sh('ffmpeg', ['-hide_banner', '-ss', p.from.toFixed(3), '-t', Math.min(1.5, p.take).toFixed(3), '-i', shot.file, '-an', '-vf', 'cropdetect=limit=24:round=2:reset=0', '-f', 'null', '-']);
  const c = cardCrop(parseCrop(bars.stderr ?? '', w, h));
  const outH = Math.round(CARD_W / c.aspect / 2) * 2;
  const vf = `crop=${c.w}:${c.h}:${c.x}:${c.y},setpts=PTS/${p.speed.toFixed(4)},scale=${CARD_W}:${outH}:flags=lanczos,fps=${FPS}`;
  const r = sh('ffmpeg', ['-v', 'error', '-y', '-ss', p.from.toFixed(3), '-t', p.take.toFixed(3), '-i', shot.file, '-an', '-vf', vf, '-c:v', 'libx264', '-crf', '16', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-g', '15', '-movflags', '+faststart', `${outBase}.mp4`]);
  if (r.status !== 0 || !existsSync(`${outBase}.mp4`)) return {error: (r.stderr || 'the clip could not be cut').trim().split('\n').pop()!.slice(0, 200)};
  sh('ffmpeg', ['-v', 'error', '-y', '-i', `${outBase}.mp4`, '-frames:v', '1', '-q:v', '2', `${outBase}.jpg`]);
  if (!existsSync(`${outBase}.jpg`)) return {error: 'no still could be taken from the clip'};
  return {aspect: CARD_W / outH};
}
