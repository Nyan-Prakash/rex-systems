import {spawn, type ChildProcess} from 'node:child_process';
import {existsSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {chromeFromCache} from './render';

/**
 * Screenshots of real pages for the archive style: a headless Chrome is driven over its
 * DevTools socket to read a page's text, find a phrase on it, and photograph that part.
 * A site that refuses an automated browser is left alone: the caller draws a card instead.
 */

const SYSTEM_CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PAGE_LIMIT_MS = 45_000;
const VIEW = {width: 900, height: 1400, deviceScaleFactor: 2, mobile: false};
/** Pages that answered, but with a refusal or an error page where the article should be. */
const REFUSED = /undeclared automated tool|security verification|verify you are (a )?human|access denied|request blocked|request could not be satisfied|page not found|temporarily offline|enable javascript|are you a robot/i;

type Waiter = {resolve: (v: any) => void; reject: (e: Error) => void};

export type Browser = {send: (method: string, params?: object, sessionId?: string) => Promise<any>; on: (fn: (m: any) => void) => () => void; close: () => void};

export async function openBrowser(): Promise<Browser> {
  const exe = (await chromeFromCache()) ?? (existsSync(SYSTEM_CHROME) ? SYSTEM_CHROME : null);
  if (!exe) throw new Error('no Chrome to take screenshots with');
  const profile = mkdtempSync(path.join(os.tmpdir(), 'rex-capture-'));
  const args = ['--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', '--disable-gpu', '--mute-audio'];
  if (exe === SYSTEM_CHROME) args.unshift('--headless=new');
  const child: ChildProcess = spawn(exe, [...args, 'about:blank'], {stdio: ['ignore', 'ignore', 'pipe']});
  const wsUrl = await new Promise<string>((resolve, reject) => {
    let err = '';
    const timer = setTimeout(() => reject(new Error('Chrome did not start')), 20_000);
    child.stderr!.on('data', (d: Buffer) => {
      err += d.toString();
      const m = err.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
    child.on('exit', () => reject(new Error(`Chrome exited: ${err.slice(-300)}`)));
  });
  const ws = new WebSocket(wsUrl);
  await new Promise<void>((resolve, reject) => {
    ws.onopen = () => resolve();
    ws.onerror = () => reject(new Error('could not reach Chrome'));
  });
  let id = 0;
  const waiting = new Map<number, Waiter>();
  const listeners = new Set<(m: any) => void>();
  ws.onmessage = (e) => {
    const m = JSON.parse(String(e.data));
    if (m.id && waiting.has(m.id)) {
      const w = waiting.get(m.id)!;
      waiting.delete(m.id);
      m.error ? w.reject(new Error(m.error.message)) : w.resolve(m.result);
    } else for (const fn of listeners) fn(m);
  };
  return {
    send: (method, params = {}, sessionId) =>
      new Promise((resolve, reject) => {
        waiting.set(++id, {resolve, reject});
        ws.send(JSON.stringify({id, method, params, sessionId}));
        setTimeout(() => waiting.delete(id) && reject(new Error(`${method} timed out`)), 45_000);
      }),
    on: (fn) => (listeners.add(fn), () => listeners.delete(fn)),
    close: () => {
      try {
        ws.close();
      } catch {}
      child.kill();
      // Chrome can still be writing its cache as it closes; leftover temp files must never fail an edit.
      try {
        rmSync(profile, {recursive: true, force: true, maxRetries: 5, retryDelay: 200});
      } catch {}
    },
  };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Page = {evaluate: <T>(expression: string) => Promise<T>; shot: (clip: {x: number; y: number; width: number; height: number}) => Promise<Buffer>; status: number};

/** Open a page, wait for it to settle, run `fn` on it, and close it again. */
async function withPage<T>(b: Browser, url: string, fn: (p: Page) => Promise<T>): Promise<T> {
  // A stalled site can leave the browser waiting for good, so every page gets a limit.
  let timer: NodeJS.Timeout | undefined;
  const limit = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error('the page did not answer in time')), PAGE_LIMIT_MS)));
  return Promise.race([openPage(b, url, fn), limit]).finally(() => clearTimeout(timer));
}

async function openPage<T>(b: Browser, url: string, fn: (p: Page) => Promise<T>): Promise<T> {
  const {targetId} = await b.send('Target.createTarget', {url: 'about:blank'});
  const {sessionId} = await b.send('Target.attachToTarget', {targetId, flatten: true});
  const s = (method: string, params?: object) => b.send(method, params, sessionId);
  let status = 0;
  let loaded: () => void = () => {};
  const load = new Promise<void>((r) => (loaded = r));
  const off = b.on((m) => {
    if (m.sessionId !== sessionId) return;
    if (m.method === 'Network.responseReceived' && m.params.type === 'Document' && !status) status = m.params.response.status;
    if (m.method === 'Page.loadEventFired') loaded();
  });
  try {
    await s('Page.enable');
    await s('Network.enable');
    await s('Emulation.setDeviceMetricsOverride', VIEW);
    // The SEC asks automated readers to say who they are. Only done when a contact has been set for that.
    if (/(^|\.)sec\.gov$/.test(new URL(url).hostname) && process.env.REX_CONTACT) await s('Network.setUserAgentOverride', {userAgent: `Rex Systems ${process.env.REX_CONTACT}`});
    await s('Page.navigate', {url});
    await Promise.race([load, sleep(25_000)]);
    await sleep(1500);
    return await fn({
      status,
      evaluate: async (expression) => {
        const r = await s('Runtime.evaluate', {expression, returnByValue: true, awaitPromise: true});
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'script failed on the page');
        return r.result.value;
      },
      shot: async (clip) => Buffer.from((await s('Page.captureScreenshot', {format: 'png', clip: {...clip, scale: 1}, captureBeyondViewport: true})).data, 'base64'),
    });
  } finally {
    off();
    await b.send('Target.closeTarget', {targetId}).catch(() => {});
  }
}

/**
 * The addresses a page may be kept under in the Internet Archive. A filing on the SEC's site is most often
 * kept as the whole submission, under a shorter address than the one a filing index links to.
 */
export function archiveAddresses(url: string): string[] {
  const m = url.match(/^(https?:\/\/www\.sec\.gov\/Archives\/edgar\/data\/)0*(\d+)\/(\d{10})(\d{2})(\d{6})\/(.+)$/);
  return m ? [url, `${m[1]}${m[2]}/${m[3]}${m[4]}${m[5]}/${m[6]}`, `${m[1]}${m[2]}/${m[3]}-${m[4]}-${m[5]}.txt`] : [url];
}

/** A copy of a dead page from the Internet Archive, if it has one. */
async function archived(url: string): Promise<string | null> {
  for (const u of [...new Set(archiveAddresses(url))]) {
    try {
      const r = await fetch(`https://archive.org/wayback/available?url=${encodeURIComponent(u)}`, {signal: AbortSignal.timeout(10_000)});
      const snap = ((await r.json()) as any)?.archived_snapshots?.closest;
      // "if_" asks for the page without the archive's own toolbar across the top.
      if (snap?.available) return String(snap.url).replace(/\/web\/(\d+)\//, '/web/$1if_/').replace(/^http:/, 'https:');
    } catch {}
  }
  return null;
}

/** `photos` are the captions of the pictures in the article, in page order: what the director chooses a photo by. */
export type PageText = {url: string; title: string; text: string; photos: string[]};

const MAX_PHOTOS = 6;

/**
 * Runs in the page: the pictures that belong to the article, each with the words that say what it shows.
 * A picture with no caption and no description is left out, since nothing says what it is of; so are
 * logos, portraits of the writer, adverts and the thumbnails of other stories.
 */
const PHOTOS = `(function () {
  const out = [], seen = new Set();
  for (const img of document.querySelectorAll('img')) {
    const r = img.getBoundingClientRect();
    if (r.width < 300 || r.height < 170 || r.width / r.height < 0.6 || r.width / r.height > 2.4) continue;
    if (img.closest('nav, footer, aside, form, [role="navigation"], [role="complementary"], [role="contentinfo"]')) continue;
    const head = img.closest('header');
    if (head && !head.closest('article, main')) continue;
    const name = (img.id + ' ' + (typeof img.className === 'string' ? img.className : '') + ' ' + (img.currentSrc || img.src || '')).toLowerCase();
    if (/logo|avatar|icon|sprite|advert|sponsor|promo|byline|author/.test(name)) continue;
    const fig = img.closest('figure'), cap = fig && fig.querySelector('figcaption');
    // A picture that is a link to another story, with no caption of its own, is that story's, not this one's.
    const link = img.closest('a[href]');
    if (!cap && link && link.pathname !== location.pathname && !/\\.(jpe?g|png|webp|gif)$/i.test(link.pathname)) continue;
    const caption = ((cap && cap.innerText) || img.alt || '').replace(/\\s+/g, ' ').trim().slice(0, 220);
    if (caption.length < 15 || seen.has(caption)) continue;
    seen.add(caption);
    out.push({img, caption});
    if (out.length >= ${MAX_PHOTOS}) break;
  }
  return out;
})`;

/** The readable text of a page, or why it could not be read. `url` is where it was read from, which may be an archived copy. */
export async function pageText(b: Browser, url: string): Promise<PageText | {error: string}> {
  const read = (u: string) =>
    withPage(b, u, async (p) => {
      const {title, text, photos} = await p.evaluate<{title: string; text: string; photos: string[]}>(`({title: document.title, text: document.body ? document.body.innerText : "", photos: document.body ? ${PHOTOS}().map((x) => x.caption) : []})`);
      if (p.status >= 400) return {error: `the site answered ${p.status}`};
      if (text.length < 400 || REFUSED.test(text.slice(0, 600)) || REFUSED.test(title)) return {error: 'the site would not show the page to an automated browser'};
      return {url: u, title, text, photos};
    }).catch((e: Error) => ({error: e.message}));
  const first = await read(url);
  if (!('error' in first)) return first;
  const copy = await archived(url);
  if (!copy) return first;
  const second = await read(copy);
  return 'error' in second ? first : second;
}

/** `scrollTo` is set when the picture is a tall one to be read down: where the passage sits, as a share of its height. */
export type Shot = {aspect: number; marks: number[][]; dark: boolean; scrollTo?: number};

/** The column a passage is set in before it is photographed, in page pixels: about eight words to a line. */
const NARROW = 270;
/** How far above and below the found words a long passage is kept. */
const AROUND = 90;

/** Runs in the page: finds the phrase and the part of the page worth photographing. */
const LOCATE = `(function (find, kind) {
  const quote = (s) => s.replace(/[\\u2018\\u2019]/g, "'").replace(/[\\u201C\\u201D]/g, '"').toLowerCase();
  const sx = scrollX, sy = scrollY, docW = document.documentElement.scrollWidth, docH = document.documentElement.scrollHeight;
  const box = (el) => { const r = el.getBoundingClientRect(); return {x: r.left + sx, y: r.top + sy, w: r.width, h: r.height}; };
  const isDark = (el) => { for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor.match(/[\\d.]+/g); if (c && (c.length < 4 || +c[3] > 0.5)) return 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2] < 110; } return false; };
  let lines = [], block = null;
  if (find) {
    const want = quote(find).replace(/\\s+/g, ' ').trim();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let text = '', map = [], space = true;
    for (let n; (n = walker.nextNode()); ) {
      const p = n.parentElement;
      if (!p || /^(SCRIPT|STYLE|NOSCRIPT)$/.test(p.tagName)) continue;
      const raw = n.nodeValue;
      for (let i = 0; i < raw.length; i++) {
        let ch = raw[i];
        if (/\\s/.test(ch)) { if (space) continue; ch = ' '; space = true; } else space = false;
        text += quote(ch); map.push([n, i]);
      }
    }
    const at = text.indexOf(want);
    if (at >= 0) {
      const a = map[at], z = map[at + want.length - 1], range = document.createRange();
      range.setStart(a[0], a[1]); range.setEnd(z[0], z[1] + 1);
      block = a[0].parentElement;
      while (block && block !== document.body && !/^(P|LI|PRE|BLOCKQUOTE|DIV|TD|H1|H2|H3|ARTICLE|SECTION)$/.test(block.tagName)) block = block.parentElement;
      // A passage is set in a narrow column, as a phone would show it, so its words are large once the print fills the frame.
      if (kind === 'passage' && block && block !== document.body && block.tagName !== 'PRE' && block.getBoundingClientRect().width > ${NARROW}) {
        for (const p of ['width', 'max-width']) block.style.setProperty(p, '${NARROW}px', 'important');
        block.style.setProperty('box-sizing', 'border-box', 'important');
      }
      for (const r of range.getClientRects()) {
        if (r.width < 3 || r.height < 5) continue;
        const m = {x: r.left + sx, y: r.top + sy, w: r.width, h: r.height};
        const same = lines.find((l) => Math.abs(l.y - m.y) < m.h / 2);
        if (same) { const right = Math.max(same.x + same.w, m.x + m.w); same.x = Math.min(same.x, m.x); same.w = right - same.x; } else lines.push(m);
      }
    }
    if (kind !== 'headline' && !lines.length) return {ok: false, why: 'those words are not on the page'};
  }
  const headline = () => {
    const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 120 && r.height > 14 && el.innerText.trim().length > 12 && r.top + sy < 2600; };
    let heads = [...document.querySelectorAll('h1')].filter(visible);
    if (!heads.length) heads = [...document.querySelectorAll('h2, h3, b, strong, font')].filter(visible);
    const size = (el) => parseFloat(getComputedStyle(el).fontSize);
    return heads.length ? heads.reduce((best, el) => (size(el) > size(best) ? el : best)) : null;
  };
  let clip, scrollTo;
  if (kind === 'read') {
    // One tall picture from the headline down to the passage, for the page to be read down on screen.
    // If the passage sits right under the headline, or a very long way below it, the passage alone is taken.
    const head = headline(), top = Math.min(...lines.map((l) => l.y)), bottom = Math.max(...lines.map((l) => l.y + l.h));
    const h = head && box(head), b = box(block);
    if (h && top > h.y + h.h) {
      const left = Math.max(0, Math.min(h.x, b.x) - 28);
      const width = Math.min(Math.max(Math.max(h.x + h.w, b.x + Math.min(b.w, 860)) - left + 28, 400), docW - left);
      const y = Math.max(0, h.y - 70), end = Math.min(docH, bottom + Math.max(160, width * 0.45));
      if (end - y > width * 1.5 && end - y <= 6000) {
        clip = {x: left, y, width, height: end - y};
        scrollTo = ((top + bottom) / 2 - y) / (end - y);
      }
    }
    if (!clip) kind = 'passage';
  }
  if (clip) void 0;
  else if (kind === 'passage') {
    const b = box(block), top = Math.min(...lines.map((l) => l.y)), bottom = Math.max(...lines.map((l) => l.y + l.h));
    const left = Math.max(0, Math.min(b.x, ...lines.map((l) => l.x)) - 28);
    const width = Math.min(Math.max(Math.min(b.w, 860) + 44, 300), docW - left);
    const tall = b.h > 300;
    const y = Math.max(0, tall ? Math.max(b.y - 20, top - ${AROUND}) : b.y - 24);
    const end = tall ? Math.min(b.y + b.h + 20, bottom + ${AROUND}) : b.y + b.h + 24;
    clip = {x: left, y, width, height: end - y};
  } else {
    const head = headline();
    if (!head) return {ok: false, why: 'no headline on the page'};
    block = head;
    const h = box(head), left = Math.max(0, h.x - 28), y = Math.max(0, h.y - 90);
    clip = {x: left, y, width: Math.min(Math.max(h.w + 44, 400), docW - left), height: h.y + h.h + 190 - y};
  }
  // Neither a ribbon whose words are too small to read, nor a tower.
  if (scrollTo == null) {
    const want = Math.min(Math.max(clip.height, clip.width / 2.6), clip.width / 0.8);
    clip.y = Math.max(0, clip.y - (want - clip.height) / 2);
    clip.height = Math.min(want, docH - clip.y);
  }
  const marks = lines
    .filter((l) => l.y >= clip.y && l.y + l.h <= clip.y + clip.height && l.x >= clip.x - 2)
    .map((l) => [(l.x - clip.x - 3) / clip.width, (l.y - clip.y - 1) / clip.height, Math.min(l.w + 6, clip.x + clip.width - l.x) / clip.width, (l.h + 2) / clip.height]);
  return {ok: true, clip, marks, dark: isDark(block), scrollTo};
})`;

/**
 * Runs in the page before it is photographed: takes away what floats over the article, such as a cookie
 * banner, a sign-up pop-up or a bar stuck to the top. Nothing is clicked, so no consent is given.
 */
const CLEAR = `(function () {
  const head = document.querySelector('h1');
  const article = (el) => (head && el.contains(head)) || (el.innerText || '').length > 3000;
  for (const el of document.querySelectorAll('body *')) {
    const pos = getComputedStyle(el).position;
    const name = (el.id + ' ' + (typeof el.className === 'string' ? el.className : '')).toLowerCase();
    const banner = /cookie|consent|gdpr|onetrust|didomi|truste|cmp[-_]|privacy[-_]?(banner|notice)/.test(name);
    if ((pos === 'fixed' || pos === 'sticky' || el.tagName === 'DIALOG' || banner) && !article(el)) el.style.setProperty('display', 'none', 'important');
  }
  // A pop-up often locks the page from scrolling as well.
  for (const el of [document.documentElement, document.body]) el.style.setProperty('overflow', 'visible', 'important');
})()`;

/**
 * Photograph part of a page: its headline, the passage holding `find`, or ('read') the page from its
 * headline down to that passage. The highlight
 * positions come back as shares of the picture, so they stay right at any size.
 */
export async function capture(b: Browser, url: string, kind: 'headline' | 'passage' | 'read', find: string | null, outFile: string): Promise<Shot | {error: string}> {
  return withPage(b, url, async (p) => {
    await p.evaluate(CLEAR).catch(() => {});
    const r = await p.evaluate<{ok: boolean; why?: string; clip: {x: number; y: number; width: number; height: number}; marks: number[][]; dark: boolean; scrollTo?: number}>(`${LOCATE}(${JSON.stringify(find)}, ${JSON.stringify(kind)})`);
    if (!r.ok) return {error: r.why ?? 'not found'};
    writeFileSync(outFile, await p.shot(r.clip));
    return {aspect: r.clip.width / r.clip.height, marks: r.marks, dark: r.dark, scrollTo: r.scrollTo ?? undefined};
  }).catch((e: Error) => ({error: e.message}));
}

/** Runs in the page: brings the picture with that caption into view, waits for it to load, and says where it is. */
const FIND_PHOTO = `(async function (caption) {
  const found = ${PHOTOS}().find((x) => x.caption === caption);
  if (!found) return {ok: false, why: 'that photo is not on the page'};
  const img = found.img;
  img.loading = 'eager';
  // A button laid over the picture, to enlarge or share it, is not part of it.
  for (const el of (img.closest('figure') || img.parentElement).querySelectorAll('button, [role="button"]')) el.style.setProperty('visibility', 'hidden', 'important');
  // A picture loaded only as the reader reaches it keeps its address aside until then; if the page's own script has not moved it across, it is done here.
  if (!img.getAttribute('src') && !img.getAttribute('srcset')) {
    const kept = [...img.attributes].find((a) => /^data-(lazy-?)?(src|original)$/.test(a.name) && a.value);
    if (kept) {
      // In an archived copy, an address from the site's root has to be pointed back into the archive.
      const copy = location.host === 'web.archive.org' && kept.value.startsWith('/') && !kept.value.startsWith('/web/') && location.pathname.match(/^\\/web\\/(\\d+)[a-z_]*\\/(https?:\\/\\/[^/]+)/);
      img.src = copy ? '/web/' + copy[1] + 'im_/' + copy[2] + kept.value : kept.value;
    }
  }
  img.scrollIntoView({block: 'center'});
  for (let i = 0; i < 30 && !(img.complete && img.naturalWidth > 0); i++) await new Promise((r) => setTimeout(r, 200));
  if (!(img.complete && img.naturalWidth >= 300)) return {ok: false, why: 'the photo did not load'};
  await new Promise((r) => setTimeout(r, 400));
  const r = img.getBoundingClientRect();
  if (r.width < 300 || r.height < 170) return {ok: false, why: 'the photo is too small'};
  return {ok: true, clip: {x: Math.round(r.left + scrollX), y: Math.round(r.top + scrollY), width: Math.floor(r.width), height: Math.floor(r.height)}};
})`;

/** Photograph one of a page's pictures, named by its caption as `pageText` gave it. */
export async function capturePhoto(b: Browser, url: string, caption: string, outFile: string): Promise<{aspect: number} | {error: string}> {
  return withPage(b, url, async (p) => {
    await p.evaluate(CLEAR).catch(() => {});
    const r = await p.evaluate<{ok: boolean; why?: string; clip: {x: number; y: number; width: number; height: number}}>(`${FIND_PHOTO}(${JSON.stringify(caption)})`);
    if (!r.ok) return {error: r.why ?? 'not found'};
    writeFileSync(outFile, await p.shot(r.clip));
    return {aspect: r.clip.width / r.clip.height};
  }).catch((e: Error) => ({error: e.message}));
}
