import assert from 'node:assert/strict';
import {test} from 'node:test';
import {candidates, cardCrop, clipPlan, parseCrop, parseSearch, shotsFromCuts} from './footage';

test('a search answer is read as videos, and what has no length is left out', () => {
  const out = 'ovg0w4xyA3s\t76\tzdzone\tPepsi Number Fever 1992\n3-PR-MTKy-o\t58.0\tJacob\tABS-CBN News\tPepsi 349\nabcdefghijk\tNA\tLive\tA stream\nnot a line\n';
  assert.deepEqual(parseSearch(out), [
    {id: 'ovg0w4xyA3s', seconds: 76, channel: 'zdzone', title: 'Pepsi Number Fever 1992'},
    {id: '3-PR-MTKy-o', seconds: 58, channel: 'Jacob', title: 'ABS-CBN News Pepsi 349'},
  ]);
});

test('the videos fetched are the short ones, the best of each search in turn, none twice', () => {
  const v = (id: string, seconds: number) => ({id, seconds, channel: 'c', title: id});
  const got = candidates([[v('a', 60), v('long', 900), v('b', 30)], [v('a', 60), v('c', 20)], [v('d', 2), v('e', 300)]], 4);
  assert.deepEqual(got.map((x) => x.id), ['a', 'e', 'b', 'c']);
});

test('a video is split at its cuts: long shots in pieces, the shortest left out', () => {
  assert.deepEqual(shotsFromCuts([2, 2.5, 15], 20), [
    {from: 0, to: 2},
    {from: 2.5, to: 8.75},
    {from: 8.75, to: 15},
    {from: 15, to: 20},
  ]);
  assert.equal(shotsFromCuts(Array.from({length: 99}, (_, i) => (i + 1) * 2), 200, 10).length, 10);
});

test('a shot long enough for its line plays at its own speed from its start', () => {
  const p = clipPlan({from: 10, to: 20}, 4);
  assert.equal(p.speed, 1);
  assert.equal(p.take, 4);
  assert.ok(p.from > 10 && p.from < 10.1);
});

test('a shorter shot is slowed to last, but never below what is watchable', () => {
  const a = clipPlan({from: 0, to: 3.2}, 4);
  assert.ok(a.speed < 1 && a.speed > 0.6);
  assert.ok(Math.abs(a.take / a.speed - 4) < 0.01);
  assert.equal(clipPlan({from: 0, to: 1.5}, 5).speed, 0.6);
});

test('black bars are cropped off, and a dark shot is not mistaken for them', () => {
  const log = '[Parsed_cropdetect_0] x1:80 crop=480:360:80:0\n[Parsed_cropdetect_0] crop=480:356:80:2\n';
  assert.deepEqual(parseCrop(log, 640, 360), {w: 480, h: 356, x: 80, y: 2});
  assert.deepEqual(parseCrop('crop=100:60:270:150', 640, 360), {w: 640, h: 360, x: 0, y: 0});
  assert.deepEqual(parseCrop('crop=636:358:2:0', 640, 360), {w: 640, h: 360, x: 0, y: 0});
  assert.deepEqual(parseCrop('', 640, 360), {w: 640, h: 360, x: 0, y: 0});
});

test('footage taller than a card may stand is shown by its middle', () => {
  assert.equal(cardCrop({w: 640, h: 360, x: 0, y: 0}).h, 360);
  const c = cardCrop({w: 640, h: 480, x: 0, y: 0});
  // A card is 960 wide and a clip may stand 600 tall.
  assert.equal(c.h, 400);
  assert.equal(c.y, 40);
  assert.equal(c.aspect, 1.6);
});
