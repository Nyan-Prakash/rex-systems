import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import type {Scene} from '../types';

/**
 * Sound effects. Each kind plays assets/sfx/<kind>.wav when that file exists
 * (48 kHz mono 16-bit; see CREDITS.md there). A kind with no file falls back to
 * a sound synthesized here from sine waves and noise.
 */
export const SFX_KINDS = ['whoosh', 'pop', 'thud', 'coin', 'tick', 'rise', 'ding', 'slice', 'fall'] as const;
export type SfxKind = (typeof SFX_KINDS)[number];
/** t in seconds; gain 1 = the kind's normal level. */
export type SfxCue = {t: number; kind: SfxKind; gain?: number};

const SR = 48000;
const TAU = Math.PI * 2;

/** Repeatable noise, so the same cues always give the same file. */
function noise(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    return s / 0x80000000 - 1;
  };
}

/** Noise through a resonant band-pass whose centre moves over time. */
function sweptNoise(dur: number, freq: (u: number) => number, env: (u: number) => number, q: number, seed: number) {
  const n = Math.round(dur * SR), out = new Float32Array(n), rnd = noise(seed);
  let low = 0, band = 0;
  for (let i = 0; i < n; i++) {
    const u = i / n, f = 2 * Math.sin((Math.PI * Math.min(freq(u), SR / 6.5)) / SR);
    const high = rnd() - low - band / q;
    band += f * high; low += f * band;
    out[i] = band * env(u);
  }
  return out;
}

/** A tone whose pitch moves over time, with harmonics. */
function tone(dur: number, freq: (u: number) => number, env: (u: number, t: number) => number, harmonics: number[] = [1]) {
  const n = Math.round(dur * SR), out = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const u = i / n;
    phase += (TAU * freq(u)) / SR;
    let v = 0;
    harmonics.forEach((h, k) => (v += h * Math.sin(phase * (k + 1))));
    out[i] = v * env(u, i / SR);
  }
  return out;
}

const add = (a: Float32Array, b: Float32Array, gain = 1, at = 0) => {
  const out = new Float32Array(Math.max(a.length, at + b.length));
  out.set(a);
  for (let i = 0; i < b.length; i++) out[at + i] += b[i] * gain;
  return out;
};
const decay = (rate: number) => (_u: number, t: number) => Math.exp(-t * rate);
/** Soft start so nothing clicks. */
const attack = (ms: number, f: (u: number, t: number) => number) => (u: number, t: number) => Math.min(1, (t * 1000) / ms) * f(u, t);

/** One sound per kind. `anchor` is where the hit lands, in seconds from the start of the sound. */
const SOUNDS: Record<SfxKind, () => {pcm: Float32Array; anchor: number}> = {
  // A colour-block wipe: air moving past, loudest as the block covers the frame.
  whoosh: () => ({pcm: sweptNoise(0.5, (u) => 500 + 3200 * Math.sin(u * Math.PI) ** 1.5, (u) => Math.sin(u * Math.PI) ** 2 * 0.9, 1.4, 11), anchor: 0.25}),
  // Something popping onto the screen.
  pop: () => ({pcm: tone(0.11, (u) => 380 + 520 * Math.min(1, u * 5), attack(2, decay(38)), [1, 0.25]), anchor: 0.005}),
  // A rubber stamp: a low hit plus the slap of the pad.
  thud: () => {
    const body = tone(0.34, (u) => 135 - 80 * u, attack(1.5, decay(15)), [1, 0.4]);
    return {pcm: add(body, sweptNoise(0.07, () => 1700, (u) => (1 - u) ** 3, 0.8, 23), 0.55), anchor: 0.004};
  },
  coin: () => {
    const a = tone(0.42, () => 1975, attack(1, decay(11)), [1, 0.3]);
    return {pcm: add(a, tone(0.36, () => 2637, attack(1, decay(10)), [1, 0.25]), 0.9, Math.round(0.055 * SR)), anchor: 0.003};
  },
  tick: () => ({pcm: add(tone(0.035, () => 2300, attack(0.5, decay(170))), sweptNoise(0.02, () => 4200, (u) => (1 - u) ** 4, 1, 31), 0.5), anchor: 0.001}),
  // A climbing line: pitch gliding up with a little shimmer.
  rise: () => ({pcm: tone(1.3, (u) => 300 * 2 ** (u * 1.6), (u) => Math.sin(Math.min(1, u * 1.15) * Math.PI) ** 0.8 * (0.8 + 0.2 * Math.sin(u * 90)) * 0.5, [1, 0.35, 0.12]), anchor: 0}),
  ding: () => ({pcm: tone(0.95, () => 1318.5, attack(1.5, decay(4.6)), [1, 0.5, 0.2, 0.12]), anchor: 0.003}),
  // A quick cut through paper.
  slice: () => ({pcm: sweptNoise(0.17, (u) => 2500 + 5200 * u, (u) => Math.sin(u * Math.PI) ** 0.7 * (1 - u * 0.4), 2.2, 41), anchor: 0.03}),
  // Something dropping away.
  fall: () => ({pcm: tone(0.6, (u) => 880 * 2 ** (-u * 1.8), (u) => Math.sin(u * Math.PI) ** 0.9 * 0.5, [1, 0.2]), anchor: 0}),
};
const LEVEL: Record<SfxKind, number> = {whoosh: 0.6, pop: 0.5, thud: 0.95, coin: 0.4, tick: 0.3, rise: 0.4, ding: 0.5, slice: 0.5, fall: 0.4};
/** Kinds that are a movement, not a hit: they start on the cue (the whoosh is centred on it). */
const SWEEPS: SfxKind[] = ['whoosh', 'rise', 'fall'];

/** A recorded sound from assets/sfx, peak-normalised. A hit is anchored where it first gets loud. */
function sample(dir: string, kind: SfxKind, take = 1) {
  const file = path.join(dir, take > 1 ? `${kind}-${take}.wav` : `${kind}.wav`);
  if (!existsSync(file)) return null;
  const buf = readFileSync(file), data = buf.indexOf('data', 12) + 8;
  if (buf.readUInt32LE(24) !== SR || buf.readUInt16LE(22) !== 1 || buf.readUInt16LE(34) !== 16) throw new Error(`${file} must be 48 kHz mono 16-bit`);
  const pcm = new Float32Array((buf.length - data) >> 1);
  let peak = 0, peakAt = 0;
  for (let i = 0; i < pcm.length; i++) {
    pcm[i] = buf.readInt16LE(data + i * 2) / 32768;
    if (Math.abs(pcm[i]) > peak) { peak = Math.abs(pcm[i]); peakAt = i; }
  }
  let loud = 0;
  while (loud < pcm.length && Math.abs(pcm[loud]) < peak * 0.4) loud++;
  for (let i = 0; i < pcm.length; i++) pcm[i] /= peak || 1;
  return {pcm, anchor: kind === 'whoosh' ? peakAt / SR : SWEEPS.includes(kind) ? 0 : loud / SR};
}

/** Cues for a layout edit with no film: a whoosh on each layout change, a pop when an insert comes on. */
export function cuesFromScenes(scenes: Scene[]): SfxCue[] {
  const cues: SfxCue[] = [];
  scenes.forEach((s, i) => {
    if (i > 0 && s.layout !== scenes[i - 1].layout) cues.push({t: s.startMs / 1000, kind: 'whoosh'});
    if (s.insert.type !== 'none') cues.push({t: s.startMs / 1000 + 0.2, kind: 'pop'});
    if (s.insert.type === 'stat') cues.push({t: s.startMs / 1000 + 0.45, kind: 'ding', gain: 0.7});
  });
  return cues;
}

/**
 * The blueprint style's sounds, which are few and quiet: air as the camera travels, a tick as type lands.
 * `glides` are the frames each travel takes, `lands` the frames something is set down.
 */
export function cuesFromSheet(glides: {go: number; at: number}[], lands: number[], fps: number): SfxCue[] {
  return [
    ...glides.map((g) => ({t: (g.go + (g.at - g.go) * 0.4) / fps, kind: 'whoosh' as const, gain: 0.45})),
    ...lands.map((f) => ({t: f / fps, kind: 'tick' as const, gain: 0.6})),
  ].sort((a, b) => a.t - b.t);
}

/** Every take of a kind: <kind>.wav, <kind>-2.wav, ... or the synthesized sound when there are no files. */
function takes(kind: SfxKind, sfxDir?: string) {
  const found = [];
  for (let n = 1; sfxDir; n++) {
    const s = sample(sfxDir, kind, n);
    if (!s) break;
    found.push(s);
  }
  return found.length ? found : [SOUNDS[kind]()];
}

/** Play a sound faster or slower, which also moves its pitch. */
function repitch(pcm: Float32Array, rate: number) {
  const out = new Float32Array(Math.floor(pcm.length / rate));
  for (let i = 0; i < out.length; i++) {
    const x = i * rate, j = Math.floor(x);
    out[i] = pcm[j] + ((pcm[j + 1] ?? 0) - pcm[j]) * (x - j);
  }
  return out;
}

/**
 * All cues on one mono track, peak-normalised to 1. So that a sound heard twice
 * is not the same sound twice, each kind rotates through its takes and every
 * cue is nudged in pitch by up to about a semitone either way.
 */
export function buildTrack(cues: SfxCue[], durationSec: number, sfxDir?: string) {
  const track = new Float32Array(Math.ceil(durationSec * SR));
  const made = new Map<SfxKind, {pcm: Float32Array; anchor: number}[]>();
  const used = new Map<SfxKind, number>();
  for (const cue of cues) {
    if (!made.has(cue.kind)) made.set(cue.kind, takes(cue.kind, sfxDir));
    const n = used.get(cue.kind) ?? 0;
    used.set(cue.kind, n + 1);
    const all = made.get(cue.kind)!, take = all[n % all.length];
    // Steps through 7 pitches in an order that does not sound like a scale.
    const rate = 2 ** ((((n * 3) % 7) - 3) / 36);
    const pcm = SWEEPS.includes(cue.kind) && cue.kind !== 'whoosh' ? take.pcm : repitch(take.pcm, rate);
    const start = Math.round((cue.t - take.anchor / (pcm === take.pcm ? 1 : rate)) * SR), gain = LEVEL[cue.kind] * (cue.gain ?? 1);
    for (let i = Math.max(0, -start); i < pcm.length && start + i < track.length; i++) track[start + i] += pcm[i] * gain;
  }
  let peak = 0;
  for (const v of track) peak = Math.max(peak, Math.abs(v));
  if (peak > 0) for (let i = 0; i < track.length; i++) track[i] /= peak;
  return track;
}

function wav(pcm: Float32Array) {
  const buf = Buffer.alloc(44 + pcm.length * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + pcm.length * 2, 4); buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(pcm.length * 2, 40);
  for (let i = 0; i < pcm.length; i++) buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, pcm[i])) * 32767), 44 + i * 2);
  return buf;
}

/** Write all the cues to one wav file, ready to be mixed under the voice. */
export function writeSfx(wavOut: string, cues: SfxCue[], durationSec: number, sfxDir?: string) {
  const sorted = [...cues].sort((a, b) => a.t - b.t);
  writeFileSync(wavOut, wav(buildTrack(sorted, durationSec, sfxDir)));
  return sorted.length;
}
