import assert from 'node:assert/strict';
import {afterEach, beforeEach, test} from 'node:test';
import {LEAD, type Post} from './post.ts';
import {handle, limits, tick, type Env} from './worker.ts';

const MIN = 60_000, ID = 'a'.repeat(48), T0 = Date.parse('2026-12-30T12:00:00Z');

/** The size of the video being uploaded. */
let arriving = 0;
/** Enough of R2 to run the worker on: objects, versions, and writes that depend on them. */
function bucket() {
  const m = new Map<string, {data: any; etag: string}>();
  let v = 0;
  return {
    m,
    get: async (k: string) => (m.has(k) ? {...m.get(k)!, body: m.get(k)!.data, json: async () => JSON.parse(m.get(k)!.data)} : null),
    head: async (k: string) => (m.has(k) ? {size: m.get(k)!.data.length} : null),
    put: async (k: string, data: string, o?: {onlyIf?: {etagMatches: string}}) => {
      if (o?.onlyIf && m.get(k)?.etag !== o.onlyIf.etagMatches) return null;
      m.set(k, {data, etag: String(++v)});
      return {etag: String(v)};
    },
    delete: async (k: string | string[]) => void [k].flat().forEach((x) => m.delete(x)),
    list: async ({prefix}: {prefix: string}) => ({objects: [...m.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({key, size: m.get(key)!.data.length ?? m.get(key)!.data.size, uploaded: m.get(key)!.data.uploaded ?? new Date()})), truncated: false}),
    createMultipartUpload: async () => ({uploadId: 'up'}),
    resumeMultipartUpload: (k: string) => ({complete: async () => (m.set(k, {data: {size: arriving, uploaded: new Date()}, etag: 'v'}), {size: arriving})}),
  };
}

let b: ReturnType<typeof bucket>, env: Env, calls: string[], reply: Record<string, () => Response>;
const realFetch = globalThis.fetch;
const ok = (x: unknown) => () => Response.json(x);
const bad = (message: string) => () => Response.json({error: {message}}, {status: 400});
const post = () => JSON.parse(b.m.get(`posts/${ID}.json`)!.data) as Post;
const count = (c: string) => calls.filter((x) => x === c).length;

beforeEach(async () => {
  b = bucket();
  env = {BUCKET: b as unknown as Env['BUCKET'], SCHEDULER_SECRET: 's', INSTAGRAM_ACCESS_TOKEN: 'secret-token', GRAPH_URL: 'https://graph.test'};
  calls = [];
  reply = {'POST /u/media': ok({id: 'c1'}), 'GET /c1': ok({status_code: 'FINISHED'}), 'POST /u/media_publish': ok({id: 'm1'}), 'GET /m1': ok({permalink: 'https://ig/m1'}), 'POST /m1/comments': ok({id: 'k1'})};
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${new URL(url).pathname}`;
    calls.push(key);
    return reply[key]();
  }) as typeof fetch;
  const p: Post = {id: ID, run: 'r', userId: 'u', username: 'me', caption: 'Hello', comment: 'First', shareToFeed: true, at: T0, origin: 'https://w.test', status: 'scheduled', since: T0 - 60 * MIN, attempts: 0};
  await b.put(`posts/${ID}.json`, JSON.stringify(p));
  await b.put(`videos/${ID}.mp4`, '0123456789');
});
afterEach(() => void (globalThis.fetch = realFetch));

test('a post is handed over early, held until its time, then published once with its comment', async () => {
  await tick(env, T0 - LEAD - MIN);
  assert.deepEqual(calls, []);
  await tick(env, T0 - LEAD);
  assert.equal(post().status, 'processing');
  await tick(env, T0 - MIN);
  assert.equal(count('POST /u/media_publish'), 0);
  await tick(env, T0);
  assert.equal(post().status, 'published');
  assert.equal(post().permalink, 'https://ig/m1');
  assert.equal(post().commentId, 'k1');
  assert.ok(!b.m.has(`videos/${ID}.mp4`));
  await tick(env, T0 + MIN);
  assert.equal(count('POST /u/media_publish'), 1);
});

test('two runs at the same moment publish once', async () => {
  await tick(env, T0 - LEAD);
  await Promise.all([tick(env, T0), tick(env, T0), tick(env, T0)]);
  assert.equal(count('POST /u/media_publish'), 1);
  assert.equal(count('POST /m1/comments'), 1);
});

test('a publish whose answer is lost is looked up, not repeated', async () => {
  reply['POST /u/media_publish'] = () => { throw new Error('dropped'); };
  await tick(env, T0 - LEAD);
  await tick(env, T0);
  assert.equal(post().status, 'publishing');
  reply['GET /c1'] = ok({status_code: 'PUBLISHED'});
  reply['GET /u/media'] = ok({data: [{id: 'm1', caption: 'Hello', timestamp: new Date(T0).toISOString()}]});
  await tick(env, T0 + 3 * MIN);
  assert.equal(post().status, 'published');
  assert.equal(post().mediaId, 'm1');
  assert.equal(count('POST /u/media_publish'), 1);
});

test('a publish that really failed is tried again, three times at most', async () => {
  reply['POST /u/media_publish'] = bad('Try later');
  await tick(env, T0 - LEAD);
  for (let t = 0; t < 30; t += 3) await tick(env, T0 + t * MIN);
  assert.equal(post().status, 'failed');
  assert.equal(post().error, 'Try later');
  assert.equal(count('POST /u/media_publish'), 3);
});

test('a video Instagram cannot process is tried three times, then given up with its reason', async () => {
  reply['GET /c1'] = ok({status_code: 'ERROR', status: 'code 2207077'});
  for (let t = 0; t < 40; t++) await tick(env, T0 - LEAD + t * MIN);
  assert.equal(post().status, 'failed');
  assert.match(post().error!, /2207077/);
  assert.equal(count('POST /u/media'), 3);
});

test('a comment that fails leaves the reel published', async () => {
  reply['POST /m1/comments'] = bad('No permission');
  await tick(env, T0 - LEAD);
  await tick(env, T0);
  assert.equal(post().status, 'published');
  assert.equal(post().commentError, 'No permission');
});

const ask = (method: string, path: string, auth = 'Bearer s', body?: unknown, headers = {}) => handle(new Request(`https://w.test${path}`, {method, headers: {authorization: auth, ...headers}, body: body ? JSON.stringify(body) : undefined}), env);

test('nothing answers without the secret, or when no secret is set', async () => {
  assert.equal((await ask('GET', '/posts', 'Bearer x')).status, 404);
  env.SCHEDULER_SECRET = undefined;
  assert.equal((await ask('GET', '/posts', 'Bearer undefined')).status, 404);
  assert.equal((await ask('DELETE', `/posts/${ID}`, '')).status, 404);
});

test('the video can be fetched only while its post is being made', async () => {
  assert.equal((await ask('GET', `/video/${ID}/reel.mp4`, '')).status, 404);
  await tick(env, T0 - LEAD);
  const r = await ask('HEAD', `/video/${ID}/reel.mp4`, '', undefined, {range: 'bytes=2-5'});
  assert.equal(r.status, 206);
  assert.equal(r.headers.get('content-range'), 'bytes 2-5/10');
});

test('a post can be moved and cancelled until it is being published', async () => {
  await tick(env, T0 - LEAD);
  assert.equal((await ask('PATCH', `/posts/${ID}`, 'Bearer s', {at: T0 + 60 * MIN})).status, 200);
  assert.equal(post().containerId, undefined);
  await tick(env, T0);
  assert.equal(count('POST /u/media_publish'), 0);
  assert.equal((await ask('DELETE', `/posts/${ID}`)).status, 200);
  assert.equal(b.m.size, 0);
});

test('a post that is being published can be neither moved nor cancelled', async () => {
  reply['POST /u/media_publish'] = bad('x');
  await tick(env, T0 - LEAD);
  await tick(env, T0);
  assert.equal((await ask('DELETE', `/posts/${ID}`)).status, 409);
  assert.equal((await ask('PATCH', `/posts/${ID}`, 'Bearer s', {at: T0 + 60 * MIN})).status, 409);
});

test('the token is never in what the app is told', async () => {
  reply['POST /u/media'] = () => { throw new Error('failed https://graph.test/?access_token=secret-token'); };
  for (let t = 0; t < 20; t += 2) await tick(env, T0 - LEAD + t * MIN);
  assert.equal(post().status, 'failed');
  assert.ok(!JSON.stringify(post()).includes('secret-token'));
});

const NEW = 'b'.repeat(48), MB = 1024 ** 2;
const order = {run: 'new', userId: 'u', at: T0, uploadId: 'up', parts: []};
const hold = (key: string, size: number, uploaded = new Date()) => b.m.set(key, {data: {size, uploaded}, etag: 'x'});

test('a video that would pass the storage limit is refused before it is sent', async () => {
  assert.ok(limits().bytes < 10e9);
  hold(`videos/${ID}.mp4`, limits().bytes - 50 * MB);
  assert.equal((await ask('POST', `/posts/${NEW}/upload`, 'Bearer s', {size: 40 * MB})).status, 200);
  assert.equal((await ask('POST', `/posts/${NEW}/upload`, 'Bearer s', {size: 60 * MB})).status, 409);
  assert.equal((await ask('POST', `/posts/${NEW}/upload`, 'Bearer s', {size: 301 * MB})).status, 400);
});

test('a video bigger than it was said to be is deleted, not kept', async () => {
  hold(`videos/${ID}.mp4`, limits().bytes - 50 * MB);
  arriving = 60 * MB;
  assert.equal((await ask('POST', `/posts/${NEW}`, 'Bearer s', order)).status, 409);
  assert.ok(!b.m.has(`videos/${NEW}.mp4`) && !b.m.has(`posts/${NEW}.json`));
  arriving = 40 * MB;
  assert.equal((await ask('POST', `/posts/${NEW}`, 'Bearer s', order)).status, 200);
});

test('a video left behind without a post is cleared out after a day, and a waiting one is not', async () => {
  const old = new Date(Date.now() - 48 * 60 * MIN);
  hold(`videos/${NEW}.mp4`, limits().bytes, old);
  hold(`videos/${ID}.mp4`, 10 * MB, old);
  assert.equal((await ask('POST', `/posts/${'c'.repeat(48)}/upload`, 'Bearer s', {size: MB})).status, 200);
  assert.ok(!b.m.has(`videos/${NEW}.mp4`) && b.m.has(`videos/${ID}.mp4`));
});

test('there is a limit to how many posts can wait', async () => {
  for (let i = 1; i < limits().posts; i++) await b.put(`posts/${i.toString(16).padStart(48, '0')}.json`, JSON.stringify({...post(), run: `r${i}`}));
  assert.equal((await ask('POST', `/posts/${NEW}/upload`, 'Bearer s', {size: MB})).status, 409);
});
