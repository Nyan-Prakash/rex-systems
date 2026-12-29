import {openAsBlob, statSync} from 'node:fs';
import type {Post} from '../../scheduler/src/post.ts';

/**
 * The app's side of the cloud scheduler (scheduler/, set up with `npm run scheduler:setup`): it hands
 * over a finished video with the time it should go out, and later reads back what became of it.
 */
export type CloudPost = Post;

const config = () => ({url: (process.env.SCHEDULER_URL ?? '').trim().replace(/\/+$/, ''), secret: (process.env.SCHEDULER_SECRET ?? '').trim()});
export const configured = () => !!(config().url && config().secret);

/** One request may carry 100 MB on Cloudflare's free plan, so the video goes in pieces. */
const PIECE = 24 * 1024 * 1024;
/** Instagram needs a few minutes to process the video, so the soonest it can go out. */
export const SOONEST_MS = 15 * 60_000;
const FURTHEST_MS = 90 * 24 * 3_600_000;

/** Why a time cannot be scheduled, or null if it can. */
export function timeProblem(at: unknown, now = Date.now()): string | null {
  if (typeof at !== 'number' || !Number.isFinite(at)) return 'Choose a date and a time.';
  if (at < now + SOONEST_MS) return 'Choose a time at least 15 minutes from now. Instagram needs a few minutes to process the video.';
  if (at > now + FURTHEST_MS) return 'Choose a time within the next 90 days.';
  return null;
}

export class SchedulerError extends Error {
  /** What the scheduler answered with, or 0 if it could not be reached. */
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function call<T>(method: string, pathname: string, body?: unknown, timeoutMs = 60_000): Promise<T> {
  const {url, secret} = config();
  let res: Response;
  try {
    const raw = body instanceof Blob;
    res = await fetch(url + pathname, {
      method,
      headers: {authorization: `Bearer ${secret}`, ...(body && !raw ? {'content-type': 'application/json'} : {})},
      body: raw ? body : body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new SchedulerError('Could not reach the cloud scheduler. Check the internet connection.', 0);
  }
  const data = (await res.json().catch(() => ({}))) as T & {error?: string};
  if (!res.ok) {
    const error = res.status === 404 && data.error === 'Not found' ? 'The cloud scheduler did not accept this app. Run npm run scheduler:setup again.' : data.error;
    throw new SchedulerError(error ?? `The cloud scheduler answered with status ${res.status}.`, res.status);
  }
  return data;
}

/** Why the cloud cannot post to this account at that time, or null if it can. */
export async function problem(userId: string, at: number): Promise<string | null> {
  const r = await call<{ok: boolean; error?: string; expiresAt?: number | null}>('GET', `/check?${new URLSearchParams({userId})}`);
  if (!r.ok) return `${r.error} Run npm run scheduler:setup to send it the current one.`;
  if (r.expiresAt && r.expiresAt < at) return `The Instagram token in the cloud stops working on ${new Date(r.expiresAt).toLocaleDateString()}, before this post. Generate a new one, put it in .env and run npm run scheduler:setup.`;
  return null;
}

export type Order = Pick<Post, 'id' | 'run' | 'userId' | 'username' | 'caption' | 'comment' | 'shareToFeed' | 'coverMs' | 'at'>;

/** Hand a video over. Once this resolves, it goes out whether or not this machine is on. */
export async function send(file: string, order: Order): Promise<CloudPost> {
  const size = statSync(file).size, blob = await openAsBlob(file);
  const {uploadId} = await call<{uploadId: string}>('POST', `/posts/${order.id}/upload`, {size});
  const parts: {partNumber: number; etag: string}[] = [];
  for (let n = 1, at = 0; at < size; n++, at += PIECE) {
    const piece = () => call<{partNumber: number; etag: string}>('PUT', `/posts/${order.id}/parts/${n}?${new URLSearchParams({uploadId})}`, blob.slice(at, at + PIECE), 5 * 60_000);
    // Sending the same piece twice is harmless, so a dropped connection gets a second go.
    parts.push(await piece().catch(piece));
  }
  return call<CloudPost>('POST', `/posts/${order.id}`, {...order, uploadId, parts});
}

export const list = () => call<{posts: CloudPost[]}>('GET', '/posts').then((r) => r.posts);
export const move = (id: string, at: number) => call<CloudPost>('PATCH', `/posts/${id}`, {at});
/** Cancel a waiting post, or clear away a finished one. One that is already gone counts as done. */
export const remove = (id: string) =>
  call<unknown>('DELETE', `/posts/${id}`).then(
    () => true,
    (err: SchedulerError) => {
      if (err.status === 404 && err.message === 'No such post') return false;
      throw err;
    },
  );
