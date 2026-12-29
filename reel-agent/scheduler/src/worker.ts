/**
 * The part of Rex Systems that runs on Cloudflare: it holds videos waiting for their time and
 * posts them to Instagram, whether or not the creator's computer is on.
 *
 * Every minute it looks at each waiting post and moves it along one step. A post is one JSON object
 * in the bucket (posts/<id>.json) beside its video (videos/<id>.mp4). Each change is written only if
 * nobody else has changed the post since it was read, so two runs can never both publish it.
 */
import {LEAD, type Post} from './post.ts';

export type Env = {
  BUCKET: R2Bucket;
  /** What the app sends to prove it is the app. */
  SCHEDULER_SECRET?: string;
  INSTAGRAM_ACCESS_TOKEN?: string;
  /** Only for tests: where Instagram's API is. */
  GRAPH_URL?: string;
};

const MIN = 60_000;
const MAX_ATTEMPTS = 3;
/**
 * What keeps this inside Cloudflare's free allowance (10 GB stored, 1 million writes and lists, 10 million reads a
 * month): half the storage, and few enough waiting posts that looking at each one every minute stays far below the rest.
 */
export function limits() {
  return {bytes: 5 * 1024 ** 3, posts: 50, videoBytes: 300 * 1024 ** 2};
}
const ID = /^[a-f0-9]{48}$/;
const recordKey = (id: string) => `posts/${id}.json`;
const videoKey = (id: string) => `videos/${id}.mp4`;
const MAYBE = 'It may have been posted all the same. Check Instagram before posting it again.';

type Held = {post: Post; etag: string};

async function read(env: Env, id: string): Promise<Held | null> {
  const o = await env.BUCKET.get(recordKey(id));
  return o ? {post: await o.json<Post>(), etag: o.etag} : null;
}
/** Write a change, unless the post has changed since it was read. Null means it has, and nothing was written. */
async function change(env: Env, held: Held, patch: Partial<Post>): Promise<Held | null> {
  const post: Post = {...held.post, ...patch};
  const o = await env.BUCKET.put(recordKey(post.id), JSON.stringify(post), {onlyIf: {etagMatches: held.etag}});
  return o ? {post, etag: o.etag} : null;
}
async function all(env: Env): Promise<Held[]> {
  const out: Held[] = [];
  let cursor: string | undefined;
  do {
    const page = await env.BUCKET.list({prefix: 'posts/', cursor});
    for (const o of page.objects) {
      const held = await read(env, o.key.slice('posts/'.length, -'.json'.length));
      if (held) out.push(held);
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return out;
}

/** Every stored video's size, after clearing out any that lost its post more than a day ago. */
async function stored(env: Env): Promise<number> {
  let bytes = 0, cursor: string | undefined;
  do {
    const page = await env.BUCKET.list({prefix: 'videos/', cursor});
    for (const o of page.objects) {
      const id = o.key.slice('videos/'.length, -'.mp4'.length);
      if (Date.now() - o.uploaded.getTime() > 24 * 60 * MIN && !(await env.BUCKET.head(recordKey(id)))) await env.BUCKET.delete(o.key);
      else bytes += o.size;
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return bytes;
}
const full = () => json(409, {error: 'The cloud is holding as many videos as it can while staying free. Wait for one to go out, or cancel one.'});

/* ---------- Instagram ---------- */

/** One request to Instagram. Errors carry Instagram's own message, never the request, which holds the token. */
async function graph(env: Env, method: 'GET' | 'POST', path: string, params: Record<string, string>): Promise<any> {
  const base = env.GRAPH_URL || 'https://graph.facebook.com/v27.0';
  const query = new URLSearchParams({...params, access_token: env.INSTAGRAM_ACCESS_TOKEN ?? ''});
  const signal = AbortSignal.timeout(45_000);
  let res: Response;
  try {
    res = method === 'GET' ? await fetch(`${base}/${path}?${query}`, {signal}) : await fetch(`${base}/${path}`, {method, body: query, signal});
  } catch {
    throw new Error('Could not reach Instagram.');
  }
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok || data.error) throw new Error(String(data.error?.error_user_msg || data.error?.message || `Instagram answered with status ${res.status}.`));
  return data;
}

/** A try that failed: go again shortly, or give up after a few. */
async function retry(env: Env, held: Held, error: string, now: number) {
  const attempts = held.post.attempts + 1;
  if (attempts >= MAX_ATTEMPTS) return finish(env, held, {status: 'failed', attempts, error});
  await change(env, held, {status: 'scheduled', since: now, attempts, nextTry: now + 2 * MIN, containerId: undefined, error});
}

/** The end of a post, either way. The video has done its job; the record stays until the app has read it. */
async function finish(env: Env, held: Held, patch: Partial<Post>) {
  if (await change(env, held, {finishedAt: Date.now(), ...patch})) await env.BUCKET.delete(videoKey(held.post.id));
}

/** The reel is up. Post the first comment, which can fail without the post having failed. */
async function published(env: Env, held: Held, mediaId: string | undefined, now: number) {
  const p = held.post;
  const permalink = mediaId ? await graph(env, 'GET', mediaId, {fields: 'permalink'}).then((m) => (m.permalink as string) ?? null, () => null) : null;
  const up = {mediaId, permalink, error: undefined};
  if (!p.comment) return finish(env, held, {...up, status: 'published'});
  if (!mediaId) return finish(env, held, {...up, status: 'published', commentError: 'The reel could not be found again to comment on it.'});
  const next = await change(env, held, {...up, status: 'commenting', since: now});
  if (!next) return;
  const said = await graph(env, 'POST', `${mediaId}/comments`, {message: p.comment}).then((c) => ({commentId: String(c.id)}), (e: Error) => ({commentError: e.message}));
  await finish(env, next, {...said, status: 'published'});
}

/** Move one post along one step. */
export async function step(env: Env, held: Held, now: number): Promise<void> {
  const p = held.post;
  const waited = now - p.since;

  if (p.status === 'scheduled') {
    if (now < p.at - LEAD || now < (p.nextTry ?? 0)) return;
    const mine = await change(env, held, {status: 'creating', since: now});
    if (!mine) return;
    try {
      const c = await graph(env, 'POST', `${p.userId}/media`, {
        media_type: 'REELS',
        caption: p.caption,
        share_to_feed: String(p.shareToFeed),
        video_url: `${p.origin}/video/${p.id}/reel.mp4`,
        ...(p.coverMs ? {thumb_offset: String(p.coverMs)} : {}),
      });
      await change(env, mine, {status: 'processing', since: now, containerId: String(c.id)});
    } catch (err) {
      await retry(env, mine, (err as Error).message, now);
    }
    return;
  }

  // A run that stopped half-way. Nothing is public at this point, so it is safe to begin again.
  if (p.status === 'creating') return waited > 3 * MIN ? retry(env, held, 'Handing the video to Instagram was cut short.', now) : undefined;

  if (p.status === 'processing') {
    const s = await graph(env, 'GET', p.containerId!, {fields: 'status_code,status'}).catch(() => null);
    if (s?.status_code === 'ERROR' || s?.status_code === 'EXPIRED') return retry(env, held, `Instagram could not process the video${s.status ? `: ${s.status}` : '.'}`, now);
    if (s?.status_code !== 'FINISHED') return waited > 30 * MIN ? retry(env, held, 'Instagram had not finished processing the video after 30 minutes.', now) : undefined;
    if (now < p.at) return;
    return publish(env, held, now);
  }

  // The answer to "publish" was lost or was an error. Instagram may have posted it anyway, so ask before trying again.
  if (p.status === 'publishing') {
    if (waited < 2 * MIN) return;
    const s = await graph(env, 'GET', p.containerId!, {fields: 'status_code'}).catch(() => null);
    if (s?.status_code === 'PUBLISHED') {
      const recent = await graph(env, 'GET', `${p.userId}/media`, {fields: 'id,caption,timestamp', limit: '10'}).catch(() => null);
      const mine = (recent?.data ?? []).find((m: any) => (m.caption ?? '').trim() === p.caption.trim() && Date.parse(m.timestamp) >= p.since - 5 * MIN);
      return published(env, held, mine && String(mine.id), now);
    }
    if (s?.status_code === 'FINISHED') {
      if (p.attempts + 1 >= MAX_ATTEMPTS) return finish(env, held, {status: 'failed', attempts: p.attempts + 1, error: p.error ?? 'Instagram would not publish the video.'});
      return publish(env, {...held, post: {...p, attempts: p.attempts + 1}}, now);
    }
    if (s?.status_code === 'ERROR' || s?.status_code === 'EXPIRED') return retry(env, held, p.error ?? 'Instagram could not publish the video.', now);
    if (waited > 60 * MIN) return finish(env, held, {status: 'failed', error: `${p.error ?? 'Instagram did not say whether the video was published.'}\n${MAYBE}`});
    return;
  }

  // Whether the comment went up is not known, and a second one would be worse than none.
  if (p.status === 'commenting' && waited > 3 * MIN) return finish(env, held, {status: 'published', commentError: 'Posting the comment was cut short. Check the reel before adding it by hand.'});
}

async function publish(env: Env, held: Held, now: number) {
  // Written down before Instagram is asked, so no other run asks as well.
  const mine = await change(env, held, {status: 'publishing', since: now});
  if (!mine) return;
  let mediaId: string;
  try {
    mediaId = String((await graph(env, 'POST', `${held.post.userId}/media_publish`, {creation_id: held.post.containerId!})).id);
  } catch (err) {
    await change(env, mine, {error: (err as Error).message});
    return;
  }
  await published(env, mine, mediaId, now);
}

export async function tick(env: Env, now = Date.now()) {
  for (const held of await all(env)) {
    try {
      await step(env, held, now);
    } catch (err) {
      console.error(`[${held.post.run}]`, (err as Error).message);
    }
  }
}

/* ---------- what the app asks for ---------- */

const json = (code: number, body: unknown) => Response.json(body, {status: code});

async function allowed(req: Request, env: Env) {
  if (!env.SCHEDULER_SECRET) return false;
  const digest = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const [a, b] = await Promise.all([digest(req.headers.get('authorization') ?? ''), digest(`Bearer ${env.SCHEDULER_SECRET}`)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

/** The video, for Instagram: only by its unguessable id, and only while its post is being made. */
async function video(req: Request, env: Env, id: string) {
  const held = await read(env, id);
  if (!held || !['creating', 'processing', 'publishing'].includes(held.post.status)) return json(404, {error: 'Not found'});
  const headers = new Headers({'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'cache-control': 'no-store'});
  const head = await env.BUCKET.head(videoKey(id));
  if (!head) return json(404, {error: 'Not found'});
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') ?? '');
  if (!m || (!m[1] && !m[2])) {
    headers.set('content-length', String(head.size));
    return new Response(req.method === 'HEAD' ? null : (await env.BUCKET.get(videoKey(id)))!.body, {headers});
  }
  const start = m[1] ? Number(m[1]) : Math.max(0, head.size - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(Number(m[2]), head.size - 1) : head.size - 1;
  if (start > end) return new Response(null, {status: 416, headers: {'content-range': `bytes */${head.size}`}});
  headers.set('content-range', `bytes ${start}-${end}/${head.size}`);
  headers.set('content-length', String(end - start + 1));
  return new Response(req.method === 'HEAD' ? null : (await env.BUCKET.get(videoKey(id), {range: {offset: start, length: end - start + 1}}))!.body, {status: 206, headers});
}

export async function handle(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  const [what, id, sub, part] = url.pathname.split('/').filter(Boolean);
  const method = req.method;

  if (what === 'video' && ID.test(id ?? '') && sub === 'reel.mp4' && (method === 'GET' || method === 'HEAD')) return video(req, env, id);
  if (!(await allowed(req, env))) return json(404, {error: 'Not found'});

  // Can this worker post to that account? Asked before anything is scheduled, not found out at the hour.
  if (what === 'check' && method === 'GET') {
    if (!env.INSTAGRAM_ACCESS_TOKEN) return json(200, {ok: false, error: 'The cloud scheduler has no Instagram token.'});
    try {
      const r = await graph(env, 'GET', 'me/assigned_instagram_accounts', {fields: 'id'});
      if (!(r.data ?? []).some((x: any) => String(x.id) === url.searchParams.get('userId'))) return json(200, {ok: false, error: 'The Instagram token in the cloud is for a different account.'});
    } catch (err) {
      return json(200, {ok: false, error: `Instagram did not accept the token in the cloud. ${(err as Error).message}`});
    }
    const expires = await graph(env, 'GET', 'debug_token', {input_token: env.INSTAGRAM_ACCESS_TOKEN}).then((r) => Number(r.data?.expires_at) || 0, () => 0);
    return json(200, {ok: true, expiresAt: expires ? expires * 1000 : null});
  }

  if (what !== 'posts') return json(404, {error: 'Not found'});
  if (!id) return method === 'GET' ? json(200, {posts: (await all(env)).map((h) => h.post)}) : json(405, {error: 'Not allowed'});
  if (!ID.test(id)) return json(400, {error: 'Bad id'});

  // The video comes in pieces: one request may carry at most 100 MB on the free plan.
  if (sub === 'upload' && method === 'POST') {
    const {size} = await req.json<any>(), max = limits();
    if (!(size > 0) || size > max.videoBytes) return json(400, {error: 'The video is over the 300 MB Instagram allows.'});
    if ((await all(env)).length >= max.posts || (await stored(env)) + size > max.bytes) return full();
    const up = await env.BUCKET.createMultipartUpload(videoKey(id), {httpMetadata: {contentType: 'video/mp4'}});
    return json(200, {uploadId: up.uploadId});
  }
  if (sub === 'parts' && method === 'PUT') {
    const n = Number(part), uploadId = url.searchParams.get('uploadId');
    if (!req.body || !uploadId || !Number.isInteger(n) || n < 1) return json(400, {error: 'Bad part'});
    const done = await env.BUCKET.resumeMultipartUpload(videoKey(id), uploadId).uploadPart(n, req.body);
    return json(200, {partNumber: done.partNumber, etag: done.etag});
  }

  if (sub) return json(404, {error: 'Not found'});

  if (method === 'POST') {
    const b = await req.json<any>();
    if (!Number.isFinite(b.at) || !b.run || !b.userId || !Array.isArray(b.parts)) return json(400, {error: 'Bad post'});
    if ((await all(env)).some((h) => h.post.run === b.run && !['published', 'failed', 'cancelled'].includes(h.post.status))) return json(409, {error: 'This video is already scheduled.'});
    const video = await env.BUCKET.resumeMultipartUpload(videoKey(id), String(b.uploadId)).complete(b.parts);
    // Measured again now it is here, rather than trusting the size it was said to be.
    if (video.size > limits().videoBytes || (await stored(env)) > limits().bytes) {
      await env.BUCKET.delete(videoKey(id));
      return full();
    }
    const post: Post = {
      id,
      run: String(b.run),
      userId: String(b.userId),
      username: String(b.username ?? ''),
      caption: String(b.caption ?? ''),
      comment: String(b.comment ?? ''),
      shareToFeed: b.shareToFeed !== false,
      ...(b.coverMs > 0 ? {coverMs: Math.round(b.coverMs)} : {}),
      at: b.at,
      origin: url.origin,
      status: 'scheduled',
      since: Date.now(),
      attempts: 0,
    };
    await env.BUCKET.put(recordKey(id), JSON.stringify(post));
    return json(200, post);
  }

  const held = await read(env, id);
  if (!held) return json(404, {error: 'No such post'});
  const p = held.post;
  const busy = () => json(409, {error: 'This video is being posted right now.'});

  // Move it to another time. Whatever Instagram has already been given is dropped and handed over again.
  if (method === 'PATCH') {
    const {at} = await req.json<any>();
    if (!Number.isFinite(at)) return json(400, {error: 'Bad time'});
    if (p.status !== 'scheduled' && p.status !== 'processing') return busy();
    const next = await change(env, held, {at, status: 'scheduled', since: Date.now(), attempts: 0, nextTry: undefined, containerId: undefined, error: undefined});
    return next ? json(200, next.post) : busy();
  }

  // Cancel a waiting post, or clear away a finished one the app has read.
  if (method === 'DELETE') {
    if (!['published', 'failed', 'cancelled'].includes(p.status)) {
      if (p.status !== 'scheduled' && p.status !== 'processing') return busy();
      // Marked first, so a run that is about to publish it finds it changed and stops.
      if (!(await change(env, held, {status: 'cancelled'}))) return busy();
    }
    await env.BUCKET.delete([videoKey(id), recordKey(id)]);
    return json(200, {deleted: id});
  }
  return json(405, {error: 'Not allowed'});
}

export default {
  async fetch(req, env) {
    try {
      return await handle(req, env);
    } catch (err) {
      console.error((err as Error).message);
      return json(500, {error: (err as Error).message});
    }
  },
  async scheduled(_event, env) {
    await tick(env);
  },
} satisfies ExportedHandler<Env>;
