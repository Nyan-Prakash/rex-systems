import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cutoutClips} from './cutouts';

const scene = (startMs: number, endMs: number, layout: Parameters<typeof cutoutClips>[0][number]['layout']) => ({startMs, endMs, layout});

test('only scenes that show the cutout are cut out', () => {
  const clips = cutoutClips([scene(0, 2000, 'full'), scene(2000, 4000, 'cutout_over'), scene(4000, 6000, 'split'), scene(6000, 8000, 'corner'), scene(8000, 10000, 'full_animation')], 30, 300);
  assert.deepEqual(clips, [
    {src: 'cutouts/58-64.webm', from: 58, frames: 64},
    {src: 'cutouts/178-64.webm', from: 178, frames: 64},
  ]);
});

test('scenes that follow each other are one stretch, kept inside the take', () => {
  const clips = cutoutClips([scene(0, 1000, 'corner'), scene(1000, 2000, 'cutout_over'), scene(2000, 3000, 'full')], 30, 90);
  assert.deepEqual(clips, [{src: 'cutouts/0-62.webm', from: 0, frames: 62}]);
  assert.deepEqual(cutoutClips([scene(2000, 3000, 'corner')], 30, 90), [{src: 'cutouts/58-32.webm', from: 58, frames: 32}]);
});

test('a timeline with no cutout scene needs nothing', () => {
  assert.deepEqual(cutoutClips([scene(0, 3000, 'full'), scene(3000, 6000, 'split')], 30, 180), []);
});
