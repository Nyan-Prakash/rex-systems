import assert from 'node:assert/strict';
import {test} from 'node:test';
import {plan} from '../blueprint/plan';
import type {Scene} from '../types';
import {sheetSound, travelAir, TRAVEL_MAX} from './sheetsound';

const scene = (i: number, extra: Partial<Scene> = {}): Scene => ({startMs: i * 3000, endMs: (i + 1) * 3000, layout: 'cutout_over', insert: {type: 'stat', value: `${i}`, label: 'things'}, emphasisMs: [], line: '', ...extra});
const reel = (scenes: Scene[]) => ({scenes, fps: 30, durationMs: scenes[scenes.length - 1].endMs});
/** The loudest sample in a stretch of a 48 kHz stereo 16-bit wav, 0 to 1. */
const peak = (wav: Buffer, from: number, to: number) => {
  let m = 0;
  for (let i = 44 + Math.round(from * 48000) * 4; i < 44 + Math.round(to * 48000) * 4 && i + 1 < wav.length; i += 2) m = Math.max(m, Math.abs(wav.readInt16LE(i)) / 32768);
  return m;
};

test('a stereo track as long as the reel, the same every time', () => {
  const r = reel([scene(0), scene(1), scene(2)]);
  const a = sheetSound(r), b = sheetSound(r);
  assert.equal(a.wav.readUInt16LE(22), 2);
  assert.equal(a.wav.readUInt32LE(24), 48000);
  assert.equal(a.wav.length, 44 + 9 * 48000 * 4);
  assert.ok(a.wav.equals(b.wav));
  assert.equal(a.key, 'F major');
});

test('the air is short and at the camera\'s fastest, and the knock is on the frame the figure cuts in', () => {
  const r = reel([scene(0), scene(1), scene(2)]);
  const p = plan(r), made = sheetSound(r);
  const second = p.stops[1];
  const knock = (second.at - 6) / 30;
  assert.ok(made.cues.some((c) => c.kind === 'knock' && Math.abs(c.t - knock) < 0.001));
  const air = travelAir(second.go / 30, (second.at - second.go) / 30);
  assert.ok(made.cues.some((c) => c.kind === 'travel' && Math.abs(c.t - air.t) < 0.001));
  assert.ok(air.dur <= TRAVEL_MAX && air.t > second.go / 30 && air.t + air.dur < second.at / 30);
  // Its loudest moment is where the move's is, a third of the way through.
  assert.ok(Math.abs(air.t + 0.327 * air.dur - (second.go + 0.327 * (second.at - second.go)) / 30) < 0.001);
  // A move shorter than the air gets air as long as itself.
  assert.deepEqual(travelAir(2, 0.4), {t: 2, dur: 0.4});
  // Loud on the knock, and nothing clipped anywhere.
  assert.ok(peak(made.wav, knock, knock + 0.05) > 0.3);
  assert.ok(peak(made.wav, 0, 9) < 0.99);
  // Silent once the last card's sounds have died away.
  assert.ok(peak(made.wav, 8.7, 9) < 0.01);
});

test('lines of type climb, a quote is tapped in, and marked words are penned', () => {
  const r = reel([
    scene(0),
    scene(1, {insert: {type: 'headline', title: 'One. Two. Three.'}}),
    scene(2, {insert: {type: 'quote', text: 'Short words', source: 'Someone'}}),
    scene(3, {insert: {type: 'evidence', src: 'a.png', aspect: 1.5, credit: 'A paper', marks: [[0.1, 0.1, 0.5, 0.05], [0.1, 0.2, 0.5, 0.05]]} as Scene['insert']}),
  ]);
  const kinds = (k: number) => {
    const p = plan(r), [from, to] = [(p.stops[k].go) / 30, (p.stops[k + 1]?.go ?? 1e9) / 30];
    return sheetSound(r).cues.filter((c) => c.t >= from && c.t < to).map((c) => c.kind);
  };
  assert.equal(kinds(1).filter((k) => k === 'knock').length, 3);
  assert.ok(kinds(2).includes('tap') && !kinds(2).includes('knock'));
  assert.deepEqual(kinds(3).filter((k) => k === 'pen' || k === 'paper'), ['paper', 'pen', 'pen']);
});
