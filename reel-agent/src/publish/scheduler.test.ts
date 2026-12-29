import assert from 'node:assert/strict';
import {test} from 'node:test';
import {timeProblem} from './scheduler.ts';

test('a post can be scheduled from 15 minutes to 90 days ahead', () => {
  const now = Date.now(), min = 60_000;
  assert.equal(timeProblem(now + 16 * min, now), null);
  assert.match(timeProblem(now + 5 * min, now)!, /15 minutes/);
  assert.match(timeProblem(now - min, now)!, /15 minutes/);
  assert.match(timeProblem(now + 91 * 24 * 60 * min, now)!, /90 days/);
  assert.match(timeProblem(NaN, now)!, /Choose/);
  assert.match(timeProblem('soon', now)!, /Choose/);
});
