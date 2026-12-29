import assert from 'node:assert/strict';
import {test} from 'node:test';
import type {Word} from '../types';
import {planSplit} from './split';

/** A take as whisper gives it: one word after another, 300 ms each. */
const take = (text: string): Word[] => text.split(' ').map((t, i) => ({text: t, startMs: i * 300, endMs: (i + 1) * 300}));
const HOOKS = ['In 1992, Hoover gave away flights worth more than its vacuums.', 'How do you lose fifty million pounds selling vacuum cleaners?', 'A man in Cumbria is holding a Hoover van hostage.'];
const BODY = 'The deal was simple. Spend a hundred pounds and get two free flights to America.';

test('each opening is found where it was said, and the rest starts after the last one', () => {
  const words = take(`${HOOKS[0]} ${HOOKS[1]} ${HOOKS[2]} ${BODY}`);
  const plan = planSplit(words, HOOKS);
  assert.deepEqual(plan.found.map((f) => [f.index, f.startMs, f.endMs]), [[0, 0, 3300], [1, 3300, 6300], [2, 6300, 9300]]);
  assert.equal(plan.bodyStartMs, 9300);
});

test('a misheard or dropped word does not lose the opening', () => {
  const words = take(`In 1992 Hoover gave away flights worth more than it's vacuums. How do you lose 50 million pounds selling vacuum cleaners? A man in Cumbria is holding Hoover van hostage. ${BODY}`);
  assert.deepEqual(planSplit(words, HOOKS).found.map((f) => f.index), [0, 1, 2]);
  assert.deepEqual(planSplit(take(`${HOOKS[0]} How do you lose fifty million pounds selling vacuums? ${HOOKS[2]} ${BODY}`), HOOKS).found.map((f) => f.index), [0, 1, 2]);
});

test('an opening said twice counts the last time', () => {
  const words = take(`${HOOKS[0]} How do you lose fifty million. ${HOOKS[1]} ${HOOKS[2]} ${BODY}`);
  const second = planSplit(words, HOOKS).found[1];
  assert.equal(words.findIndex((w) => w.startMs === second.startMs), 17);
});

test('an opening that was never said is left out', () => {
  const plan = planSplit(take(`${HOOKS[0]} ${HOOKS[2]} ${BODY}`), HOOKS);
  assert.deepEqual(plan.found.map((f) => f.index), [0, 2]);
  assert.deepEqual(planSplit(take(BODY), HOOKS), {found: [], bodyStartMs: 0});
});

test('an opening the creator made up is a version too, wherever it was said', () => {
  const OWN = 'Nobody expected a vacuum company to end up running an airline.';
  const between = planSplit(take(`${HOOKS[0]} ${OWN} ${HOOKS[2]} ${BODY}`), HOOKS, BODY);
  assert.deepEqual(between.found.map((f) => [f.index, !!f.own]), [[0, false], [2, false], [3, true]]);
  assert.deepEqual([between.found[2].startMs, between.found[2].endMs], [3300, 6600]);
  const after = planSplit(take(`${HOOKS[0]} ${OWN} ${BODY}`), HOOKS, BODY);
  assert.deepEqual(after.found.map((f) => [f.index, !!f.own]), [[0, false], [3, true]]);
  assert.equal(after.bodyStartMs, 6600);
});

test('the rest of the script is not mistaken for an opening', () => {
  // The body was reworded, so nothing says where it starts: one opening, then the rest.
  const plan = planSplit(take(`${HOOKS[0]} So here is the deal they offered people back then. Spend a hundred and fly free.`), HOOKS, BODY);
  assert.deepEqual(plan.found.map((f) => f.index), [0]);
  assert.equal(plan.bodyStartMs, 3300);
  // A try at a written opening that was cut short is a retake, not a new opening.
  const retake = planSplit(take(`${HOOKS[0]} How do you lose fifty million. ${HOOKS[1]} ${HOOKS[2]} ${BODY}`), HOOKS, BODY);
  assert.deepEqual(retake.found.map((f) => f.index), [0, 1, 2]);
});

test('an opening the creator carried on with, mid-sentence, is one opening, not two', () => {
  const said = "This computer company said that its sales nearly doubled in the same year, but they actually just bought a bunch of bricks and made zero profit. And here's how. MiniScribe made hard drives, and its boss's whole thing was rescuing struggling companies.";
  const words = said.split(' ').map((text, i) => ({text, startMs: i * 300, endMs: i * 300 + 280}));
  const plan = planSplit(
    words,
    ['This computer company said its sales nearly doubled the same year it bought 26,000 bricks.', 'Some managers at this computer company spent a day in a warehouse, loading 26,000 bricks.'],
    "MiniScribe made hard drives, and its boss's whole thing was rescuing struggling companies.",
  );
  assert.equal(plan.found.length, 1);
  assert.equal(plan.found[0].startMs, 0);
  // Nothing between the opening and the rest is lost.
  assert.equal(plan.found[0].endMs, plan.bodyStartMs);
  assert.ok(plan.bodyStartMs <= words[said.split(' ').indexOf('MiniScribe')].startMs);
});
