import {cpSync, mkdirSync, readFileSync, rmSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {bundle} from '@remotion/bundler';
import {renderMedia, renderStill, selectComposition} from '@remotion/renderer';
import type {Opening, ReelProps} from '../types';
import {chromeFromCache} from './render';
import {run} from './util';

// Every opening template at four moments (start, building, the hit, after it), tiled into one sheet:
// the way to look at the openings while changing how they are drawn. The blanks are sample content.
//   npx tsx src/pipeline/openings-sheet.ts <run> [--out sheet.png] [--video] [kind ...]
// --video also renders each one moving, over the run's take, into runs/<run>/openings/<kind>.mp4.
const [runName, ...rest] = process.argv.slice(2);
const videoAt = rest.indexOf('--video');
const video = videoAt >= 0 && rest.splice(videoAt, 1).length > 0;
const outAt = rest.indexOf('--out');
const outFile = outAt >= 0 ? rest.splice(outAt, 2)[1] : undefined;
const dir = path.join(process.cwd(), 'runs', runName ?? '');
const props: ReelProps = JSON.parse(readFileSync(path.join(dir, 'props.json'), 'utf8'));
const endMs = props.opening?.endMs ?? 6087;
const hitMs = 3487;
const t = {endMs, hitMs};
const SAMPLES: Opening[] = [
  {kind: 'number', ...t, label: "Wiped off Ratners' value", prefix: '£', value: 500, suffix: '', unit: 'million', stamp: 'GONE'},
  {kind: 'countdown', ...t, label: 'Seconds it took to wreck it', from: 10, to: 0, unit: 'SEC', after: '£500 million gone'},
  {kind: 'blackout', ...t, left: 'Royal Albert Hall', right: 'April 23, 1991', text: "The boss on a £4.95 sherry decanter set: \"People say to me, 'How can you sell this for such a low price?' I say, 'Because it's\"", hidden: 'total crap'},
  {kind: 'versus', ...t, secondMs: 1987, leftLabel: 'His jewelry chain', leftValue: 'Largest in Britain', rightLabel: 'What he said', rightValue: 'Total crap', loser: 'left'},
  {kind: 'casefile', ...t, name: 'Gerald Ratner', lines: [{label: 'ROLE', value: "Ran Britain's top jeweller"}, {label: 'YEAR', value: '1991'}], stamp: 'TRASHED IT'},
  {kind: 'map', ...t, secondMs: 1987, place: 'Royal Albert Hall', note: 'One speech. £500m gone.'},
  {kind: 'stack', ...t, label: "Britain's largest jewelry chain", top: '2,500 stores', after: 'Total crap'},
];
const wanted = SAMPLES.filter((s) => !rest.length || rest.includes(s.kind));
const times = [0.2, 1.6, hitMs / 1000 + 0.1, hitMs / 1000 + 0.9];

const pub = path.join(dir, 'public');
const entryPoint = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'remotion', 'index.ts');
cpSync(path.join(path.dirname(entryPoint), '..', '..', 'assets', 'fonts'), path.join(pub, 'fonts'), {recursive: true});
const outDir = path.join(dir, 'opening-frames');
rmSync(outDir, {recursive: true, force: true});
mkdirSync(outDir, {recursive: true});
const serveUrl = await bundle({entryPoint, publicDir: pub});
try {
  const browserExecutable = await chromeFromCache();
  let n = 0;
  for (const opening of wanted) {
    const inputProps = {...props, opening, hook: undefined, captions: false};
    const composition = await selectComposition({serveUrl, id: 'Reel', inputProps, browserExecutable, logLevel: 'error'});
    if (video) {
      mkdirSync(path.join(dir, 'openings'), {recursive: true});
      await renderMedia({composition, serveUrl, codec: 'h264', outputLocation: path.join(dir, 'openings', `${opening.kind}.mp4`), frameRange: [0, Math.round((endMs / 1000) * composition.fps) + 20], inputProps, browserExecutable, logLevel: process.env.REX_RENDER_LOG === 'verbose' ? 'verbose' : 'error'});
    }
    for (const s of times) await renderStill({composition, serveUrl, output: path.join(outDir, `${String(n++).padStart(3, '0')}.png`), frame: Math.round(s * composition.fps), inputProps, browserExecutable, logLevel: 'error'});
  }
} finally {
  rmSync(serveUrl, {recursive: true, force: true});
}
const sheet = outFile ? path.resolve(outFile) : path.join(dir, 'openings.png');
run('ffmpeg', ['-v', 'error', '-y', '-pattern_type', 'glob', '-i', path.join(outDir, '*.png'), '-vf', `crop=1080:1200:0:0,scale=405:-1,tile=${times.length}x${wanted.length}`, '-frames:v', '1', sheet]);
rmSync(outDir, {recursive: true, force: true});
console.log(sheet);
process.exit(0);
