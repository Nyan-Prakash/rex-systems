import assert from 'node:assert/strict';
import {test} from 'node:test';
import {authorizeUrl, captionProblem, coverMs, LIMITS, parseInsights} from './instagram.ts';

test('the cover is taken just after an opening lands, and the first frame is kept when nothing moves', () => {
  assert.equal(coverMs({durationMs: 51200, style: 'blueprint', opening: {hitMs: 5020, endMs: 6500}}), 5620);
  assert.equal(coverMs({durationMs: 51200, style: 'blueprint', opening: {hitMs: 6100, endMs: 6500}}), 6200);
  assert.equal(coverMs({durationMs: 51200, style: 'blueprint'}), 1000);
  assert.equal(coverMs({durationMs: 51200, style: 'archive'}), undefined);
  assert.equal(coverMs(null), undefined);
});

test('an ordinary caption is fine', () => {
  assert.equal(captionProblem('Three hooks that work. #reels #editing @someone'), null);
  assert.equal(captionProblem(''), null);
});

test('a caption that is too long is refused', () => {
  assert.match(captionProblem('a'.repeat(LIMITS.captionChars + 1))!, /2201 characters/);
});

test('too many hashtags or mentions are refused', () => {
  assert.match(captionProblem(Array.from({length: 31}, (_, i) => `#tag${i}`).join(' '))!, /31 hashtags/);
  assert.match(captionProblem(Array.from({length: 21}, (_, i) => `@user${i}`).join(' '))!, /21 accounts/);
});

test('an email address is not a mention', () => {
  assert.equal(captionProblem(Array.from({length: 21}, (_, i) => `me${i}@example.com`).join(' ')), null);
});

test('the sign-in link names the app and its login configuration, and carries the state', () => {
  process.env.META_APP_ID = '123';
  process.env.META_LOGIN_CONFIG_ID = '456';
  const u = new URL(authorizeUrl('abc'));
  assert.equal(u.origin + u.pathname, 'https://www.facebook.com/dialog/oauth');
  assert.equal(u.searchParams.get('client_id'), '123');
  assert.equal(u.searchParams.get('config_id'), '456');
  assert.equal(u.searchParams.get('state'), 'abc');
});

test('insights become plain numbers, and a metric Instagram left out is null, not zero', () => {
  const got = parseInsights([
    {name: 'views', period: 'lifetime', values: [{value: 1200}]},
    {name: 'shares', total_value: {value: 0}},
    {name: 'something_new', values: [{value: 5}]},
  ]);
  assert.equal(got.views, 1200);
  assert.equal(got.shares, 0);
  assert.equal(got.reels_skip_rate, null);
  assert.equal('something_new' in got, false);
  assert.equal(parseInsights(undefined).views, null);
});
