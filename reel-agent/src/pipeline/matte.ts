import {existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {writeFile} from 'node:fs/promises';
import path from 'node:path';
import {env} from '@huggingface/transformers';
import {registerMediabunnyServer} from '@mediabunny/server';
import {canUseVideoMatting, disposeVideoMattingModel, downloadVideoMattingModel, separateVideoLayers} from '@remotion/video-matting';
import type {CutoutClip} from '../cutouts';
import {log, run} from './util';

type Model = 'modnet' | 'ben2-base';

async function prepare(model: Model, cacheDir: string) {
  registerMediabunnyServer();
  env.cacheDir = path.join(cacheDir, 'video-matting');

  const support = await canUseVideoMatting({model});
  if (!support.supported) {
    throw new Error(`Video matting (${model}) is not supported here: ${support.detailedReason}`);
  }

  const dl = await downloadVideoMattingModel({model});
  if (!dl.alreadyDownloaded) log('matte', `downloaded the ${model} model`);
}

/** Cut the speaker out of one video file as a transparent VP9 WebM. Returns the frames processed. */
async function separate(input: string, output: string, model: Model, onFrames: (frames: number) => void) {
  const result = await separateVideoLayers({
    src: input,
    model,
    audio: 'none',
    onProgress: (p) => onFrames(p.processedFrames),
  });
  const blob = await result.foreground.getBlob();
  // Written under another name first: a file with the final name is always a whole one.
  await writeFile(`${output}.part`, Buffer.from(await blob.arrayBuffer()));
  renameSync(`${output}.part`, output);
  await result.base.dispose();
  await result.foreground.dispose();
  return result.processedFrames;
}

/** Prints progress every 10% of `total` frames. */
function progress(total: number) {
  let lastPct = -10;
  return (frames: number) => {
    const pct = Math.min(100, Math.floor((frames / Math.max(1, total)) * 100));
    if (pct >= lastPct + 10) {
      lastPct = pct;
      log('matte', `processing ${pct}% (${frames} of ${total} frames)`);
    }
  };
}

/** Cut the speaker out of the whole take. Needs a GPU. Kept for one-off use: the pipeline cuts out stretches (matteClips). */
export async function matte(opts: {input: string; output: string; model: Model; cacheDir: string; totalFrames: number}) {
  await prepare(opts.model, opts.cacheDir);
  const frames = await separate(opts.input, opts.output, opts.model, progress(opts.totalFrames));
  await disposeVideoMattingModel({model: opts.model});
  return {frames};
}

/**
 * Step 4. Cut the speaker out of only the stretches of the take that show the cutout. Needs a GPU.
 *
 * Each stretch is kept in `dir` under its frame range, so a later change of the timeline only
 * cuts out what is new. The kept files belong to one cut of the take and one model: when either
 * changes, or `force` is set, they are thrown away.
 */
export async function matteClips(opts: {
  input: string;
  /** The folder Remotion serves; each clip's `src` is relative to it. */
  publicDir: string;
  clips: CutoutClip[];
  fps: number;
  model: Model;
  cacheDir: string;
  force?: boolean;
}) {
  const dir = path.join(opts.publicDir, 'cutouts');
  const keyFile = path.join(dir, 'key.json');
  const take = statSync(opts.input);
  const key = JSON.stringify({size: take.size, mtimeMs: Math.round(take.mtimeMs), model: opts.model, fps: opts.fps});
  if (opts.force || !existsSync(keyFile) || readFileSync(keyFile, 'utf8') !== key) rmSync(dir, {recursive: true, force: true});
  mkdirSync(dir, {recursive: true});
  writeFileSync(keyFile, key);

  const missing = opts.clips.filter((c) => !existsSync(path.join(opts.publicDir, c.src)));
  const total = missing.reduce((n, c) => n + c.frames, 0);
  if (missing.length === 0) return {frames: 0, made: 0, reused: opts.clips.length};

  await prepare(opts.model, opts.cacheDir);
  const report = progress(total);
  const piece = path.join(dir, 'piece.mp4');
  let done = 0;
  for (const clip of missing) {
    // Half a frame early, so the seek lands on frame `from` whichever way its time rounds.
    const start = Math.max(0, (clip.from - 0.5) / opts.fps).toFixed(6);
    run('ffmpeg', [
      '-v', 'error', '-y', '-ss', start, '-i', opts.input, '-frames:v', String(clip.frames), '-an',
      '-c:v', 'libx264', '-crf', '12', '-preset', 'fast', '-pix_fmt', 'yuv420p', piece,
    ]);
    const before = done;
    done += await separate(piece, path.join(opts.publicDir, clip.src), opts.model, (frames) => report(before + frames));
  }
  rmSync(piece, {force: true});
  await disposeVideoMattingModel({model: opts.model});
  return {frames: done, made: missing.length, reused: opts.clips.length - missing.length};
}
