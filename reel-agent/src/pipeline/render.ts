import {cpSync, existsSync, readdirSync, rmSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {bundle} from '@remotion/bundler';
import {ensureBrowser, renderMedia, renderStill, selectComposition} from '@remotion/renderer';
import type {ReelProps} from '../types';
import {log} from './util';

/** REX_RENDER_LOG=verbose prints what the render's browser says, for when it dies without a word. */
const logLevel = process.env.REX_RENDER_LOG === 'verbose' ? ('verbose' as const) : ('info' as const);

const entryPoint = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'remotion', 'index.ts');

/**
 * The headless Chrome that renders the video does not start reliably from inside this project:
 * its helper processes fail to find icudtl.dat ("not found in bundle") when a folder above it
 * has a space in its name, and also from a protected folder such as Desktop, and the render then
 * dies with "Target closed". So Chrome is copied once to a cache folder and always run from there.
 * Undefined means there is no downloaded Chrome to copy, and Remotion's own is used.
 */
export async function chromeFromCache(): Promise<string | undefined> {
  const root = path.join(path.dirname(entryPoint), '..', '..');
  await ensureBrowser();
  const base = path.join(root, 'node_modules', '.remotion', 'chrome-headless-shell');
  const find = (dir: string, depth: number): string | null => {
    for (const e of readdirSync(dir, {withFileTypes: true})) {
      if (e.isFile() && e.name === 'chrome-headless-shell') return dir;
      const deeper = e.isDirectory() && depth > 0 ? find(path.join(dir, e.name), depth - 1) : null;
      if (deeper) return deeper;
    }
    return null;
  };
  const shell = existsSync(base) ? find(base, 3) : null;
  if (!shell) return undefined;
  const version = path.relative(base, shell).split(path.sep)[0];
  const home = path.join(os.homedir(), 'Library', 'Caches');
  const to = path.join(/\s/.test(home) ? '/tmp' : home, 'rex-systems', `chrome-${version}`);
  if (!existsSync(path.join(to, 'chrome-headless-shell'))) cpSync(shell, to, {recursive: true});
  return path.join(to, 'chrome-headless-shell');
}

/** Step 6. Layer speaker, animation and captions into the final video. */
export async function render(opts: {publicDir: string; output: string; props: ReelProps}) {
  cpSync(path.join(path.dirname(entryPoint), '..', '..', 'assets', 'fonts'), path.join(opts.publicDir, 'fonts'), {recursive: true});
  log('composite', 'bundling');
  const serveUrl = await bundle({entryPoint, publicDir: opts.publicDir});
  // Each bundle copies the take; left behind, they fill the disk. So it goes even when the render fails.
  try {
    const browserExecutable = await chromeFromCache();
    const composition = await selectComposition({serveUrl, id: 'Reel', inputProps: opts.props, browserExecutable, logLevel});
    let last = -10;
    await renderMedia({
      composition,
      serveUrl,
      codec: 'h264',
      crf: 18,
      outputLocation: opts.output,
      inputProps: opts.props,
      browserExecutable,
      logLevel,
      onProgress: ({progress}) => {
        const pct = Math.floor(progress * 100);
        if (pct >= last + 10) {
          last = pct;
          log('composite', `rendering ${pct}%`);
        }
      },
    });
  } finally {
    rmSync(serveUrl, {recursive: true, force: true});
  }
}

/**
 * Single frames of the reel, as PNGs: a quick look at a film's staging without rendering the video.
 * Returns the files written, one per time (seconds).
 */
export async function frames(opts: {publicDir: string; outDir: string; props: ReelProps; times: number[]}): Promise<string[]> {
  cpSync(path.join(path.dirname(entryPoint), '..', '..', 'assets', 'fonts'), path.join(opts.publicDir, 'fonts'), {recursive: true});
  const serveUrl = await bundle({entryPoint, publicDir: opts.publicDir});
  try {
    const browserExecutable = await chromeFromCache();
    const composition = await selectComposition({serveUrl, id: 'Reel', inputProps: opts.props, browserExecutable, logLevel});
    const out: string[] = [];
    for (const t of opts.times) {
      const file = path.join(opts.outDir, `${t.toFixed(2).padStart(6, '0')}.png`);
      const frame = Math.min(composition.durationInFrames - 1, Math.max(0, Math.round(t * composition.fps)));
      await renderStill({composition, serveUrl, output: file, frame, inputProps: opts.props, browserExecutable, logLevel});
      out.push(file);
    }
    return out;
  } finally {
    rmSync(serveUrl, {recursive: true, force: true});
  }
}
