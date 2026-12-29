import assert from 'node:assert/strict';
import {test} from 'node:test';
import {authorizeUrl, descriptionProblem, errorMessage, LIMITS, timeProblem, titleProblem, watchUrl} from './youtube.ts';

test('an ordinary title and description are fine', () => {
  assert.equal(titleProblem('The gold mine with no gold'), null);
  assert.equal(descriptionProblem('How Bre-X fooled everyone. #business #history'), null);
  assert.equal(descriptionProblem(''), null);
});

test('a missing, long or angle-bracketed title is refused', () => {
  assert.match(titleProblem('  ')!, /Give the video a title/);
  assert.match(titleProblem('a'.repeat(LIMITS.titleChars + 1))!, /101 characters/);
  assert.match(titleProblem('1 < 2')!, /< or >/);
});

test('a description is measured in bytes, as YouTube does', () => {
  assert.equal(descriptionProblem('a'.repeat(5000)), null);
  assert.match(descriptionProblem('é'.repeat(2501))!, /5002 bytes/);
  assert.match(descriptionProblem('<b>bold</b>')!, /< or >/);
});

test('the sign-in link asks for a lasting sign-in, to upload, and comes back to this machine', () => {
  process.env.YOUTUBE_CLIENT_ID = 'abc.apps.googleusercontent.com';
  delete process.env.PORT;
  const u = new URL(authorizeUrl('xyz'));
  assert.equal(u.origin + u.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
  assert.equal(u.searchParams.get('client_id'), 'abc.apps.googleusercontent.com');
  assert.equal(u.searchParams.get('redirect_uri'), 'http://localhost:4321/auth/youtube/callback');
  assert.equal(u.searchParams.get('access_type'), 'offline');
  assert.equal(u.searchParams.get('prompt'), 'consent');
  assert.match(u.searchParams.get('scope')!, /youtube\.upload/);
  assert.ok(u.searchParams.get('scope')!.split(' ').includes('https://www.googleapis.com/auth/youtube'));
  assert.equal(u.searchParams.get('state'), 'xyz');
});

test("Google's two kinds of error both come out as its own words", () => {
  assert.equal(errorMessage({error: {code: 403, message: 'The request cannot be completed because you have exceeded your <a href="/youtube/v3/getting-started#quota">quota</a>.', errors: [{reason: 'quotaExceeded'}]}}, 403), 'The request cannot be completed because you have exceeded your quota. (quotaExceeded)');
  assert.equal(errorMessage({error: 'invalid_grant', error_description: 'Token has been expired or revoked.'}, 400), 'Token has been expired or revoked. (invalid_grant)');
  assert.equal(errorMessage({}, 502), 'YouTube answered with status 502.');
});

test('a posted video is linked as a Short', () => {
  assert.equal(watchUrl('dQw4'), 'https://www.youtube.com/shorts/dQw4');
});

test('a publish time is from 15 minutes to a year ahead, never past', () => {
  const now = Date.now(), min = 60_000;
  assert.equal(timeProblem(now + 16 * min, now), null);
  assert.match(timeProblem(now - min, now)!, /15 minutes/);
  assert.match(timeProblem(now + 366 * 24 * 60 * min, now)!, /year/);
  assert.match(timeProblem(NaN, now)!, /Choose/);
});
