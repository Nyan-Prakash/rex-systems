import assert from 'node:assert/strict';
import {test} from 'node:test';
import {defaults} from '../config';
import {fallbackDraft, finalize} from './direct';

const words = 'This is the hook line today. Here are three things, speed, quality and cost. Most people skip this step. Follow for more tips.'
  .split(' ')
  .map((text, i) => ({text, startMs: i * 400, endMs: i * 400 + 350}));
const durationMs = words.length * 400;

test('fallback timeline covers the whole clip with valid scenes', () => {
  const scenes = finalize(fallbackDraft(words, defaults), words, defaults, durationMs);
  assert.ok(scenes.length >= 3);
  assert.equal(scenes[0].startMs, 0);
  assert.equal(scenes[0].layout, 'full');
  assert.equal(scenes.at(-1)!.endMs, durationMs);
  scenes.forEach((s, i) => {
    if (i) assert.equal(s.startMs, scenes[i - 1].endMs);
    assert.ok(s.endMs - s.startMs >= 1200);
    if (s.layout === 'full') assert.equal(s.insert.type, 'none');
  });
});

test('finalize repairs gaps, overlaps and illegal layout/insert pairs', () => {
  const scenes = finalize(
    {scenes: [
      {fromWord: 0, toWord: 5, layout: 'full', insert: {type: 'headline', title: 'x'}, emphasis: [2, 99]},
      {fromWord: 9, toWord: 14, layout: 'corner', insert: {type: 'none'}, emphasis: []},
      {fromWord: 12, toWord: 18, layout: 'split', insert: {type: 'keywords', items: ['a']}, emphasis: []},
    ], corrections: []},
    words, defaults, durationMs,
  );
  assert.equal(scenes[0].insert.type, 'none');
  assert.deepEqual(scenes[0].emphasisMs, [800]);
  assert.equal(scenes[1].layout, 'full');
  assert.equal(scenes[1].startMs, words[6].startMs);
  assert.equal(scenes.at(-1)!.endMs, durationMs);
});
