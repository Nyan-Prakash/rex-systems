import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {parseArgs} from 'node:util';
import {defaults} from '../config';
import {planSplit} from './split';
import {transcribeWords} from './transcribe';
import {log, probeDuration, run} from './util';

/**
 * Cut one take, in which several openings were said before the rest of the script, into one
 * video per opening. Each is then edited like any other take.
 *
 *   tsx src/pipeline/variants.ts <take> --hooks hooks.json --out <dir>
 *
 * hooks.json is the written openings, in order. --body is a text file holding the line that follows
 * them, which lets an opening the creator made up be told from the rest. <dir> gets variant-<n>.mp4
 * for each opening found, and split.json saying which were.
 */
const {values, positionals} = parseArgs({allowPositionals: true, options: {hooks: {type: 'string'}, body: {type: 'string'}, out: {type: 'string'}, 'whisper-model': {type: 'string'}}});
const input = positionals[0];
if (!input || !values.hooks || !values.out) {
  console.error('Usage: tsx src/pipeline/variants.ts <take> --hooks hooks.json --out <dir>');
  process.exit(1);
}
const out = path.resolve(values.out);
mkdirSync(out, {recursive: true});
const hooks: string[] = JSON.parse(readFileSync(values.hooks, 'utf8'));
const words = await transcribeWords({input, wavOut: path.join(out, 'audio.wav'), cacheDir: path.join(process.cwd(), '.cache'), model: values['whisper-model'] ?? defaults.whisperModel});
const plan = planSplit(words, hooks, values.body && existsSync(values.body) ? readFileSync(values.body, 'utf8') : undefined);
const total = probeDuration(input);
const sec = (ms: number) => (ms / 1000).toFixed(3);
for (const f of plan.found) {
  // A little air before the opening, so its first word is not clipped. The edit trims pauses anyway.
  const a = sec(Math.max(0, f.startMs - 150)), b = sec(f.endMs), c = sec(plan.bodyStartMs);
  const graph = `[0:v]trim=${a}:${b},setpts=PTS-STARTPTS[v0];[0:a]atrim=${a}:${b},asetpts=PTS-STARTPTS[a0];[0:v]trim=${c}:${total},setpts=PTS-STARTPTS[v1];[0:a]atrim=${c}:${total},asetpts=PTS-STARTPTS[a1];[v0][a0][v1][a1]concat=n=2:v=1:a=1[v][a]`;
  run('ffmpeg', ['-v', 'error', '-y', '-i', input, '-filter_complex', graph, '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '14', '-c:a', 'aac', '-b:a', '256k', path.join(out, `variant-${f.index}.mp4`)]);
}
writeFileSync(path.join(out, 'split.json'), JSON.stringify(plan, null, 2));
log('split', `${plan.found.filter((f) => !f.own).length} of ${hooks.length} openings found, ${plan.found.filter((f) => f.own).length} of the creator's own`);
process.exit(0);
