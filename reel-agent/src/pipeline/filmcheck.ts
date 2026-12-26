import {existsSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {SFX_KINDS, type SfxCue} from './sfx';

// Films staged for single takes live in src/films/made. A film goes into the registry there
// only once it has been run through every moment of its reel without an error: the registry is
// part of the render bundle, so a broken film in it would break every render.
export const madeDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'films', 'made');
/** The film staged for a run, by its name in FILMS. */
export const madeName = (run: string) => `made/${run}`;
export const madeFile = (run: string) => path.join(madeDir, `${run}.ts`);
const okFile = (run: string) => path.join(madeDir, `${run}.ok`);

/** A canvas that draws nothing: enough to run a film's drawing code outside a browser. */
function blankContext(): any {
  const fn = () => undefined;
  const target: Record<string, unknown> = {
    measureText: (s: string) => ({width: String(s).length * 20}),
    createPattern: () => ({setTransform: fn}),
    createRadialGradient: () => ({addColorStop: fn}),
    createLinearGradient: () => ({addColorStop: fn}),
    getImageData: (_x: number, _y: number, w: number, h: number) => ({data: new Uint8ClampedArray(w * h * 4), width: w, height: h}),
    createImageData: (w: number, h: number) => ({data: new Uint8ClampedArray(w * h * 4), width: w, height: h}),
    getTransform: () => ({a: 1, b: 0, c: 0, d: 1, e: 0, f: 0}),
  };
  return new Proxy(target, {get: (o, k) => (k in o ? o[k as string] : fn), set: (o, k, v) => ((o[k as string] = v), true)});
}

export type FilmCheck = {ok: true; faces: {from: number; to: number; mode: string}[]; sfx: SfxCue[]} | {ok: false; error: string};

/** Load a film file and run it through the whole reel. Says what is wrong with it, if anything. */
export async function checkFilm(file: string, durationSec: number): Promise<FilmCheck> {
  if (!existsSync(file)) return {ok: false, error: `there is no file at ${file}`};
  const g = globalThis as any;
  g.OffscreenCanvas ??= class {
    constructor(public width: number, public height: number) {}
    getContext() {
      return blankContext();
    }
  };
  let film: any;
  try {
    film = await import(`${pathToFileURL(file).href}?t=${Date.now()}`);
  } catch (e) {
    return {ok: false, error: `the file does not load: ${(e as Error).message}`};
  }
  for (const fn of ['drawBack', 'drawFront']) if (typeof film[fn] !== 'function') return {ok: false, error: `it does not export the function ${fn}`};
  if (!Array.isArray(film.face)) return {ok: false, error: 'it does not export the list face'};
  if (!Array.isArray(film.sfx)) return {ok: false, error: 'it does not export the list sfx'};
  let last = -1;
  for (const c of [...film.face].sort((a, b) => a.from - b.from)) {
    const where = `the face cue at ${c.from}s`;
    if (![c.from, c.to, c.cx, c.cy, c.r].every(Number.isFinite) || typeof c.fill !== 'string') return {ok: false, error: `${where} needs from, to, cx, cy, r as numbers and fill as a colour`};
    if (c.mode !== 'cutout' && c.mode !== 'circle') return {ok: false, error: `${where} has mode "${c.mode}": it must be cutout or circle`};
    if (c.to <= c.from || c.from < 0 || c.to > durationSec + 0.05) return {ok: false, error: `${where} must end after it starts and lie inside the reel (${durationSec.toFixed(1)}s)`};
    if (c.from < last) return {ok: false, error: `${where} starts before the one before it has ended`};
    if (c.cx < 0.1 || c.cx > 0.9 || c.cy < 0.15 || c.cy > 0.75 || c.r < 0.12 || c.r > 0.45) return {ok: false, error: `${where} is off the frame: cx, cy and r are shares of the frame`};
    last = c.to;
  }
  if (film.face.length === 0) return {ok: false, error: 'the speaker is never on screen: face is empty'};
  const faceTime = film.face.reduce((n: number, c: any) => n + c.to - c.from, 0);
  if (faceTime > durationSec * 0.5) return {ok: false, error: `the speaker is on screen for ${faceTime.toFixed(1)}s of ${durationSec.toFixed(1)}s: at most a third`};
  for (const c of film.sfx) if (!Number.isFinite(c?.t) || !SFX_KINDS.includes(c.kind)) return {ok: false, error: `the sound cue ${JSON.stringify(c)} needs a time t and a kind from: ${SFX_KINDS.join(', ')}`};
  const ctx = blankContext();
  for (let i = 0; i <= Math.ceil(durationSec * 15); i++) {
    const t = Math.min(durationSec, i / 15);
    for (const fn of ['drawBack', 'drawFront'])
      try {
        film[fn](ctx, t, 1080, 1920);
      } catch (e) {
        const at = ((e as Error).stack ?? '').split('\n').find((l) => l.includes(path.basename(file))) ?? '';
        return {ok: false, error: `${fn} fails at ${t.toFixed(2)}s: ${(e as Error).message} ${at.trim()}`};
      }
  }
  return {ok: true, faces: film.face.map((c: any) => ({from: c.from, to: c.to, mode: c.mode})), sfx: film.sfx};
}

/** Put a run's film in the registry (it passed its check), or take it out. */
export function register(run: string, passed: boolean) {
  // A marker beside the film says it passed: the registry is the films that have one.
  if (passed) writeFileSync(okFile(run), '');
  else rmSync(okFile(run), {force: true});
  const runs = readdirSync(madeDir)
    .filter((n) => n.endsWith('.ok'))
    .map((n) => n.slice(0, -3))
    .filter((r) => existsSync(madeFile(r)))
    .sort();
  const lines = [
    '// Written by the pipeline (src/pipeline/filmcheck.ts): the films staged for single takes. Do not edit.',
    "import type {Film} from '..';",
    ...runs.map((r, i) => `import * as f${i} from './${r}';`),
    '',
    `export const MADE: Record<string, Film> = {${runs.map((r, i) => `${JSON.stringify(madeName(r))}: f${i} as unknown as Film`).join(', ')}};`,
    '',
  ];
  writeFileSync(path.join(madeDir, 'index.ts'), lines.join('\n'));
}
