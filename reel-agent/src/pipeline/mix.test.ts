import assert from 'node:assert/strict';
import {mkdtempSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {test} from 'node:test';
import {pickMusic, trackMoods} from './mix';
import {readMood, readStory, readTurn} from './mood';
import {gainExpr, levelAt, musicShape} from './musicshape';

/** A music folder with empty files of these names, and these moods for them. */
const folder = (moods: Record<string, unknown>, extra: string[] = []) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'music-'));
  for (const n of [...Object.keys(moods), ...extra]) writeFileSync(path.join(dir, n), '');
  writeFileSync(path.join(dir, 'moods.json'), JSON.stringify(moods));
  return dir;
};
const names = (dir: string, want: Parameters<typeof pickMusic>[2], runs = 40) =>
  new Set(Array.from({length: runs}, (_, i) => path.basename(pickMusic(dir, `run-${i}`, want)!.file)));

test('a track is picked from those with the mood', () => {
  const dir = folder({'a.mp3': ['mischief'], 'b.mp3': ['dark'], 'c.mp3': ['dark', 'caper'], 'd.mp3': ['caper']});
  assert.deepEqual([...names(dir, {mood: 'dark'})].sort(), ['b.mp3', 'c.mp3']);
  assert.equal(pickMusic(dir, 'x', {mood: 'dark'})!.mood, 'dark');
});

test('the same run always gets the same track', () => {
  const dir = folder({'a.mp3': ['dark'], 'b.mp3': ['dark'], 'c.mp3': ['dark']});
  assert.equal(pickMusic(dir, 'pepsi', {mood: 'dark'})!.file, pickMusic(dir, 'pepsi', {mood: 'dark'})!.file);
});

test('with no track of the mood, the nearest mood that has one is used', () => {
  const dir = folder({'a.mp3': ['mischief'], 'd.mp3': ['caper']});
  const got = pickMusic(dir, 'x', {mood: 'dark'})!;
  assert.equal(path.basename(got.file), 'd.mp3');
  assert.equal(got.mood, 'caper');
  // Stakes comes before mischief for a dark story.
  assert.equal(pickMusic(folder({'a.mp3': ['mischief'], 'p.mp3': ['stakes']}), 'x', {mood: 'dark'})!.mood, 'stakes');
});

test('with no track tagged at all, any track is used and no mood is claimed', () => {
  const dir = folder({'a.mp3': []}, ['untagged.mp3']);
  const got = pickMusic(dir, 'x', {mood: 'dark'})!;
  assert.equal(got.mood, undefined);
  assert.equal(names(dir, {mood: 'dark'}).size, 2);
});

test('tracks that last the whole video are preferred', () => {
  const dir = folder({'short.mp3': ['caper'], 'long.mp3': ['caper']});
  const lengthOf = (f: string) => (f.endsWith('short.mp3') ? 60 : 120);
  assert.deepEqual([...names(dir, {mood: 'caper', durationSec: 66, lengthOf})], ['long.mp3']);
  // None lasts long enough: the mood still decides.
  assert.equal(names(dir, {mood: 'caper', durationSec: 300, lengthOf}).size, 2);
});

test('the tracks of the videos just before are passed over, and a run keeps the track it had', () => {
  const dir = folder({'a.mp3': ['dark'], 'b.mp3': ['dark'], 'c.mp3': ['dark']});
  assert.deepEqual([...names(dir, {mood: 'dark', recent: ['a.mp3', 'c.mp3']})], ['b.mp3']);
  // With every track used lately, the least recent one comes round again.
  assert.deepEqual([...names(dir, {mood: 'dark', recent: ['a.mp3', 'c.mp3', 'b.mp3']})], ['b.mp3']);
  assert.deepEqual([...names(dir, {mood: 'dark', keep: 'a.mp3', recent: ['a.mp3']})], ['a.mp3']);
  // A kept track that no longer fits the story is let go.
  assert.deepEqual([...names(folder({'a.mp3': ['caper'], 'b.mp3': ['dark']}), {mood: 'dark', keep: 'a.mp3'})], ['b.mp3']);
});

test('without a mood every track can be picked, and an empty folder gives none', () => {
  const dir = folder({'a.mp3': ['mischief'], 'b.mp3': ['dark']});
  assert.equal(names(dir, {}).size, 2);
  assert.equal(pickMusic(mkdtempSync(path.join(tmpdir(), 'music-')), 'x'), null);
});

test('moods that are not moods are left out of a track\'s tags', () => {
  const dir = folder({'a.mp3': ['dark', 'spooky'], 'b.mp3': 'caper'});
  assert.deepEqual(trackMoods(dir), {'a.mp3': ['dark'], 'b.mp3': []});
});

test('the mood is read from the reply, or not at all', () => {
  assert.equal(readMood({mood: 'Dark '}), 'dark');
  assert.equal(readMood({mood: 'spooky'}), null);
  assert.equal(readMood(null), null);
  const lines = ['a', 'b', 'c', 'd', 'e'];
  assert.deepEqual(readStory(lines, () => ({mood: 'caper', turn: 3})), {mood: 'caper', turn: 3});
  assert.equal(readStory(lines, () => {
    throw new Error('not logged in');
  }), null);
});

test('the turn is a line in the middle of the story, or none', () => {
  assert.equal(readTurn({turn: 3}, 6), 3);
  assert.equal(readTurn({turn: 1}, 6), null);
  assert.equal(readTurn({turn: 5}, 6), null);
  assert.equal(readTurn({turn: null}, 6), null);
  assert.equal(readTurn({turn: '3'}, 6), null);
});

test('the music is up for the hook, climbs through the sections and lifts into the last line', () => {
  const shape = musicShape({durationSec: 60, sections: [0, 15, 30, 45], lastFrom: 56});
  assert.equal(levelAt(shape, 1), 3);
  assert.equal(levelAt(shape, 5), -2);
  assert.equal(levelAt(shape, 16), -1);
  assert.equal(levelAt(shape, 46), 1);
  assert.equal(levelAt(shape, 59.5), 5);
  for (let t = 4.5; t <= 60; t += 0.5) assert.ok(levelAt(shape, t) >= levelAt(shape, t - 0.5), `after the hook it never falls, at ${t}`);
  for (let i = 1; i < shape.length; i++) assert.ok(shape[i].t >= shape[i - 1].t);
});

test('the hook lasts as long as the opening, within reason', () => {
  const o = {durationSec: 60, sections: [0, 15, 30, 45], lastFrom: 56};
  assert.equal(levelAt(musicShape({...o, hookTo: 4.4}), 4.3), 3);
  assert.equal(levelAt(musicShape({...o, hookTo: 20}), 5.9), -2);
  // A section that starts under the hook does not pull it down.
  assert.equal(levelAt(musicShape({...o, sections: [0, 2, 30]}), 2.5), 3);
});

test('the last note rings once the speaker has stopped', () => {
  const o = {durationSec: 60, sections: [0, 15, 30, 45], lastFrom: 56};
  assert.equal(levelAt(musicShape({...o, speechEnd: 59}), 58.9), 5);
  assert.equal(levelAt(musicShape({...o, speechEnd: 59}), 59.5), 7);
  // Speech that runs to the end, or stops before the lift is done, leaves the shape as it was.
  assert.deepEqual(musicShape({...o, speechEnd: 59.9}), musicShape(o));
  assert.deepEqual(musicShape({...o, speechEnd: 56.5}), musicShape(o));
});

test('the music is out for the line the story turns on, and back after it', () => {
  const o = {durationSec: 60, sections: [0, 15, 30, 45], lastFrom: 56};
  const shape = musicShape({...o, turn: {from: 27.5, to: 31}});
  assert.ok(levelAt(shape, 25.5) > -3, 'still playing two seconds before');
  assert.equal(levelAt(shape, 27.5), -40);
  assert.equal(levelAt(shape, 30.9), -40);
  assert.equal(levelAt(shape, 31.5), levelAt(musicShape(o), 31.5));
  assert.equal(levelAt(shape, 50), levelAt(musicShape(o), 50));
  // A long line is not left bare for more than three and a half seconds.
  assert.ok(levelAt(musicShape({...o, turn: {from: 27.5, to: 36}}), 32) > -3);
  // A turn under the hook or under the ending is left alone.
  assert.deepEqual(musicShape({...o, turn: {from: 4, to: 7}}), musicShape(o));
  assert.deepEqual(musicShape({...o, turn: {from: 55, to: 58}}), musicShape(o));
});

test('the lift is there when the last line opens a section of its own', () => {
  const shape = musicShape({durationSec: 66, sections: [0, 30, 62], lastFrom: 62});
  assert.equal(levelAt(shape, 65), 5);
});

test('a story of one section plays at its usual level after the hook', () => {
  assert.equal(levelAt(musicShape({durationSec: 30, sections: [0]}), 8), 0);
});

test('a shape is written as a gain ffmpeg can follow', () => {
  const expr = gainExpr([{t: 0, db: -2}, {t: 10, db: -2}, {t: 12, db: 0}]);
  // ffmpeg's if, lt and pow, read here as JavaScript.
  const gain = (t: number) => new Function('t', 'pow', 'lt', '_if', `return ${expr.replace(/\bif\(/g, '_if(')}`)(t, Math.pow, (a: number, b: number) => a < b, (c: boolean, a: number, b: number) => (c ? a : b)) as number;
  assert.ok(Math.abs(20 * Math.log10(gain(5)) + 2) < 1e-6);
  assert.ok(Math.abs(20 * Math.log10(gain(11)) + 1) < 1e-6);
  assert.ok(Math.abs(20 * Math.log10(gain(20))) < 1e-6);
});
