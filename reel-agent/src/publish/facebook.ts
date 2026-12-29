import {appendFileSync, mkdirSync, statSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

/**
 * Posting a Reel to a Facebook Page through Meta's Graph API. The API posts to Pages only, never to a personal profile.
 *
 * The way in is FACEBOOK_ACCESS_TOKEN in .env: a Page's own token, or the token of a user or system user who manages
 * the Page, from which the Page's token is looked up. A scheduled Reel is handed over at once and Facebook itself
 * publishes it at its time, so neither this app nor the cloud scheduler is involved. The README has the steps.
 */
const API_VERSION = 'v27.0';
const GRAPH = `https://graph.facebook.com/${API_VERSION}`;

/** What Facebook takes as a Reel. */
export const LIMITS = {minSeconds: 3, maxSeconds: 90};

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
/** Where failed requests are written, one JSON object a line. Never a token. */
export const logFile = path.join(root, '.cache', 'facebook.log');

type Account = {accessToken: string; pageId: string; page: string};
export type Stage = 'uploading' | 'publishing' | 'processing';

export function config() {
  const env = (k: string) => process.env[k]?.trim() ?? '';
  return {
    token: env('FACEBOOK_ACCESS_TOKEN'),
    /** Which Page to post to, by name or ID, if the token covers more than one. */
    page: env('FACEBOOK_PAGE'),
  };
}

/** Why a video of this length cannot be a Facebook Reel, or null if it can. */
export function lengthProblem(seconds: number | null | undefined): string | null {
  if (seconds == null) return null;
  if (seconds < LIMITS.minSeconds) return `The video is ${seconds.toFixed(1)} seconds long. A Facebook Reel has to be at least ${LIMITS.minSeconds}.`;
  // A render can run a few frames past the length it was asked for.
  if (seconds > LIMITS.maxSeconds + 0.1) return `The video is ${Math.ceil(seconds)} seconds long. Facebook takes Reels of up to ${LIMITS.maxSeconds} seconds from an app.`;
  return null;
}

/** Why a Reel cannot be scheduled for then, or null if it can. Facebook's own limits are 10 minutes and 29 days, counted from when it has the video. */
export function timeProblem(at: unknown, now = Date.now()): string | null {
  if (typeof at !== 'number' || !Number.isFinite(at)) return 'Choose a date and a time.';
  if (at < now + 15 * 60_000) return 'Choose a time at least 15 minutes from now, so Facebook has the video by then.';
  if (at > now + 28 * 24 * 3_600_000) return 'Choose a time within the next 28 days. Facebook does not schedule further ahead.';
  return null;
}

export const reelUrl = (videoId: string) => `https://www.facebook.com/reel/${videoId}`;

function logFailure(to: string, details: Record<string, unknown>) {
  try {
    mkdirSync(path.dirname(logFile), {recursive: true});
    appendFileSync(logFile, JSON.stringify({at: new Date().toISOString(), to, ...details}) + '\n');
  } catch {
    /* a log that cannot be written must not fail the post */
  }
}

export class FacebookError extends Error {
  /** Facebook's own number for what went wrong, if it answered with one. */
  readonly code?: number;
  readonly subcode?: number;
  constructor(message: string, code?: number, subcode?: number) {
    super(message);
    this.code = code;
    this.subcode = subcode;
  }
}

/** One request to Facebook. Errors carry Facebook's own message, and never the URL or the token. */
async function call(url: string, token: string, init: RequestInit = {}): Promise<any> {
  const to = `${init.method ?? 'GET'} ${new URL(url).host}${new URL(url).pathname}`;
  let res: Response, text: string;
  try {
    res = await fetch(url, {...init, headers: {authorization: `OAuth ${token}`, ...init.headers}});
    text = await res.text();
  } catch (err) {
    const why = (err as {cause?: Error}).cause?.message ?? (err as Error).message;
    logFailure(to, {network: why});
    throw new FacebookError(`Could not reach Facebook (${why}).`);
  }
  let data: any = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    /* not JSON: reported by status below */
  }
  if (!res.ok || data.error || data.debug_info || data.success === false) {
    logFailure(to, {status: res.status, response: text.slice(0, 4000)});
    const e = data.error;
    throw new FacebookError(String(e?.error_user_msg || e?.message || data.debug_info?.message || `Facebook answered with status ${res.status}.`), e?.code, e?.error_subcode);
  }
  return data;
}
const get = (pathname: string, token: string, params: Record<string, string>) => call(`${GRAPH}/${pathname}?${new URLSearchParams(params)}`, token);
const post = (pathname: string, token: string, params: Record<string, string>) => call(`${GRAPH}/${pathname}`, token, {method: 'POST', body: new URLSearchParams(params)});

/** The Page a token posts to, and the Page's own token. */
async function lookup(token: string, want: string): Promise<Account> {
  const matches = (p: {id: string; name: string}) => !want || p.id === want || p.name.toLowerCase() === want.toLowerCase();
  // Only a user has Pages: a Page's own token is refused here.
  let refusal: FacebookError | null = null;
  const pages: {id: string; name: string; access_token?: string; tasks?: string[]}[] = await get('me/accounts', token, {fields: 'id,name,access_token,tasks', limit: '100'}).then(
    (r) => r.data ?? [],
    (err: FacebookError) => ((refusal = err), []),
  );
  if (pages.length) {
    const pick = pages.find(matches);
    if (!pick) throw new Error(`The token does not cover the Page "${want}". It covers ${pages.map((p) => p.name).join(', ')}.`);
    if (!want && pages.length > 1) throw new Error(`The token covers ${pages.length} Pages: ${pages.map((p) => p.name).join(', ')}. Set FACEBOOK_PAGE in .env to the one to post to.`);
    if (!pick.access_token || (pick.tasks && !pick.tasks.includes('CREATE_CONTENT'))) throw new Error(`The token does not allow posting to "${pick.name}". Generate it as someone who can create content on the Page.`);
    return {accessToken: pick.access_token, pageId: String(pick.id), page: pick.name};
  }
  // Only a Page has a category: a user's token is refused here.
  const me = await get('me', token, {fields: 'id,name,category'}).catch((err: FacebookError) => {
    throw refusal && err.code !== 100 ? refusal : new Error('This token has no Facebook Page. Generate it with pages_show_list, pages_read_engagement and pages_manage_posts, and choose the Page when asked.');
  });
  if (!matches({id: String(me.id), name: me.name})) throw new Error(`The token is for the Page "${me.name}", not "${want}".`);
  return {accessToken: token, pageId: String(me.id), page: me.name};
}

let known: {key: string; account: Account} | null = null;
async function account(): Promise<Account | null> {
  const {token, page} = config(), key = `${token}\n${page}`;
  if (!token) return null;
  if (known?.key !== key) known = {key, account: await lookup(token, page)};
  return known.account;
}
async function connected(): Promise<Account> {
  const a = await account();
  if (!a) throw new Error('Facebook is not connected.');
  return a;
}

/** What the UI needs to know. Never includes the token. */
export async function status() {
  try {
    const a = await account();
    return {connected: !!a, page: a?.page ?? null, error: null as string | null};
  } catch (err) {
    return {connected: false, page: null, error: (err as Error).message};
  }
}

export type Seen = {state: 'processing' | 'scheduled' | 'published' | 'failed'; publishAt?: number; error?: string};

/** Facebook's account of a video, put in one word. Its guide and its examples spell some values differently. */
export function readStatus(status: any): Seen {
  const phases = [status?.uploading_phase, status?.processing_phase, status?.publishing_phase];
  const publishing = status?.publishing_phase, bad = phases.find((p) => p?.status === 'error');
  if (bad || publishing?.publish_status === 'error' || ['error', 'expired', 'upload_failed'].includes(status?.video_status)) {
    const errors = phases.flatMap((p) => [p?.error, ...(Array.isArray(p?.errors) ? p.errors : [])]);
    return {state: 'failed', error: errors.find((e) => e?.message)?.message};
  }
  if (publishing?.publish_status === 'scheduled') {
    const t = publishing.publish_time, at = typeof t === 'string' && !/^\d+$/.test(t) ? Date.parse(t) : Number(t) * 1000;
    return {state: 'scheduled', ...(at > 0 ? {publishAt: at} : {})};
  }
  if (publishing?.publish_status === 'published' || (!publishing?.publish_status && /^completed?$/.test(publishing?.status ?? ''))) return {state: 'published'};
  return {state: 'processing'};
}

/** How a Reel stands on Facebook now, or null if it is no longer there. */
export async function look(videoId: string): Promise<Seen | null> {
  const a = await connected();
  try {
    return readStatus((await get(videoId, a.accessToken, {fields: 'status'})).status);
  } catch (err) {
    // "Object does not exist": deleted, on Facebook or from here.
    if (err instanceof FacebookError && err.code === 100 && err.subcode === 33) return null;
    throw err;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type PublishResult = {videoId: string; url: string; page: string; publishAt?: number; note?: string};

/** Post one video to the Page as a Reel: public at once, or, with `publishAt`, published by Facebook at that time. */
export async function publishReel(opts: {file: string; caption: string; publishAt?: number; onStage?: (stage: Stage) => void; pollMs?: number}): Promise<PublishResult> {
  const a = await connected(), reels = `${a.pageId}/video_reels`;
  const size = statSync(opts.file).size;

  opts.onStage?.('uploading');
  const begun = await post(reels, a.accessToken, {upload_phase: 'start'});
  const videoId = String(begun.video_id ?? '');
  if (!videoId || !begun.upload_url) throw new Error('Facebook did not say where to send the video.');
  await call(begun.upload_url, a.accessToken, {method: 'POST', headers: {offset: '0', file_size: String(size), 'content-type': 'application/octet-stream'}, body: await readFile(opts.file)});

  opts.onStage?.('publishing');
  await post(reels, a.accessToken, {
    upload_phase: 'finish',
    video_id: videoId,
    description: opts.caption,
    ...(opts.publishAt ? {video_state: 'SCHEDULED', scheduled_publish_time: String(Math.floor(opts.publishAt / 1000))} : {video_state: 'PUBLISHED'}),
  });

  // Facebook has taken it and carries on by itself: this only finds out how it went.
  opts.onStage?.('processing');
  const done = {videoId, url: reelUrl(videoId), page: a.page, ...(opts.publishAt ? {publishAt: opts.publishAt} : {})};
  const every = opts.pollMs ?? 5000;
  for (let tries = 0; tries < 120; tries++) {
    // One look that fails says nothing about the video.
    const seen = await look(videoId).catch(() => undefined);
    if (seen?.state === 'failed') throw new Error(`Facebook could not ${opts.publishAt ? 'schedule' : 'publish'} the video${seen.error ? `: ${seen.error}` : '.'}`);
    if (seen?.state === 'published') return {...done, publishAt: undefined};
    if (seen?.state === 'scheduled' && opts.publishAt) return {...done, publishAt: seen.publishAt ?? opts.publishAt};
    await sleep(every);
  }
  return {...done, note: `Facebook took the video but had not said it was ${opts.publishAt ? 'scheduled' : 'up'} after 10 minutes. Check the Page before posting it again.`};
}

const BY_HAND = 'Do it in Meta Business Suite instead.';
/** A Reel that is still waiting. One that has gone out must not be moved, and above all not deleted. */
async function waiting(videoId: string): Promise<Account> {
  const seen = await look(videoId);
  if (!seen) throw new Error('This video is no longer on Facebook.');
  if (seen.state !== 'scheduled') throw new Error(seen.state === 'published' ? 'This video is already public on Facebook.' : 'Facebook does not have this video as scheduled.');
  return connected();
}

/** Give a waiting Reel another time. Meta does not document this for Reels, so the new time is read back. */
export async function move(videoId: string, at: number): Promise<number> {
  const a = await waiting(videoId), seconds = Math.floor(at / 1000);
  await post(videoId, a.accessToken, {scheduled_publish_time: String(seconds)}).catch((err: Error) => {
    throw new Error(`Facebook did not change the time (${err.message}). ${BY_HAND}`);
  });
  const now = await look(videoId);
  if (now?.state !== 'scheduled' || (now.publishAt && Math.abs(now.publishAt - seconds * 1000) > 60_000)) throw new Error(`Facebook did not keep the new time. ${BY_HAND}`);
  return now.publishAt ?? seconds * 1000;
}

/** Cancel a waiting Reel, which deletes it from Facebook. True if it was there; false if it was gone already. */
export async function cancel(videoId: string): Promise<boolean> {
  if (!(await look(videoId))) return false;
  const a = await waiting(videoId);
  await call(`${GRAPH}/${videoId}`, a.accessToken, {method: 'DELETE'}).catch((err: Error) => {
    throw new Error(`Facebook did not cancel it (${err.message}). ${BY_HAND}`);
  });
  return true;
}
