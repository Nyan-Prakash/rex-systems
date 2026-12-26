import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {test} from 'node:test';

process.env.REX_TRIALS_DIR = mkdtempSync(path.join(tmpdir(), 'rex-trials-'));
const {create, due, inUse, load, patch} = await import('./ledger.ts');
const {findings, rows, verdict} = await import('./score.ts');
type Experiment = import('./ledger.ts').Experiment;

const HOUR = 3_600_000;
const reading = (checkpoint: 24 | 72 | null, m: {views: number; skip?: number | null; watchMs?: number; shares?: number}) => ({
  at: 0,
  hours: checkpoint ?? 5,
  checkpoint,
  metrics: {views: m.views, reach: null, likes: null, comments: null, shares: m.shares ?? null, saved: null, ig_reels_avg_watch_time: m.watchMs ?? null, ig_reels_video_view_total_time: null, reels_skip_rate: m.skip === undefined ? null : m.skip},
});
const exp = (variable: Experiment['variable'], variants: [string, ReturnType<typeof reading>[]][]): Experiment => ({
  id: 't', name: 't', variable, caption: '', createdAt: 0,
  variants: variants.map(([label, readings], i) => ({id: 'abcd'[i], label, run: label, lengthSec: 40, mediaId: String(i), postedAt: 0, readings})),
});

test('a test is made with two to four different, labelled videos, and a video is tested once', () => {
  assert.throws(() => create({name: 'x', variable: 'hook', variants: [{run: 'a', label: 'q'}]}), /two to four/);
  assert.throws(() => create({name: 'x', variable: 'hook', variants: [{run: 'a', label: 'q'}, {run: 'b', label: 'Q'}]}), /own label/);
  assert.throws(() => create({name: 'x', variable: 'mood', variants: [{run: 'a', label: 'q'}, {run: 'b', label: 'r'}]}), /what differs/);
  const made = create({name: 'Hoover: hooks!', variable: 'hook', variants: [{run: 'a', label: 'question'}, {run: 'b', label: 'claim'}]});
  assert.equal(made.id, 'hoover-hooks');
  assert.deepEqual(made.variants.map((v) => v.id), ['a', 'b']);
  assert.ok(inUse().has('a'));
  assert.throws(() => create({name: 'again', variable: 'edit', variants: [{run: 'a', label: 'x'}, {run: 'c', label: 'y'}]}), /already in another test/);
  assert.equal(create({name: 'Hoover hooks', variable: 'hook', variants: [{run: 'c', label: 'q'}, {run: 'd', label: 'r'}]}).id, 'hoover-hooks-2');
  patch('hoover-hooks', 'b', (v) => (v.mediaId = '99'));
  assert.equal(load('hoover-hooks')!.variants[1].mediaId, '99');
  assert.equal(load('../etc'), null);
});

test('readings fall due at 24 and 72 hours, once each, and a missed 24-hour reading is not faked', () => {
  const v = {id: 'a', label: 'q', run: 'r', lengthSec: 30, mediaId: '1', postedAt: 1, readings: [] as ReturnType<typeof reading>[]};
  assert.deepEqual(due(v, 23 * HOUR), []);
  assert.deepEqual(due(v, 25 * HOUR), [24]);
  assert.deepEqual(due(v, 60 * HOUR), []);
  assert.deepEqual(due(v, 80 * HOUR), [72]);
  v.readings.push(reading(72, {views: 1}));
  assert.deepEqual(due(v, 80 * HOUR), []);
  assert.deepEqual(due({...v, mediaId: undefined}, 80 * HOUR), []);
});

test('a hook test is won on skip rate, and only by a wide gap', () => {
  const clear = exp('hook', [['question', [reading(24, {views: 900, skip: 40})]], ['claim', [reading(24, {views: 1100, skip: 55})]]]);
  assert.deepEqual({...verdict(clear), lead: null}, {state: 'clear', checkpoint: 24, metric: 'skipPct', winner: 'a', lead: null, compared: ['a', 'b'], limited: []});
  const close = exp('hook', [['question', [reading(24, {views: 900, skip: 50})]], ['claim', [reading(24, {views: 1100, skip: 53})]]]);
  assert.equal(verdict(close).state, 'close');
});

test('the rates are per view, and a skip rate given as a fraction reads as a percentage', () => {
  const [a] = rows(exp('edit', [['cartoon', [reading(24, {views: 2000, skip: 0.42, watchMs: 10_000, shares: 30})]], ['plain', []]]));
  assert.equal(a.skipPct, 42);
  assert.equal(a.watchSec, 10);
  assert.equal(a.watchedPct, 25);
  assert.equal(a.sharesPerK, 15);
  assert.equal(a.savesPerK, null);
});

test('no winner before a shared checkpoint, or on too few views', () => {
  assert.equal(verdict(exp('hook', [['q', []], ['c', []]])).state, 'waiting');
  assert.equal(verdict(exp('hook', [['q', [reading(null, {views: 900, skip: 10})]], ['c', [reading(24, {views: 900, skip: 60})]]])).state, 'early');
  assert.equal(verdict(exp('hook', [['q', [reading(24, {views: 90, skip: 10})]], ['c', [reading(24, {views: 900, skip: 60})]]])).state, 'thin');
});

test('the 72-hour numbers replace the 24-hour ones once every version has them', () => {
  const e = exp('edit', [['cartoon', [reading(24, {views: 500, watchMs: 8000}), reading(72, {views: 3000, watchMs: 20_000})]], ['plain', [reading(24, {views: 500, watchMs: 16_000}), reading(72, {views: 3000, watchMs: 10_000})]]]);
  assert.deepEqual([verdict(e).checkpoint, verdict(e).winner, verdict(e).metric], [72, 'a', 'watchedPct']);
});

test('a version starved of views is flagged, not compared', () => {
  const e = exp('hook', [['q', [reading(24, {views: 5000, skip: 40})]], ['c', [reading(24, {views: 4000, skip: 60})]], ['s', [reading(24, {views: 30, skip: 5})]]]);
  const v = verdict(e);
  assert.deepEqual([v.winner, v.limited, v.compared], ['a', ['c'], ['a', 'b']]);
});

test('findings count wins per label across tests, whatever the capitals', () => {
  const win = (first: string, second: string) => exp('hook', [[first, [reading(24, {views: 900, skip: 30})]], [second, [reading(24, {views: 900, skip: 60})]]]);
  const close = exp('hook', [['Story', [reading(24, {views: 900, skip: 50})]], ['question', [reading(24, {views: 900, skip: 51})]]]);
  assert.deepEqual(findings([win('Question', 'claim'), win('question', 'story'), win('claim', 'question'), close]), [
    {variable: 'hook', label: 'Question', wins: 2, tests: 3},
    {variable: 'hook', label: 'claim', wins: 1, tests: 2},
    {variable: 'hook', label: 'story', wins: 0, tests: 1},
  ]);
});
