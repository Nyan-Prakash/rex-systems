// Renders frames of a run in the blueprint style, to look at: npx tsx style-mocks/try.mts <run> <seconds,...> [opening kind] [closing words]
import {mkdirSync, readFileSync, rmSync} from 'node:fs';
import path from 'node:path';
import {blueprintBrand} from '../src/config.ts';
import {frames} from '../src/pipeline/render.ts';
import {run} from '../src/pipeline/util.ts';

const [name, at, kind = '', closing = ''] = process.argv.slice(2);
const dir = path.join(process.cwd(), 'runs', name);
const read = (n: string) => JSON.parse(readFileSync(path.join(dir, n), 'utf8'));
const props = read('props.json');
const openings = read('openings.json');
const {scenes} = read('timeline.json');
const out = path.join(dir, 'try');
rmSync(out, {recursive: true, force: true});
mkdirSync(out, {recursive: true});
const times = at.split(',').map(Number);
const files = await frames({publicDir: path.join(dir, 'public'), outDir: out, times, props: {...props, scenes, style: 'blueprint', brand: blueprintBrand, opening: kind ? openings.made[kind] : undefined, closing: closing || props.closing}});
const cols = Math.min(5, files.length);
run('ffmpeg', ['-v', 'error', '-y', '-pattern_type', 'glob', '-i', path.join(out, '*.png'), '-vf', `scale=432:-1,tile=${cols}x${Math.ceil(files.length / cols)}:padding=6`, '-frames:v', '1', path.join(dir, 'try.png')]);
rmSync(out, {recursive: true, force: true});
process.exit(0);
