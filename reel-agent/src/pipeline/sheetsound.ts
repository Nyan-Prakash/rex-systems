import {spawnSync} from 'node:child_process';
import {CARD_W, HEAD, LABEL_GAP, LABEL_H, plan} from '../blueprint/plan';
import type {ReelProps} from '../types';

/**
 * The blueprint style's sound. Every sound is made here, for the thing it goes with, from layers: a click, a tuned
 * body, a little weight, a short room. They are in the key of the reel's music, and things that arrive one after
 * another climb a scale. The track is stereo. Hear them one at a time with `npx tsx style-mocks/sound/board.mts`.
 */

export const SR = 48000;
export const TAU = Math.PI * 2;
export type Pcm = Float32Array;

// ---------- building blocks ----------

export function white(dur: number, seed: number): Pcm {
  const out = new Float32Array(Math.round(dur * SR));
  let s = seed >>> 0 || 1;
  for (let i = 0; i < out.length; i++) {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    out[i] = s / 0x80000000 - 1;
  }
  return out;
}

/** A state-variable filter whose corner can move. `u` runs 0 to 1 over the sound. */
export function filt(x: Pcm, mode: 'lp' | 'bp' | 'hp', freq: (u: number) => number, q = 0.8): Pcm {
  const out = new Float32Array(x.length);
  let low = 0, band = 0;
  for (let i = 0; i < x.length; i++) {
    const f = 2 * Math.sin((Math.PI * Math.min(freq(i / x.length), SR / 6.5)) / SR);
    low += f * band;
    const high = x[i] - low - band / q;
    band += f * high;
    out[i] = mode === 'lp' ? low : mode === 'bp' ? band : high;
  }
  return out;
}

/** A sine whose pitch and loudness are functions of the time in seconds. */
export function sine(dur: number, freq: (t: number) => number, env: (t: number) => number): Pcm {
  const out = new Float32Array(Math.round(dur * SR));
  let ph = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    ph += (TAU * freq(t)) / SR;
    out[i] = Math.sin(ph) * env(t);
  }
  return out;
}

export const shape = (x: Pcm, env: (u: number) => number) => x.map((v, i) => v * env(i / x.length));
export const sum = (...parts: [Pcm, number?, number?][]) => {
  const out = new Float32Array(Math.max(...parts.map(([p, , at = 0]) => p.length + Math.round(at * SR))));
  for (const [p, g = 1, at = 0] of parts) {
    const o = Math.round(at * SR);
    for (let i = 0; i < p.length; i++) out[o + i] += p[i] * g;
  }
  return out;
};
/** A struck sound's loudness: up in a millisecond or two, then dying away. */
export const hit = (rate: number, ms = 1.2) => (t: number) => Math.min(1, (t * 1000) / ms) * Math.exp(-t * rate);
export const drive = (x: Pcm, amount: number) => x.map((v) => Math.tanh(v * amount) / Math.tanh(amount));
export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

// ---------- the sounds ----------

/**
 * The landing: a deep, round knock, as a heavy key or a wooden block makes. `note` is the pitch of its knock.
 * The low part gives weight on headphones; the knock two octaves above it is what a phone's speaker plays.
 */
export function thock(note: number, weight = 1): Pcm {
  const k = hz(note);
  const body = sine(0.26, (t) => (k / 4) * (1 + 1.1 * Math.exp(-t * 70)), hit(24));
  const knock = sine(0.12, () => k, hit(52));
  const wood = sine(0.07, () => k * 2.76, hit(95));
  const click = shape(filt(white(0.006, 7), 'hp', () => 3200), (u) => (1 - u) ** 3);
  return drive(sum([body, 0.9 * weight], [knock, 0.55], [wood, 0.2], [click, 0.3]), 1.6);
}

/** A light touch: the knock without the weight. */
export function tap(note: number): Pcm {
  const k = hz(note) * 2;
  return sum([sine(0.07, () => k, hit(75, 0.8)), 0.7], [sine(0.04, () => k * 2.76, hit(120, 0.5)), 0.22], [shape(filt(white(0.004, 13), 'hp', () => 4000), (u) => (1 - u) ** 3), 0.22]);
}

/** A plucked note, round and short-lived, like a thumb piano. */
export function pluck(note: number): Pcm {
  const f = hz(note);
  const soft = shape(filt(white(0.005, 19), 'bp', () => 2400, 1.2), (u) => (1 - u) ** 2);
  return sum([sine(0.9, () => f, hit(6.5, 2.5)), 0.8], [sine(0.5, () => f * 2, hit(13, 2)), 0.22], [sine(0.12, () => f * 5.4, hit(45, 1)), 0.1], [soft, 0.12]);
}

/** The longest the air of a camera move lasts, in seconds. A move takes a second and a half or more, and air for all of it drags. */
export const TRAVEL_MAX = 0.6;
/**
 * When the air of a camera move starts and how long it lasts, in seconds, for a move that starts at `go` and takes `move`.
 * It is short, and its loudest moment, a third of the way through it, is where the camera is fastest, a third of the way through the move.
 */
export function travelAir(go: number, move: number): {t: number; dur: number} {
  const dur = Math.min(move, TRAVEL_MAX);
  return {t: go + 0.327 * (move - dur), dur};
}

/** Air, as long as a camera move. `tilt` above 1 rises as it goes, below 1 falls. Loudest about a third of the way, as the camera is fastest there. */
export function whoosh(dur: number, tilt = 1, seed = 3): Pcm {
  const bell = (u: number) => Math.sin(Math.PI * u ** 0.62) ** 2;
  const lean = (u: number) => tilt ** (u * 2 - 1);
  // Filtered twice, and the top taken off, so it is a soft rush of air and not a hiss.
  const centre = (u: number) => (260 + 1700 * bell(u) ** 1.2) * lean(u);
  const air = filt(filt(white(dur, seed), 'bp', centre, 1.1), 'bp', centre, 1.1);
  const breath = filt(white(dur, seed + 40), 'bp', (u) => (2800 + 1800 * bell(u)) * lean(u), 0.9);
  return shape(filt(sum([air, 1], [breath, 0.1]), 'lp', () => 5200), (u) => bell(u) ** 1.6);
}

/** A print set down on the sheet. */
export function paper(seed = 5): Pcm {
  const n = white(0.13, seed);
  const crack = shape(filt(n, 'hp', () => 2600), (u) => (1 - u) ** 7);
  const flutter = shape(filt(n, 'bp', () => 950, 0.7), (u) => Math.min(1, u * 30) * (1 - u) ** 2.5);
  return sum([crack, 0.5], [flutter, 0.9], [sine(0.08, () => 170, hit(42)), 0.5]);
}

/** A felt pen drawn across a line. */
export function swipe(dur: number, seed = 9): Pcm {
  return shape(filt(white(dur, seed), 'bp', (u) => 1700 + 2600 * u, 2.6), (u) => Math.sin(Math.PI * u) ** 0.8);
}

/** The swell before the hook's big moment. It stops dead on the moment. */
export function riser(dur: number): Pcm {
  const air = shape(filt(white(dur, 29), 'bp', (u) => 380 + 4600 * u * u, 1.6), (u) => u ** 2.6);
  return sum([air, 1], [sine(dur, (t) => 196 * 2 ** ((t / dur) * 1.58), (t) => (t / dur) ** 3), 0.3]);
}

/** The hook's big moment. */
export function impact(note: number): Pcm {
  const sub = sine(0.8, (t) => 58 + 80 * Math.exp(-t * 17), hit(6.5));
  const chest = sine(0.5, (t) => 168 + 60 * Math.exp(-t * 30), hit(11));
  const slap = shape(filt(white(0.2, 37), 'lp', () => 1900), (u) => (1 - u) ** 5);
  return drive(sum([sub, 1], [chest, 0.55], [slap, 0.5], [thock(note, 1.3), 0.8]), 2.2);
}

/** Something getting smaller. */
export function drop(): Pcm {
  return sine(0.34, (t) => 560 * 2 ** (-(t / 0.34) * 1.5), (t) => Math.sin(Math.PI * Math.min(1, t / 0.34)) ** 0.9);
}

/** The last chord: soft, slow to come, long to go. */
export function bloom(notes: number[]): Pcm {
  return sum(...notes.map((n, i): [Pcm, number, number] => [sine(2.4, () => hz(n), (t) => Math.min(1, t / 0.09) * Math.exp(-t * 1.9)), 0.5 - i * 0.08, i * 0.045]));
}

// ---------- the track ----------

/** A stereo track with a room: every sound is placed dry and sent a little to the reverb. */
export class Track {
  l: Pcm; r: Pcm; send: Pcm;
  constructor(public dur: number) {
    const n = Math.ceil(dur * SR);
    [this.l, this.r, this.send] = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  }
  /** `pan` is -1 (left) to 1 (right), fixed or moving over the sound. `room` is how much of it the room hears. */
  put(pcm: Pcm, t: number, gain: number, pan: number | ((u: number) => number) = 0, room = 0.18) {
    const at = Math.round(t * SR);
    for (let i = Math.max(0, -at); i < pcm.length && at + i < this.l.length; i++) {
      const p = typeof pan === 'number' ? pan : pan(i / pcm.length);
      const a = ((p + 1) * Math.PI) / 4, v = pcm[i] * gain;
      this.l[at + i] += v * Math.cos(a) * Math.SQRT2;
      this.r[at + i] += v * Math.sin(a) * Math.SQRT2;
      this.send[at + i] += v * room;
    }
  }
  /** A small room: four echoes a side, softened, a little different left and right so it has width. */
  finish() {
    const room = (offset: number) => {
      const out = new Float32Array(this.send.length);
      for (const ms of [29.7, 37.1, 41.1, 43.7]) {
        const d = Math.round(((ms + offset) / 1000) * SR), g = 10 ** ((-3 * (ms / 1000)) / 0.75), buf = new Float32Array(d);
        let k = 0, damp = 0;
        for (let i = 0; i < out.length; i++) {
          const y = buf[k];
          damp = y * 0.6 + damp * 0.4;
          buf[k] = this.send[i] + damp * g;
          out[i] += y * 0.25;
          k = (k + 1) % d;
        }
      }
      for (const ms of [5, 1.7]) {
        const d = Math.round(((ms + offset / 3) / 1000) * SR), buf = new Float32Array(d);
        let k = 0;
        for (let i = 0; i < out.length; i++) {
          const y = buf[k] - 0.7 * out[i];
          buf[k] = out[i] + 0.7 * y;
          out[i] = y;
          k = (k + 1) % d;
        }
      }
      return out;
    };
    const [wl, wr] = [room(0), room(0.9)];
    for (let i = 0; i < this.l.length; i++) {
      this.l[i] = Math.tanh(this.l[i] + wl[i]);
      this.r[i] = Math.tanh(this.r[i] + wr[i]);
    }
  }
  wav() {
    const n = this.l.length, buf = Buffer.alloc(44 + n * 4);
    buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVEfmt ', 8);
    buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
    buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
    buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
    for (let i = 0; i < n; i++) {
      buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, this.l[i])) * 32767), 44 + i * 4);
      buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, this.r[i])) * 32767), 46 + i * 4);
    }
    return buf;
  }
}

// ---------- the key of the music ----------

/** The key a piece of music is in, as the five notes that sound right over it (0 is C), or null when it cannot be read. */
export function keyOf(file: string): {name: string; scale: number[]} | null {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-t', '80', '-i', file, '-ac', '1', '-ar', '11025', '-f', 'f32le', '-'], {maxBuffer: 1 << 28});
  if (r.status !== 0 || r.stdout.byteLength < 4096 * 4) return null;
  const x = new Float32Array(r.stdout.buffer.slice(r.stdout.byteOffset, r.stdout.byteOffset + (r.stdout.byteLength & ~3)));
  const N = 4096, chroma = new Array(12).fill(0);
  const win = Float32Array.from({length: N}, (_, i) => 0.5 - 0.5 * Math.cos((TAU * i) / N));
  for (let midi = 36; midi < 84; midi++) {
    const w = (TAU * hz(midi)) / 11025;
    let e = 0;
    for (let o = 0; o + N <= x.length; o += N) {
      let [re, im] = [0, 0];
      for (let i = 0; i < N; i++) { const v = x[o + i] * win[i]; re += v * Math.cos(w * i); im += v * Math.sin(w * i); }
      e += Math.sqrt(re * re + im * im);
    }
    chroma[midi % 12] += e;
  }
  const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
  const corr = (a: number[], b: number[]) => {
    const [ma, mb] = [a.reduce((s, v) => s + v) / 12, b.reduce((s, v) => s + v) / 12];
    let [n, da, db] = [0, 0, 0];
    for (let i = 0; i < 12; i++) { n += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; }
    return n / Math.sqrt(da * db);
  };
  let best = {score: -2, tonic: 0, minor: false};
  for (let t = 0; t < 12; t++) for (const minor of [false, true]) {
    const score = corr(chroma, Array.from({length: 12}, (_, i) => (minor ? MINOR : MAJOR)[(i - t + 12) % 12]));
    if (score > best.score) best = {score, tonic: t, minor};
  }
  // A minor key shares its five notes with the major key three semitones up.
  const root = best.minor ? (best.tonic + 3) % 12 : best.tonic;
  return {name: `${['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][best.tonic]} ${best.minor ? 'minor' : 'major'}`, scale: [0, 2, 4, 7, 9].map((s) => (root + s) % 12)};
}

// ---------- which sound goes where ----------

/** The notes used when a reel has no music to take a key from. */
const NO_KEY = {name: 'F major', scale: [5, 7, 9, 0, 2]};
/** Where on the scale the knocks and the plucked notes begin: `ladder(scale)[KNOCK]` and `[NOTE]`. */
export const KNOCK = 4;
export const NOTE = 8;
/** A scale's notes climbing from the A below middle C. */
export const ladder = (scale: number[]) => {
  const notes: number[] = [];
  for (let m = 57; notes.length < 24; m++) if (scale.includes(m % 12)) notes.push(m);
  return notes;
};

export type SheetCue = {t: number; kind: string};

/**
 * The whole sound track for a blueprint reel, worked out from the same plan the picture is drawn from, so every
 * sound is on the frame of what it goes with. `music` is the reel's track, whose key the sounds are tuned to.
 * The loudest sound, the hook's hit, peaks near full level; a knock at about half.
 */
export function sheetSound(props: Pick<ReelProps, 'scenes' | 'fps' | 'durationMs' | 'hook' | 'opening' | 'closing'>, music?: string | null): {wav: Buffer; cues: SheetCue[]; key: string} {
  const p = plan(props), fps = props.fps, T = (frame: number) => frame / fps;
  const key = (music && keyOf(music)) || NO_KEY;
  const notes = ladder(key.scale);
  const rung = (n: number) => notes[Math.max(0, Math.min(notes.length - 1, n))];
  const track = new Track(props.durationMs / 1000);
  const cues: SheetCue[] = [];
  const put = (kind: string, pcm: Pcm, t: number, gain: number, pan?: number | ((u: number) => number), room?: number) => {
    cues.push({t: Math.round(Math.max(0, t) * 1000) / 1000, kind});
    // Every sound is brought to the same peak first, so `gain` alone says how loud it is.
    const peak = pcm.reduce((m, v) => Math.max(m, Math.abs(v)), 0) || 1;
    track.put(pcm, t, gain / peak, pan, room);
  };
  /** A row of things arriving one after another, each a step higher; the last is heavier and rings. */
  const lines = (n: number, first: number, step: number, heavy: boolean) => {
    for (let i = 0; i < n; i++) {
      const lastOne = i === n - 1 && n > 1;
      if (heavy) put('knock', thock(rung(KNOCK + i), lastOne ? 1.3 : 1), T(first + i * step), lastOne ? 0.62 : 0.5);
      else put('tap', tap(rung(KNOCK + 2 + i)), T(first + i * step), 0.22);
      if (lastOne) put('note', pluck(rung(NOTE + i)), T(first + i * step), heavy ? 0.24 : 0.16, 0, 0.35);
    }
  };

  // Every card on the sheet in the order it is said, whichever stop it lies on.
  let n = -1;
  p.stops.forEach((stop, at) => {
    const before = p.stops[at - 1];
    if (before) {
      // The travel: a short rush of air as the camera is at its fastest, coming in from the side it is heading for.
      const [dx, dy] = [stop.x - before.x, stop.y - before.y];
      const side = dx > 0 ? 0.75 : dx < 0 ? -0.75 : 0;
      const air = travelAir(T(stop.go), T(stop.at - stop.go));
      put('travel', whoosh(air.dur, dy > 0 ? 0.72 : dy < 0 ? 1.4 : 1, 3 + at), air.t, 0.2, (u) => side * (1 - u) ** 1.5 - side * 0.25 * u, 0.25);
    }
    stop.layers.forEach((s, j) => {
    const k = ++n;
    const first = k === 0;
    // Each card starts its climb from a different rung, so two cards in a row are not the same tune.
    const base = NOTE + (k % 3);
    const c = s.card;
    // A print thrown onto a pile lands with a knock the camera's own arrival does not make.
    if (j > 0 && c.type === 'evidence') put('knock', thock(rung(KNOCK), 0.8), T(s.at - 4), 0.26);
    if (c.type === 'evidence') {
      // These times are the card's own, as BlueprintCards.tsx draws it.
      const t0 = first ? 6 : -10;
      // Footage in a print's place has no page to run or mark.
      const marks = c.insert.clip ? [] : c.insert.marks ?? [];
      put('paper', paper(5 + k), T(s.at + t0), 0.3, 0, 0.22);
      if (first) put('knock', thock(rung(KNOCK)), T(5), 0.5);
      let marksAt = t0 + 6;
      if (c.insert.treatment === 'scroll' && !c.insert.clip) {
        const tall = CARD_W / c.insert.aspect;
        const show = s.speaker ? Math.min(1, Math.max(0.3, (HEAD - (s.box.y - stop.y + LABEL_H + LABEL_GAP)) / c.imgH)) : 1;
        const to = Math.min(Math.max((c.insert.scrollTo ?? 1) * tall - c.imgH * 0.45 * show, 0), Math.max(0, tall - c.imgH));
        const runs = Math.min(30, Math.max(14, Math.round(to / 90))), start = t0 + Math.min(22, Math.max(10, Math.round((s.to - s.at) * 0.2)));
        put('scroll', whoosh(T(runs), 1.5, 61), T(s.at + start), 0.14);
        marksAt = start + runs + 2;
      }
      const redact = c.insert.treatment === 'redact' && marks.length > 0;
      const [m0, each] = redact ? [t0 + Math.min(45, Math.max(18, Math.round((s.to - s.at) * 0.3))), 7] : [marksAt, 8];
      marks.forEach((_, i) => {
        // The pen across each marked line, and a note as it starts: each line a note higher.
        put('pen', swipe(T(10), 9 + i), T(s.at + m0 + i * each), 0.09, (u) => -0.3 + 0.6 * u);
        put('note', pluck(rung(base + i)), T(s.at + m0 + i * each + 1), 0.2, 0, 0.35);
      });
    } else if (c.type === 'stat') {
      const t0 = first ? 0 : -6;
      put('knock', thock(rung(KNOCK)), T(s.at + t0), 0.5);
      // The figure counting up: quick at first and slowing, as the count does, then it lands and rings.
      for (let i = 1; i < 10; i++) put('count', tap(rung(KNOCK + 1 + Math.floor(i / 2))), T(s.at + t0 + 22 * (1 - (1 - i / 10) ** (1 / 3))), 0.1 + i * 0.008);
      const done = T(s.at + t0 + 22);
      put('knock', thock(rung(KNOCK + 2), 1.3), done, 0.6);
      [0, 2, 4].forEach((step, i) => put('note', pluck(rung(base + step)), done + i * 0.07, 0.22, [-0.25, 0.25, 0][i], 0.4));
    } else if (c.type === 'quote') lines(c.lines.length, s.at - 6, 4, false);
    else if (c.type === 'lines') first ? put('knock', thock(rung(KNOCK), 1.2), T(5), 0.6) : lines(c.lines.length, s.at - 8, 6, true);
    else if (c.type === 'opening' && p.hit != null) {
      const o = c.opening, at = p.hit;
      if (o.kind === 'pile') {
        // The print lands, the page is thrown down over it and marked, and the figure is stamped on both.
        const second = Math.min(at - 24, Math.max(10, Math.round((o.secondMs / 1000) * fps)));
        const marked = Math.min(at - 10, second + Math.max(12, Math.round((at - second) * 0.4)));
        put('paper', paper(5), T(5), 0.34);
        put('knock', thock(rung(KNOCK)), T(5), 0.45);
        put('travel', whoosh(0.3, 1, 71), T(second - 2), 0.16, 0.4);
        put('paper', paper(6), T(second + 6), 0.34, 0.2);
        (o.page?.marks ?? []).forEach((_, i) => {
          put('pen', swipe(T(9), 9 + i), T(marked + i * 14), 0.09, (u) => -0.3 + 0.6 * u);
          put('note', pluck(rung(NOTE + i)), T(marked + i * 14 + 1), 0.2, 0, 0.35);
        });
      } else if (o.kind === 'slam' && p.slam) {
        // Each piece is thrown down on its own word, and each a step higher than the last: the photo, the first figure,
        // its line, the print. The pile is whipped off with a rush of air, the stamp is a heavier knock, and the
        // lead-in's words climb to the hit.
        const b = p.slam;
        let step = 0;
        if (b.photo != null) put('paper', paper(5), T(b.photo), 0.3);
        put('knock', thock(rung(KNOCK + step++), 1.2), T(b.first), 0.55);
        if (b.line != null) put('knock', thock(rung(KNOCK + step++)), T(b.line), 0.4);
        if (b.print != null) put('paper', paper(6), T(b.print), 0.3, 0.3);
        put('travel', whoosh(0.3, 1.2, 71), T(b.off) - 0.04, 0.2, (u) => 0.5 - u);
        if (b.stamp != null) put('knock', thock(rung(KNOCK + step++), 1.3), T(b.stamp), 0.6);
        b.lead.forEach((at, i) => put('tap', tap(rung(KNOCK + 2 + i)), T(at), 0.26));
      } else put('knock', thock(rung(KNOCK)), T(5), 0.5);
      put('swell', riser(0.7), T(at) - 0.7, 0.3, 0, 0.1);
      put('hit', impact(rung(KNOCK)), T(at), 1, 0, 0.3);
      put('note', pluck(rung(NOTE + 4)), T(at) + 0.02, 0.18, 0, 0.5);
      if (p.shrink != null) put('shrink', drop(), T(p.shrink), 0.2);
    }
  });
  });
  // The speaker slides in from the side on the first frames.
  if (p.present[0]?.[0] <= 0) put('travel', whoosh(0.42, 1, 83), T(1), 0.2, (u) => 0.8 * (1 - u), 0.2);
  // A figure set beside the thread, on the way past.
  p.lines.forEach((l) => l.label && put('tap', tap(rung(KNOCK + 4)), T(Math.round((l.from + l.to) / 2)), 0.3));
  if (p.map) {
    // The last look: the camera draws back, the closing words land a line at a time, and the chord resolves.
    const back = travelAir(T(p.map.go), T(p.map.at - p.map.go));
    put('travel', whoosh(back.dur, 0.6, 91), back.t, 0.22, 0, 0.35);
    lines(p.map.lines.length, p.map.at - 8, 7, true);
    const home = notes.findIndex((m) => m % 12 === key.scale[0]);
    put('chord', bloom([notes[home], notes[home + 3], notes[home + 5], notes[home + 7]]), T(p.map.at - 8 + (p.map.lines.length - 1) * 7), 0.22, 0, 0.6);
  }
  if (p.home) {
    const air = travelAir(T(p.home.go), T(p.home.at - p.home.go));
    put('travel', whoosh(air.dur, 1.3, 97), air.t, 0.2, 0, 0.3);
  }
  track.finish();
  return {wav: track.wav(), cues: cues.sort((a, b) => a.t - b.t), key: key.name};
}
