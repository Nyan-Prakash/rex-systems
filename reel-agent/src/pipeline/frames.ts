import {existsSync, mkdirSync, readFileSync, rmSync} from 'node:fs';
import path from 'node:path';
import {parseArgs} from 'node:util';
import {defaults} from '../config';
import {cutoutClips, cutoutSpans} from '../cutouts';
import type {ReelProps, Scene, Word} from '../types';
import {checkFilm, madeFile, madeName, register} from './filmcheck';
import {frames} from './render';
import {run} from './util';

// Frames of a run's reel at chosen times, tiled into one sheet: the way to look at a film's
// staging while writing it. The run needs its cut and timeline; cutouts show where they exist.
//   npx tsx src/pipeline/frames.ts <run> --film brex --at 0.5,2.4,4.6 [--out sheet.png] [--cols 4]
const {values, positionals} = parseArgs({
  allowPositionals: true,
  options: {film: {type: 'string'}, style: {type: 'string'}, at: {type: 'string'}, out: {type: 'string'}, cols: {type: 'string', default: '4'}, 'no-captions': {type: 'boolean', default: false}},
});
const dir = path.join(process.cwd(), 'runs', positionals[0] ?? '');
if (!positionals[0] || !existsSync(path.join(dir, 'timeline.json')) || !values.at) {
  console.error('Usage: npx tsx src/pipeline/frames.ts <run> --at 1.5,3,4.2 [--film name | --style cartoon] [--out sheet.png] [--cols 4]');
  process.exit(1);
}
const pub = path.join(dir, 'public');
const read = <T,>(n: string): T => JSON.parse(readFileSync(path.join(dir, n), 'utf8'));
const {durationMs} = read<{durationMs: number}>('cut.json');
const {scenes, words} = read<{scenes: Scene[]; words: Word[]}>('timeline.json');
const total = Math.round((durationMs / 1000) * defaults.fps);
let cutouts = cutoutClips(scenes, defaults.fps, total);
if (values.film) {
  // A film staged for this run is checked before it goes near the renderer, and registered once it passes.
  if (values.film === madeName(positionals[0])) {
    const check = await checkFilm(madeFile(positionals[0]), durationMs / 1000);
    register(positionals[0], check.ok);
    if (!check.ok) {
      console.error(`The film does not run: ${check.error}`);
      process.exit(1);
    }
  }
  const {FILMS} = await import('../films');
  if (!FILMS[values.film]) {
    console.error(`No film called "${values.film}"`);
    process.exit(1);
  }
  cutouts = cutoutSpans(FILMS[values.film].face.filter((c) => c.mode === 'cutout').map((c) => ({startMs: c.from * 1000, endMs: c.to * 1000})), defaults.fps, total);
}
const whole = existsSync(path.join(pub, 'foreground.webm'));
const props: ReelProps = {
  video: 'cut.mp4',
  foreground: 'foreground.webm',
  // Only the cutouts that have been made: the rest of the frame can still be judged without them.
  cutouts: whole ? undefined : cutouts.filter((c) => existsSync(path.join(pub, c.src))),
  durationMs,
  fps: defaults.fps,
  width: defaults.width,
  height: defaults.height,
  words,
  scenes,
  brand: defaults.brand,
  captions: !values['no-captions'],
  punchIns: true,
  film: values.film,
  style: values.style === 'cartoon' ? 'cartoon' : undefined,
};
const outDir = path.join(dir, 'frames');
rmSync(outDir, {recursive: true, force: true});
mkdirSync(outDir, {recursive: true});
const times = values.at.split(',').map(Number).filter((n) => Number.isFinite(n));
const files = await frames({publicDir: pub, outDir, props, times});
const sheet = values.out ? path.resolve(values.out) : path.join(dir, 'frames.png');
const cols = Math.min(Number(values.cols) || 4, files.length);
run('ffmpeg', ['-v', 'error', '-y', '-pattern_type', 'glob', '-i', path.join(outDir, '*.png'), '-vf', `scale=405:-1,tile=${cols}x${Math.ceil(files.length / cols)}`, '-frames:v', '1', sheet]);
rmSync(outDir, {recursive: true, force: true});
console.log(sheet);
process.exit(0);
