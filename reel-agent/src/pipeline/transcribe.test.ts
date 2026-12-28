import assert from 'node:assert/strict';
import {test} from 'node:test';
import {findLoop} from './transcribe';

const say = (s: string) => s.split(' ').map((text, i) => ({text, startMs: i * 100, endMs: i * 100 + 90}));

test('finds a phrase whisper repeats over and over', () => {
  const loop = findLoop(say(`They said no. ${"So, like, y'all didn't want to get low-balled. ".repeat(6)}So that was it.`));
  assert.equal(loop?.times, 6);
  assert.match(loop!.phrase, /low-balled/);
});

test('leaves ordinary retakes alone', () => {
  assert.equal(findLoop(say('Here is the thing. Here is the thing. Here is the thing. Yahoo said no to Microsoft.')), null);
  assert.equal(findLoop(say('no no no no no way that happened')), null);
});
