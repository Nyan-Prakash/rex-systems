import {appendFileSync, chmodSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

/**
 * Posting a video to YouTube through the YouTube Data API. A vertical video of up to
 * three minutes is shown as a Short; nothing in the upload says so.
 *
 * The creator signs in with Google once (the Connect YouTube button). The sign-in is kept
 * in .secrets/youtube.json: a refresh token, which lasts, and an access token, which is
 * renewed with it every hour. The Google Cloud project it needs is described in the README.
 */
const AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN = 'https://oauth2.googleapis.com/token';
const API = 'https://www.googleapis.com/youtube/v3';
const UPLOAD = 'https://www.googleapis.com/upload/youtube/v3/videos';
/** Changing a video that is already up, which is what moving or cancelling its publish time is. */
const MANAGE = 'https://www.googleapis.com/auth/youtube';
/** Uploading, reading back the channel's name and what became of the upload, and changing it. */
const SCOPES = ['https://www.googleapis.com/auth/youtube.upload', 'https://www.googleapis.com/auth/youtube.readonly', MANAGE];

export const LIMITS = {titleChars: 100, descriptionBytes: 5000};
export const PRIVACY = ['public', 'unlisted', 'private'] as const;
export type Privacy = (typeof PRIVACY)[number];
export type Stage = 'uploading' | 'checking';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const secretsDir = path.join(root, '.secrets');
const accountFile = path.join(secretsDir, 'youtube.json');
/** Where failed requests are written, one JSON object a line. Never a token. */
export const logFile = path.join(root, '.cache', 'youtube.log');

type Account = {refreshToken: string; accessToken: string; expiresAt: number; channelId: string; channelTitle: string; /** What the creator allowed. Missing on a sign-in from before it was kept. */ scope?: string};

export function config() {
  const env = (k: string) => process.env[k]?.trim() ?? '';
  return {
    clientId: env('YOUTUBE_CLIENT_ID'),
    clientSecret: env('YOUTUBE_CLIENT_SECRET'),
    /** Must be saved, letter for letter, as an authorised redirect URI of the OAuth client. */
    redirectUri: `http://localhost:${process.env.PORT ?? 4321}/auth/youtube/callback`,
  };
}

/** Why a title cannot be posted, or null if it can. */
export function titleProblem(title: string): string | null {
  if (!title.trim()) return 'Give the video a title.';
  if (title.length > LIMITS.titleChars) return `The title is ${title.length} characters. YouTube allows ${LIMITS.titleChars}.`;
  if (/[<>]/.test(title)) return 'YouTube does not allow < or > in a title.';
  return null;
}

/** Why a description cannot be posted, or null if it can. */
export function descriptionProblem(description: string): string | null {
  const bytes = Buffer.byteLength(description);
  if (bytes > LIMITS.descriptionBytes) return `The description is ${bytes} bytes. YouTube allows ${LIMITS.descriptionBytes}.`;
  if (/[<>]/.test(description)) return 'YouTube does not allow < or > in a description.';
  return null;
}

/** Why a video cannot be set to go public then, or null if it can. A time already past would make it public at once. */
export function timeProblem(at: unknown, now = Date.now()): string | null {
  if (typeof at !== 'number' || !Number.isFinite(at)) return 'Choose a date and a time.';
  if (at < now + 15 * 60_000) return 'Choose a time at least 15 minutes from now, so the video is up and processed by then.';
  if (at > now + 365 * 24 * 3_600_000) return 'Choose a time within the next year.';
  return null;
}

export const watchUrl = (videoId: string) => `https://www.youtube.com/shorts/${videoId}`;

function logFailure(to: string, details: Record<string, unknown>) {
  try {
    mkdirSync(path.dirname(logFile), {recursive: true});
    appendFileSync(logFile, JSON.stringify({at: new Date().toISOString(), to, ...details}) + '\n');
  } catch {
    /* a log that cannot be written must not fail the post */
  }
}

/** Google's own words for a failure, from either of the two shapes it answers in. */
export function errorMessage(data: any, status: number): string {
  const e = data?.error;
  if (e && typeof e === 'object') {
    const reason = e.errors?.[0]?.reason;
    return String(e.message ?? `YouTube answered with status ${status}.`).replace(/<[^>]+>/g, '') + (reason ? ` (${reason})` : '');
  }
  if (typeof e === 'string') return data.error_description ? `${data.error_description} (${e})` : e;
  return `YouTube answered with status ${status}.`;
}

/** One request to Google. Errors carry Google's own message. */
async function call(url: string, init?: RequestInit): Promise<{data: any; headers: Headers}> {
  const to = new URL(url).host + new URL(url).pathname;
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch (err) {
    const cause = (err as {cause?: Error}).cause;
    logFailure(to, {network: cause?.message ?? (err as Error).message});
    throw new Error(`Could not reach YouTube (${cause?.message ?? (err as Error).message}).`);
  }
  const text = await res.text();
  let data: any = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    /* not JSON: reported by status below */
  }
  if (!res.ok || data.error) {
    logFailure(to, {status: res.status, response: text.slice(0, 4000)});
    throw Object.assign(new Error(errorMessage(data, res.status)), {code: typeof data.error === 'string' ? data.error : data.error?.errors?.[0]?.reason});
  }
  return {data, headers: res.headers};
}

const readAccount = (): Account | null => (existsSync(accountFile) ? JSON.parse(readFileSync(accountFile, 'utf8')) : null);
function writeAccount(a: Account) {
  mkdirSync(secretsDir, {recursive: true});
  writeFileSync(accountFile, JSON.stringify(a, null, 2));
  chmodSync(accountFile, 0o600);
}

/** What the UI needs to know. Never includes a token. */
export function status() {
  const c = config(), a = readAccount();
  return {canConnect: !!(c.clientId && c.clientSecret), redirectUri: c.redirectUri, connected: !!a, channel: a?.channelTitle ?? null, canManage: canManage()};
}

/** Whether the sign-in allows changing videos that are already up. One from before the app asked for that does not. */
export const canManage = () => (readAccount()?.scope ?? '').split(' ').includes(MANAGE);
export const SIGN_IN_AGAIN = 'Sign in to YouTube again first, and tick every box Google shows. The app needs that to change a video that is already on YouTube.';

export function authorizeUrl(state: string) {
  const c = config();
  // offline + consent: Google only hands out a refresh token when it asks the creator again.
  return `${AUTH}?${new URLSearchParams({client_id: c.clientId, redirect_uri: c.redirectUri, response_type: 'code', scope: SCOPES.join(' '), access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state})}`;
}

/** The end of the Connect flow: swap the code for the tokens, and find the channel they post to. */
export async function connectWithCode(code: string) {
  const c = config();
  const {data: t} = await call(TOKEN, {method: 'POST', body: new URLSearchParams({client_id: c.clientId, client_secret: c.clientSecret, redirect_uri: c.redirectUri, grant_type: 'authorization_code', code})});
  if (!t.refresh_token) throw new Error('Google did not give a lasting sign-in. Remove this app at myaccount.google.com/permissions and connect again.');
  if (!String(t.scope ?? '').includes('youtube.upload')) throw new Error('The sign-in did not allow uploading. Connect again and tick every box Google shows.');
  const {data: ch} = await call(`${API}/channels?${new URLSearchParams({part: 'snippet', mine: 'true'})}`, {headers: {authorization: `Bearer ${t.access_token}`}});
  const channel = ch.items?.[0];
  if (!channel) throw new Error('This Google account has no YouTube channel. Create one at youtube.com, then connect again.');
  const a: Account = {refreshToken: t.refresh_token, accessToken: t.access_token, expiresAt: Date.now() + (t.expires_in ?? 3600) * 1000, channelId: channel.id, channelTitle: channel.snippet?.title ?? 'your channel', scope: String(t.scope)};
  writeAccount(a);
  return a;
}

export function disconnect() {
  rmSync(accountFile, {force: true});
}

/** An access token good for at least the next minute. */
async function accessToken(): Promise<{token: string; account: Account}> {
  const a = readAccount();
  if (!a) throw new Error('YouTube is not connected.');
  if (a.expiresAt - Date.now() > 60_000) return {token: a.accessToken, account: a};
  const c = config();
  try {
    const {data: t} = await call(TOKEN, {method: 'POST', body: new URLSearchParams({client_id: c.clientId, client_secret: c.clientSecret, grant_type: 'refresh_token', refresh_token: a.refreshToken})});
    const next = {...a, accessToken: t.access_token as string, expiresAt: Date.now() + (t.expires_in ?? 3600) * 1000};
    writeAccount(next);
    return {token: next.accessToken, account: next};
  } catch (err) {
    // Google has withdrawn the sign-in: it was revoked, or the project is in "Testing", where one lasts seven days.
    if ((err as {code?: string}).code === 'invalid_grant') {
      disconnect();
      throw new Error('The YouTube sign-in has expired. Connect YouTube again, then post.');
    }
    throw err;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type PublishResult = {videoId: string; url: string; channel: string; privacy: Privacy; publishAt?: number; note?: string};

/**
 * Upload one video. With privacy 'public' it can be watched as soon as YouTube has processed it.
 * With `publishAt` it is uploaded as private, and YouTube itself makes it public at that time.
 *
 * YouTube can keep an upload private whatever was asked for (it has done so for Google Cloud
 * projects it has not audited). That is read back and reported in `note`, not hidden.
 */
export async function publishVideo(opts: {file: string; title: string; description: string; privacy: Privacy; publishAt?: number; onStage?: (stage: Stage) => void}): Promise<PublishResult> {
  const problem = titleProblem(opts.title) ?? descriptionProblem(opts.description);
  if (problem) throw new Error(problem);
  const {token, account} = await accessToken();
  // YouTube takes a publish time only for a private video.
  const asked: Privacy = opts.publishAt ? 'private' : opts.privacy;
  const size = statSync(opts.file).size;
  const auth = {authorization: `Bearer ${token}`};

  opts.onStage?.('uploading');
  // A resumable upload: the details first, which answer with where to send the file.
  const session = await call(`${UPLOAD}?${new URLSearchParams({uploadType: 'resumable', part: 'snippet,status'})}`, {
    method: 'POST',
    headers: {...auth, 'content-type': 'application/json; charset=UTF-8', 'x-upload-content-type': 'video/mp4', 'x-upload-content-length': String(size)},
    body: JSON.stringify({
      snippet: {title: opts.title.trim(), description: opts.description, categoryId: '22'},
      status: {privacyStatus: asked, ...(opts.publishAt ? {publishAt: new Date(opts.publishAt).toISOString()} : {}), selfDeclaredMadeForKids: false},
    }),
  });
  const target = session.headers.get('location');
  if (!target) throw new Error('YouTube did not say where to send the video.');
  const {data: video} = await call(target, {method: 'PUT', headers: {...auth, 'content-type': 'video/mp4', 'content-length': String(size)}, body: await readFile(opts.file)});
  const videoId = String(video.id ?? '');
  if (!videoId) throw new Error('YouTube took the video but did not say which one it became. Check YouTube Studio before posting it again.');

  // What YouTube made of it: it can refuse an upload, or keep it private, a little after taking it.
  opts.onStage?.('checking');
  let state = video.status ?? {};
  for (let waited = 0; waited < 30_000 && state.uploadStatus === 'uploaded'; waited += 5000) {
    await sleep(5000);
    const seen = await call(`${API}/videos?${new URLSearchParams({part: 'status', id: videoId})}`, {headers: auth}).then((r) => r.data.items?.[0]?.status, () => null);
    if (seen) state = seen;
    if (state.privacyStatus !== asked) break;
  }
  if (state.uploadStatus === 'rejected' || state.uploadStatus === 'failed') {
    logFailure('videos/' + videoId, {state});
    throw new Error(`YouTube ${state.uploadStatus === 'rejected' ? 'rejected' : 'could not process'} the video${state.rejectionReason || state.failureReason ? ` (${state.rejectionReason ?? state.failureReason})` : ''}. It is in YouTube Studio, where it can be deleted.`);
  }
  const privacy = (PRIVACY as readonly string[]).includes(state.privacyStatus) ? (state.privacyStatus as Privacy) : asked;
  if (opts.publishAt && privacy === 'private') {
    const publishAt = Date.parse(state.publishAt ?? '');
    const kept = Number.isFinite(publishAt);
    if (!kept) logFailure('videos/' + videoId, {askedFor: opts.publishAt, state});
    return {videoId, url: watchUrl(videoId), channel: account.channelTitle, privacy, ...(kept ? {publishAt} : {note: 'The video was uploaded as private, but YouTube did not keep the publish time. Set it in YouTube Studio.'})};
  }
  const note = privacy !== opts.privacy ? `You asked for ${opts.privacy}, but YouTube has it as ${privacy}. YouTube does this to uploads from a Google Cloud project it has not audited. Try setting it to ${opts.privacy} in YouTube Studio; if Studio shows it as locked, the README says what to do.` : undefined;
  if (note) logFailure('videos/' + videoId, {asked: opts.privacy, state});
  return {videoId, url: watchUrl(videoId), channel: account.channelTitle, privacy, note};
}

/** How an uploaded video stands on YouTube now, or null if it is no longer there. */
export async function look(videoId: string): Promise<{privacy: Privacy; publishAt?: number} | null> {
  const {token} = await accessToken();
  const {data} = await call(`${API}/videos?${new URLSearchParams({part: 'status', id: videoId})}`, {headers: {authorization: `Bearer ${token}`}});
  const s = data.items?.[0]?.status;
  if (!s) return null;
  const at = Date.parse(s.publishAt ?? '');
  return {privacy: s.privacyStatus, ...(Number.isFinite(at) ? {publishAt: at} : {})};
}

/**
 * Change a video that is up but not public yet: its words, who can see it, or when it goes public.
 * Without `publishAt` it has no publish time any more, which is how a schedule is cancelled.
 *
 * YouTube resets whatever an update leaves out, so what is there now is read first and sent back.
 */
export async function change(videoId: string, to: {title?: string; description?: string; privacy?: Privacy; publishAt?: number}): Promise<PublishResult> {
  if (!canManage()) throw new Error(SIGN_IN_AGAIN);
  const {token, account} = await accessToken();
  const headers = {authorization: `Bearer ${token}`, 'content-type': 'application/json; charset=UTF-8'};
  const now = (await call(`${API}/videos?${new URLSearchParams({part: 'snippet,status', id: videoId})}`, {headers})).data.items?.[0];
  if (!now) throw new Error('This video is no longer on YouTube.');
  if (now.status?.privacyStatus !== 'private') throw new Error('This video is already public on YouTube.');
  const pick = (from: any, keys: string[]) => Object.fromEntries(keys.filter((k) => from?.[k] !== undefined).map((k) => [k, from[k]]));
  const words = to.title !== undefined || to.description !== undefined;
  const privacy: Privacy = to.publishAt ? 'private' : (to.privacy ?? 'private');
  const {data} = await call(`${API}/videos?${new URLSearchParams({part: words ? 'snippet,status' : 'status'})}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      id: videoId,
      status: {...pick(now.status, ['embeddable', 'license', 'publicStatsViewable', 'selfDeclaredMadeForKids', 'containsSyntheticMedia']), privacyStatus: privacy, ...(to.publishAt ? {publishAt: new Date(to.publishAt).toISOString()} : {})},
      ...(words ? {snippet: {...pick(now.snippet, ['title', 'description', 'tags', 'categoryId', 'defaultLanguage', 'defaultAudioLanguage']), ...(to.title !== undefined ? {title: to.title.trim()} : {}), ...(to.description !== undefined ? {description: to.description} : {})}} : {}),
    }),
  });
  const at = Date.parse(data.status?.publishAt ?? '');
  if (to.publishAt ? !Number.isFinite(at) : Number.isFinite(at)) throw new Error('YouTube did not take the change. Change it in YouTube Studio.');
  return {videoId, url: watchUrl(videoId), channel: account.channelTitle, privacy: data.status?.privacyStatus ?? privacy, ...(to.publishAt ? {publishAt: at} : {})};
}
