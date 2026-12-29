import {appendFileSync, chmodSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

/**
 * Posting a Reel to Instagram through the Instagram API with Unified Login
 * (the setup Meta's App Dashboard offers for new apps). The account must be a
 * professional one (Business or Creator).
 *
 * The simplest way in is a token generated for your own account in the
 * dashboard, set as INSTAGRAM_ACCESS_TOKEN (see .env.example). The Connect
 * flow is the alternative; its token is kept in .secrets/instagram.json.
 */
const API_VERSION = 'v27.0';
const GRAPH = `https://graph.facebook.com/${API_VERSION}`;

export const LIMITS = {captionChars: 2200, hashtags: 30, mentions: 20, bytes: 300 * 1024 * 1024, commentChars: 2200, commentHashtags: 4};

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const secretsDir = path.join(root, '.secrets');
const accountFile = path.join(secretsDir, 'instagram.json');

type Account = {accessToken: string; userId: string; username: string};
export type Stage = 'uploading' | 'processing' | 'publishing';

export function config() {
  const env = (k: string) => process.env[k]?.trim() ?? '';
  return {
    /** A token generated for your own account in the Meta App Dashboard. */
    envToken: env('INSTAGRAM_ACCESS_TOKEN'),
    /** Which account to post from, if the token covers more than one. */
    username: env('INSTAGRAM_USERNAME').replace(/^@/, '').toLowerCase(),
    /** For the Connect flow instead of a pasted token: the Meta app, and its Unified login configuration. */
    appId: env('META_APP_ID'),
    appSecret: env('META_APP_SECRET'),
    configId: env('META_LOGIN_CONFIG_ID'),
    redirectUri: env('INSTAGRAM_REDIRECT_URI') || `http://localhost:${process.env.PORT ?? 4321}/auth/instagram/callback`,
    /** Where this app can be reached from the internet, if it can. Only used when Instagram refuses a direct upload. */
    publicBaseUrl: env('PUBLIC_BASE_URL').replace(/\/+$/, ''),
  };
}

/** Why a caption cannot be posted, or null if it can. */
export function captionProblem(caption: string): string | null {
  if (caption.length > LIMITS.captionChars) return `The caption is ${caption.length} characters. Instagram allows ${LIMITS.captionChars}.`;
  const count = (re: RegExp) => caption.match(re)?.length ?? 0;
  const tags = count(/#[\p{L}\p{N}_]+/gu), mentions = count(/(?<![\p{L}\p{N}_.])@[\w.]+/gu);
  if (tags > LIMITS.hashtags) return `The caption has ${tags} hashtags. Instagram allows ${LIMITS.hashtags}.`;
  if (mentions > LIMITS.mentions) return `The caption mentions ${mentions} accounts. Instagram allows ${LIMITS.mentions}.`;
  return null;
}

/** Why a comment cannot be posted, or null if it can. An empty comment is fine: none is posted. */
export function commentProblem(comment: string): string | null {
  if (comment.length > LIMITS.commentChars) return `The comment is ${comment.length} characters. Instagram allows ${LIMITS.commentChars}.`;
  const tags = comment.match(/#[\p{L}\p{N}_]+/gu)?.length ?? 0;
  if (tags > LIMITS.commentHashtags) return `The comment has ${tags} hashtags. Instagram allows ${LIMITS.commentHashtags} in a comment.`;
  return null;
}

/** Where failed requests are written in full, one JSON object a line. */
export const logFile = path.join(root, '.cache', 'instagram.log');

/** Keep what Instagram said about a failure. Never the query string or the request, which hold the token. */
function logFailure(url: string, init: RequestInit | undefined, details: Record<string, unknown>) {
  try {
    const u = new URL(url);
    const body = init?.body;
    const sent = body instanceof Uint8Array ? {bytes: body.byteLength} : body instanceof URLSearchParams ? {params: [...body.keys()].filter((k) => k !== 'access_token')} : {};
    mkdirSync(path.dirname(logFile), {recursive: true});
    appendFileSync(logFile, JSON.stringify({at: new Date().toISOString(), method: init?.method ?? 'GET', to: u.host + u.pathname, ...sent, ...details}) + '\n');
  } catch {
    /* a log that cannot be written must not fail the post */
  }
}

/** One request to Instagram. Errors carry Instagram's own message and never the URL, which can hold the token. */
async function call<T = any>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  const began = Date.now();
  try {
    res = await fetch(url, init);
  } catch (err) {
    const cause = (err as {cause?: Error & {code?: string}}).cause;
    logFailure(url, init, {ms: Date.now() - began, network: cause?.message ?? (err as Error).message, code: cause?.code ?? null});
    throw new Error(`Could not reach Instagram (${cause?.message ?? (err as Error).message}).`);
  }
  const text = await res.text();
  const failed = (extra: Record<string, unknown> = {}) =>
    logFailure(url, init, {
      ms: Date.now() - began,
      status: res.status,
      // Meta's own ids for the request, which its support and its debug tools ask for.
      headers: Object.fromEntries(['x-fb-trace-id', 'x-fb-request-id', 'x-fb-debug', 'x-fb-rev', 'www-authenticate', 'x-business-use-case-usage', 'x-app-usage', 'retry-after'].flatMap((h) => (res.headers.get(h) ? [[h, res.headers.get(h)]] : []))),
      response: text.slice(0, 4000),
      ...extra,
    });
  let data: any = {};
  try {
    data = JSON.parse(text);
  } catch {
    /* not JSON: reported by status below */
  }
  const e = data.error;
  if (!res.ok || e || data.error_type || data.debug_info) {
    const message = (e && typeof e === 'object' ? e.error_user_msg || e.message : null) ?? data.error_message ?? data.debug_info?.message ?? `Instagram answered with status ${res.status}.`;
    failed();
    throw new Error(String(message));
  }
  return data;
}
const get = <T = any>(pathname: string, params: Record<string, string>) => call<T>(`${GRAPH}/${pathname}?${new URLSearchParams(params)}`);
const post = <T = any>(url: string, params: Record<string, string>) => call<T>(url, {method: 'POST', body: new URLSearchParams(params)});

const readAccount = (): Account | null => (existsSync(accountFile) ? JSON.parse(readFileSync(accountFile, 'utf8')) : null);

/** The Instagram account a token posts to. */
async function lookup(accessToken: string): Promise<Account> {
  const r = await get('me/assigned_instagram_accounts', {fields: 'id,username', access_token: accessToken});
  const list: {id: string; username: string}[] = r.data ?? [];
  if (!list.length) throw new Error('This token has no Instagram account assigned to it. Generate it for the account you want to post from.');
  const want = config().username;
  const pick = want ? list.find((x) => x.username.toLowerCase() === want) : list[0];
  if (!pick) throw new Error(`The token does not cover @${want}. It covers ${list.map((x) => '@' + x.username).join(', ')}.`);
  return {accessToken, userId: String(pick.id), username: pick.username};
}

let fromEnv: Account | null = null;
/** The connected account, or null: the one from the Connect flow if there is one, else the token in .env. */
async function account(): Promise<Account | null> {
  const stored = readAccount();
  if (stored) return stored;
  const {envToken} = config();
  if (!envToken) return null;
  if (fromEnv?.accessToken !== envToken) fromEnv = await lookup(envToken);
  return fromEnv;
}

/** Which account posts go to, without its token. */
export async function target(): Promise<{userId: string; username: string} | null> {
  const a = await account();
  return a && {userId: a.userId, username: a.username};
}

/** What the UI needs to know. Never includes the token. */
export async function status() {
  const c = config();
  const base = {canConnect: !!(c.appId && c.appSecret && c.configId), redirectUri: c.redirectUri, connected: false, fromEnv: false, username: null as string | null, error: null as string | null};
  try {
    const a = await account();
    return a ? {...base, connected: true, fromEnv: !readAccount(), username: a.username} : base;
  } catch (err) {
    return {...base, error: (err as Error).message};
  }
}

export function authorizeUrl(state: string) {
  const c = config();
  return `https://www.facebook.com/dialog/oauth?${new URLSearchParams({client_id: c.appId, config_id: c.configId, redirect_uri: c.redirectUri, response_type: 'code', state})}`;
}

/** The end of the Connect flow: swap the code for the token, and find the account it posts to. */
export async function connectWithCode(code: string) {
  const c = config();
  const r = await get('oauth/access_token', {client_id: c.appId, client_secret: c.appSecret, redirect_uri: c.redirectUri, code});
  const a = await lookup(r.access_token);
  mkdirSync(secretsDir, {recursive: true});
  writeFileSync(accountFile, JSON.stringify(a, null, 2));
  chmodSync(accountFile, 0o600);
  return a;
}

/** Forget the account from the Connect flow. A token in .env stays until it is removed from there. */
export function disconnect() {
  rmSync(accountFile, {force: true});
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * How far into a video its cover frame is, in milliseconds, from the props it was rendered with. An animated opening
 * begins in mid-movement, so the cover is taken a moment after its big moment has landed, when everything in it can be
 * read and the speaker is in shot. A reel that opens with no animation keeps its first frame (undefined).
 */
export function coverMs(props: {durationMs?: number; style?: string; opening?: {hitMs: number; endMs: number}} | null | undefined): number | undefined {
  if (!props) return undefined;
  const o = props.opening;
  // The blueprint style throws its first card on and slides the speaker in over the first two thirds of a second.
  const at = o ? Math.min(o.hitMs + 600, o.endMs - 300) : props.style === 'blueprint' ? 1000 : 0;
  const within = Math.min(at, (props.durationMs ?? Infinity) - 500);
  return within > 0 ? Math.round(within) : undefined;
}

export type PublishResult = {mediaId: string; permalink: string | null; username: string};
/**
 * A trial reel is shown only to people who do not follow the account. MANUAL: the creator
 * shares it with followers in the Instagram app, if they want to (the API cannot).
 * SS_PERFORMANCE: Instagram shares it by itself if it does well.
 */
export type Trial = 'MANUAL' | 'SS_PERFORMANCE';

/**
 * Post one video as a Reel. It is public as soon as this resolves. `coverMs` is how far into the video its cover frame is.
 *
 * The file is sent straight from this machine (a resumable upload). If
 * Instagram refuses that and `publicUrl` is given, the video is offered at
 * that URL instead and Instagram fetches it.
 */
export async function publishReel(opts: {file: string; caption: string; shareToFeed: boolean; trial?: Trial; coverMs?: number; publicUrl?: () => string; onStage?: (stage: Stage) => void}): Promise<PublishResult> {
  const a = await account();
  if (!a) throw new Error('Instagram is not connected.');
  const problem = captionProblem(opts.caption);
  if (problem) throw new Error(problem);
  const size = statSync(opts.file).size;
  if (size > LIMITS.bytes) throw new Error(`The video is ${Math.round(size / 1024 / 1024)} MB. Instagram allows 300 MB.`);
  const token = a.accessToken;

  const quota = await get(`${a.userId}/content_publishing_limit`, {fields: 'quota_usage,config', access_token: token}).catch(() => null);
  const q = quota?.data?.[0];
  if (q?.config && q.quota_usage >= q.config.quota_total) throw new Error(`This account has used all ${q.config.quota_total} of its API posts for the last 24 hours.`);

  opts.onStage?.('uploading');
  const common: Record<string, string> = {
    media_type: 'REELS',
    caption: opts.caption,
    access_token: token,
    // The frame shown on the grid and before the reel plays. Left out, Instagram takes the very first one.
    ...(opts.coverMs ? {thumb_offset: String(Math.round(opts.coverMs))} : {}),
    ...(opts.trial ? {trial_params: JSON.stringify({graduation_strategy: opts.trial})} : {share_to_feed: String(opts.shareToFeed)}),
  };
  let containerId: string;
  let direct: {id: string; uri?: string} | null = null, refusal = '';
  let unsure = false;
  // With a public address set, Instagram fetches the video itself: sending the file from here has been failing
  // with "Request processing failed" and leaving the video unprocessed.
  if (!opts.publicUrl) {
    try {
      direct = await post(`${GRAPH}/${a.userId}/media`, {...common, upload_type: 'resumable'});
    } catch (err) {
      refusal = (err as Error).message;
    }
  }
  if (direct?.uri) {
    containerId = direct.id;
    // The upload server sometimes answers "Request processing failed" when it has the whole file and is only slow to
    // look at it: the video goes on to be processed all the same. So that answer is not taken as the end of it; what
    // Instagram says about the video itself, below, decides.
    await call(direct.uri, {method: 'POST', headers: {Authorization: `OAuth ${token}`, offset: '0', file_size: String(size)}, body: await readFile(opts.file)}).catch((err: Error) => {
      if (!/processing failed/i.test(err.message)) throw err;
      unsure = true;
    });
  } else if (opts.publicUrl) {
    containerId = (await post(`${GRAPH}/${a.userId}/media`, {...common, video_url: opts.publicUrl()})).id;
  } else {
    throw new Error(`Instagram did not accept an upload from this machine${refusal ? ` (${refusal})` : ''}. If the message is about the upload type, set PUBLIC_BASE_URL so Instagram can fetch the video instead; the README explains how.`);
  }

  // Instagram processes the video before it can be published.
  opts.onStage?.('processing');
  for (let waited = 0; ; waited += 10_000) {
    const s = await get(containerId, {fields: 'status_code,status', access_token: token});
    if (s.status_code === 'FINISHED') break;
    if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') logFailure(`${GRAPH}/${containerId}`, undefined, {processing: s, waitedMs: waited});
    if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new Error(`Instagram could not process the video${s.status ? `: ${s.status}` : '.'}`);
    if (waited >= 10 * 60_000) throw new Error(unsure ? 'Instagram said the upload failed ("Request processing failed") and had not finished processing the video after 10 minutes, so nothing was posted. Posting again the same way has ended the same way; setting PUBLIC_BASE_URL, so Instagram fetches the video itself, is the other route (see the README).' : 'Instagram was still processing the video after 10 minutes.');
    await sleep(10_000);
  }

  opts.onStage?.('publishing');
  const published = await post(`${GRAPH}/${a.userId}/media_publish`, {creation_id: containerId, access_token: token});
  const mediaId = String(published.id);
  const permalink = await get(mediaId, {fields: 'permalink', access_token: token}).then((m) => (m.permalink as string) ?? null, () => null);
  return {mediaId, permalink, username: a.username};
}

/** Post a comment under one of the account's own Reels, as the account. The token needs leave to manage comments. */
export async function comment(mediaId: string, message: string): Promise<string> {
  const a = await account();
  if (!a) throw new Error('Instagram is not connected.');
  const r = await post(`${GRAPH}/${mediaId}/comments`, {message, access_token: a.accessToken});
  return String(r.id);
}

/** The numbers read back for a Reel. The watch times are in milliseconds. */
export const INSIGHT_METRICS = ['views', 'reach', 'likes', 'comments', 'shares', 'saved', 'ig_reels_avg_watch_time', 'ig_reels_video_view_total_time', 'reels_skip_rate'] as const;
export type Insights = Record<(typeof INSIGHT_METRICS)[number], number | null>;

/** Instagram's answer as plain numbers. A metric it left out is null, which is not the same as zero. */
export function parseInsights(data: unknown): Insights {
  const out = Object.fromEntries(INSIGHT_METRICS.map((m) => [m, null])) as Insights;
  for (const d of Array.isArray(data) ? data : []) {
    const value = d?.values?.[0]?.value ?? d?.total_value?.value;
    if (INSIGHT_METRICS.includes(d?.name) && typeof value === 'number') out[d.name as keyof Insights] = value;
  }
  return out;
}

/** Read the numbers for one posted Reel. */
export async function insights(mediaId: string): Promise<Insights> {
  const a = await account();
  if (!a) throw new Error('Instagram is not connected.');
  const ask = (metrics: readonly string[]) => get(`${mediaId}/insights`, {metric: metrics.join(','), access_token: a.accessToken}).then((r) => (r.data ?? []) as unknown[]);
  try {
    return parseInsights(await ask(INSIGHT_METRICS));
  } catch (err) {
    // One metric Instagram does not offer for this post fails the whole request: ask for each by itself.
    const each = await Promise.all(INSIGHT_METRICS.map((m) => ask([m]).catch(() => null)));
    if (each.every((x) => x === null)) throw err;
    return parseInsights(each.flatMap((x) => x ?? []));
  }
}
