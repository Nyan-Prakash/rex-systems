import assert from 'node:assert/strict';
import {test} from 'node:test';
import type {Scene} from '../types';
import {GAP_X, GAP_Y, H, headlineLines, laid, plan, poseAt, speakerAt, W} from './plan';

const scene = (i: number, extra: Partial<Scene> = {}): Scene => ({startMs: i * 3000, endMs: (i + 1) * 3000, layout: 'cutout_over', insert: {type: 'stat', value: `${i}`, label: 'things'}, emphasisMs: [], line: '', ...extra});
const reel = (scenes: Scene[], extra = {}) => ({scenes, fps: 30, durationMs: scenes[scenes.length - 1].endMs, ...extra});

test('each scene has a stop of its own, and no two share a place', () => {
  const p = plan(reel(Array.from({length: 9}, (_, i) => scene(i, {move: (['right', 'down', 'up'] as const)[i % 3]}))));
  assert.equal(p.stops.length, 9);
  assert.equal(new Set(p.stops.map((s) => s.cell.join())).size, 9);
  assert.equal(p.lines.length, 8);
});

test('a fall is below and a rise above; what comes next is across', () => {
  const p = plan(reel([scene(0), scene(1), scene(2, {move: 'down'}), scene(3, {move: 'up'}), scene(4)]));
  const at = p.stops.map((s) => [s.x, s.y]);
  assert.deepEqual(at[1], [GAP_X, 0]);
  assert.deepEqual(at[2], [GAP_X, GAP_Y]);
  // Up from there is taken, so it goes on across instead.
  assert.deepEqual(at[3], [2 * GAP_X, GAP_Y]);
});

test('the camera rests on each stop while its line is said, and never jumps', () => {
  const p = plan(reel(Array.from({length: 6}, (_, i) => scene(i))));
  for (const s of p.stops.slice(1)) {
    assert.ok(s.go < s.from && s.at > s.from && s.at < s.to, 'it leaves before the line and settles within it');
    const pose = poseAt(p, s.at + 1);
    assert.ok(Math.abs(pose.x - (s.x + W / 2)) < 40 && Math.abs(pose.y - (s.y + H / 2)) < 40);
  }
  for (let f = 1; f < p.total; f++) assert.ok(Math.hypot(poseAt(p, f).x - poseAt(p, f - 1).x, poseAt(p, f).y - poseAt(p, f - 1).y) < 230, `a jump at frame ${f}`);
});

test('with closing words the last scene shows the whole sheet, without the speaker', () => {
  const scenes = [scene(0), scene(1), scene(2), scene(3, {layout: 'full_animation', insert: {type: 'none'}})];
  const p = plan(reel(scenes, {closing: 'A tenth of the price'}));
  assert.equal(p.stops.length, 3);
  assert.ok(p.map && p.map.z < 0.4);
  assert.deepEqual(p.map!.lines, ['A TENTH OF', 'THE PRICE']);
  assert.equal(speakerAt(p, p.total - 1).away, 1);
  assert.equal(speakerAt(p, 60).away, 0);
  // Every card is inside what the camera sees at the end.
  const end = poseAt(p, (p.home?.go ?? p.total) - 1);
  for (const s of p.stops) assert.ok(Math.abs(s.box.x + s.box.w / 2 - end.x) * end.z < W / 2 && Math.abs(s.box.y - end.y) * end.z < H / 2);
});

test('the hook shrinks its number, and the reel ends on the frame it began with', () => {
  const scenes = [scene(0, {endMs: 6000}), scene(2), scene(3), scene(4), scene(5, {layout: 'full_animation', insert: {type: 'none'}})];
  const p = plan(reel(scenes, {closing: 'A tenth of the price', opening: {kind: 'number', endMs: 6000, hitMs: 1500, label: 'x', prefix: '$', value: 44.6, suffix: '', unit: 'billion', stamp: '', after: {value: 4.48, label: 'y', note: 'A tenth'}}}));
  assert.ok(!p.peek && p.home && p.shrink);
  assert.ok(p.shrink > p.hit!);
  const second = p.stops[1];
  assert.ok(Math.abs(poseAt(p, second.at + 1).x - (second.x + W / 2)) < 40);
  // The speaker slides in at the start and is in shot by the time the figure has landed; they are out again at the end.
  assert.ok(speakerAt(p, 2).x > 1000 && Math.abs(speakerAt(p, 24).x) < 1);
  assert.equal(speakerAt(p, p.total - 1).away, 1);
  const [first, last] = [poseAt(p, 0), poseAt(p, p.total - 1)];
  assert.ok(Math.abs(first.x - last.x) < 1 && Math.abs(first.y - last.y) < 1 && Math.abs(first.z - last.z) < 0.001);
});

test('an opening is the first stop, and the scenes said under it wait for it to end', () => {
  const p = plan(reel([scene(0), scene(1), scene(2)], {opening: {kind: 'number', endMs: 5000, hitMs: 1500, label: 'x', prefix: '$', value: 44.6, suffix: '', unit: 'billion', stamp: 'GONE'}}));
  assert.equal(p.stops[0].card.type, 'opening');
  // The first scene is over before the opening is; the second has a second left, and starts when the opening ends.
  assert.deepEqual(p.stops.map((s) => s.scene), [-1, 1, 2]);
  assert.equal(p.stops[1].from, 150);
});

test('a scene that stays is laid on the stop before it, and the camera does not move for it', () => {
  const print = (i: number, extra: Partial<Scene> = {}) => scene(i, {insert: {type: 'evidence', src: `e${i}.png`, credit: 'A source', aspect: 1.4}, ...extra});
  const p = plan(reel([scene(0), print(1), print(2, {move: 'stay'}), print(3, {move: 'stay'}), scene(4, {move: 'stay'}), print(5, {move: 'down', link: '-90%'}), print(6, {move: 'stay'})]));
  assert.deepEqual(p.stops.map((s) => s.layers.map((l) => l.scene)), [[0], [1, 2, 3, 4], [5, 6]]);
  assert.equal(p.lines.length, 2);
  assert.equal(p.lines[1].label?.text, '-90%');
  const pile = p.stops[1];
  assert.deepEqual([pile.to, p.stops[2].from], [450, 450]);
  // Each card has its own line's frames, and all of a pile share a top edge.
  assert.deepEqual(pile.layers.map((l) => [l.from, l.to]), [[90, 180], [180, 270], [270, 360], [360, 450]]);
  assert.equal(new Set(pile.layers.map((l) => l.box.y)).size, 1);
  // The camera is on the pile for all of it.
  for (const l of pile.layers.slice(1)) assert.ok(Math.abs(poseAt(p, l.at).x - (pile.x + W / 2)) < 45 && poseAt(p, l.at).z > 0.9);
  // The second print is not there until its line, lands on the first, and is two down once the third has landed.
  assert.equal(laid(pile.layers, 1, 160), null);
  assert.deepEqual(laid(pile.layers, 1, 200), {land: 1, under: 0, gone: 0});
  assert.equal(laid(pile.layers, 0, 200)!.under, 1);
  assert.equal(laid(pile.layers, 0, 300)!.under, 2);
  // Type cannot lie on prints: the pile is cleared for it, and it is cleared for whatever comes after.
  assert.equal(laid(pile.layers, 2, 400), null);
  assert.deepEqual(laid(pile.layers, 3, 400), {land: 1, under: 0, gone: 0});
});

test('nothing is laid on what the reel opens on', () => {
  const p = plan(reel([scene(0), scene(1, {move: 'stay'}), scene(2, {move: 'stay'})]));
  assert.deepEqual(p.stops.map((s) => s.layers.length), [1, 2]);
});

test('a headline is set in a few even lines', () => {
  assert.deepEqual(headlineLines('Sometimes you are lucky'), ['Sometimes', 'you are', 'lucky']);
  assert.deepEqual(headlineLines('Gone'), ['Gone']);
});
