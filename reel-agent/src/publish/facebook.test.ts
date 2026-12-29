import assert from 'node:assert/strict';
import {mkdtempSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {beforeEach, test} from 'node:test';
import * as facebook from './facebook.ts';

/** A stand-in for Facebook: each test says how it answers, and what it was asked is kept. */
type Ask = {method: string; host: string; path: string; params: Record<string, string>; headers: Record<string, string>};
let asked: Ask[] = [];
let n = 0;
function answer(how: (a: Ask) => unknown) {
  asked = [];
  // A new token each time, so no test sees the Page another one looked up.
  process.env.FACEBOOK_ACCESS_TOKEN = `token${++n}`;
  delete process.env.FACEBOOK_PAGE;
  globalThis.fetch = (async (url: string, init: RequestInit = {}) => {
    const u = new URL(url), body = init.body instanceof URLSearchParams ? Object.fromEntries(init.body) : {};
    const a = {method: init.method ?? 'GET', host: u.host, path: u.pathname.replace('/v27.0', ''), params: {...Object.fromEntries(u.searchParams), ...body}, headers: init.headers as Record<string, string>};
    asked.push(a);
    const r = how(a) as {error?: unknown};
    return new Response(JSON.stringify(r), {status: r?.error ? 400 : 200});
  }) as typeof fetch;
}
const page = {data: [{id: '10', name: 'Rex', access_token: 'page-token', tasks: ['CREATE_CONTENT']}]};
const status = (publishing_phase: object) => ({status: {video_status: 'ready', publishing_phase}});
const file = path.join(mkdtempSync(path.join(tmpdir(), 'fb-')), 'final.mp4');
writeFileSync(file, 'video');

beforeEach(() => { delete process.env.FACEBOOK_ACCESS_TOKEN; });

test('without a token it is not connected, and nothing is asked', async () => {
  answer(() => ({}));
  delete process.env.FACEBOOK_ACCESS_TOKEN;
  assert.deepEqual(await facebook.status(), {connected: false, page: null, error: null});
  assert.equal(asked.length, 0);
});

test("a manager's token finds the Page, and a Page's own token is the Page", async () => {
  answer(() => page);
  assert.equal((await facebook.status()).page, 'Rex');
  answer((a) => (a.path === '/me/accounts' ? {error: {message: 'nonexisting field (accounts)', code: 100}} : {id: '11', name: 'Own', category: 'Brand'}));
  assert.equal((await facebook.status()).page, 'Own');
});

test('with several Pages it asks which one, rather than guess', async () => {
  const two = {data: [...page.data, {id: '12', name: 'Other', access_token: 't', tasks: ['CREATE_CONTENT']}]};
  answer(() => two);
  assert.match((await facebook.status()).error!, /covers 2 Pages: Rex, Other/);
  process.env.FACEBOOK_PAGE = 'other';
  assert.equal((await facebook.status()).page, 'Other');
});

test('an expired token is reported in the words of Facebook', async () => {
  answer(() => ({error: {message: 'Session has expired', code: 190}}));
  assert.equal((await facebook.status()).error, 'Session has expired');
});

test('posting now: start, upload with the Page token, finish as published', async () => {
  answer((a) => (a.path === '/me/accounts' ? page : a.params.upload_phase === 'start' ? {video_id: '77', upload_url: 'https://rupload.facebook.com/video-upload/v27.0/77'} : a.path === '/77' ? status({status: 'complete', publish_status: 'published'}) : {success: true}));
  const stages: string[] = [];
  const r = await facebook.publishReel({file, caption: 'Hello #reels', onStage: (s) => stages.push(s), pollMs: 0});
  assert.equal(r.url, 'https://www.facebook.com/reel/77');
  assert.equal(r.publishAt, undefined);
  assert.deepEqual(stages, ['uploading', 'publishing', 'processing']);
  const upload = asked.find((a) => a.host === 'rupload.facebook.com')!;
  assert.equal(upload.headers.authorization, 'OAuth page-token');
  assert.equal(upload.headers.file_size, '5');
  const finish = asked.find((a) => a.params.upload_phase === 'finish')!;
  assert.equal(finish.path, '/10/video_reels');
  assert.equal(finish.params.video_state, 'PUBLISHED');
  assert.equal(finish.params.description, 'Hello #reels');
});

test('scheduling hands over the time in seconds, and a refusal by Facebook is a failure', async () => {
  const at = 1_900_000_000_000;
  let phase: object = {status: 'not_started', publish_status: 'scheduled', publish_time: at / 1000};
  const how = (a: Ask) => (a.path === '/me/accounts' ? page : a.params.upload_phase === 'start' ? {video_id: '77', upload_url: 'https://rupload.facebook.com/x/77'} : a.path === '/77' ? status(phase) : {success: true});
  answer(how);
  assert.equal((await facebook.publishReel({file, caption: '', publishAt: at, pollMs: 0})).publishAt, at);
  const finish = asked.find((a) => a.params.upload_phase === 'finish')!;
  assert.equal(finish.params.video_state, 'SCHEDULED');
  assert.equal(finish.params.scheduled_publish_time, String(at / 1000));
  phase = {status: 'error', error: {message: 'Too short'}};
  await assert.rejects(facebook.publishReel({file, caption: '', publishAt: at, pollMs: 0}), /could not schedule the video: Too short/);
});

test('a Reel that has gone out is never deleted by a cancel', async () => {
  answer((a) => (a.path === '/me/accounts' ? page : status({status: 'complete', publish_status: 'published'})));
  await assert.rejects(facebook.cancel('77'), /already public/);
  assert.ok(!asked.some((a) => a.method === 'DELETE'));
});

test('a waiting Reel is cancelled, and one already gone counts as cancelled', async () => {
  answer((a) => (a.path === '/me/accounts' ? page : a.method === 'DELETE' ? {success: true} : status({publish_status: 'scheduled', publish_time: 1_900_000_000})));
  assert.equal(await facebook.cancel('77'), true);
  assert.ok(asked.some((a) => a.method === 'DELETE' && a.path === '/77'));
  answer((a) => (a.path === '/me/accounts' ? page : {error: {message: 'Object does not exist', code: 100, error_subcode: 33}}));
  assert.equal(await facebook.cancel('77'), false);
});

test('a new time that Facebook accepts but does not keep is reported', async () => {
  let time = 1_900_000_000, keeps = true;
  answer((a) => {
    if (a.path === '/me/accounts') return page;
    if (a.method === 'POST') { if (keeps) time = Number(a.params.scheduled_publish_time); return {success: true}; }
    return status({publish_status: 'scheduled', publish_time: time});
  });
  assert.equal(await facebook.move('77', 1_900_001_000_000), 1_900_001_000_000);
  keeps = false;
  await assert.rejects(facebook.move('77', 1_900_009_000_000), /did not keep the new time/);
});

test('length and time limits', () => {
  assert.equal(facebook.lengthProblem(45), null);
  assert.equal(facebook.lengthProblem(null), null);
  assert.match(facebook.lengthProblem(95)!, /95 seconds/);
  assert.match(facebook.lengthProblem(2)!, /at least 3/);
  const now = Date.now(), min = 60_000;
  assert.equal(facebook.timeProblem(now + 16 * min, now), null);
  assert.match(facebook.timeProblem(now + 5 * min, now)!, /15 minutes/);
  assert.match(facebook.timeProblem(now + 30 * 24 * 60 * min, now)!, /28 days/);
});
