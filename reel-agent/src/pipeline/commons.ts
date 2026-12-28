import {writeFileSync} from 'node:fs';

/**
 * A freely licensed picture of a named person, company, product or place: the one that leads its
 * English Wikipedia article, or a photo on Wikimedia Commons named for it. Used when no page the script was researched from pictures the subject.
 * Only free images are asked for, and each comes back with the credit its licence requires.
 */

const API = 'https://en.wikipedia.org/w/api.php';
const COMMONS = 'https://commons.wikimedia.org/w/api.php';
const HEADERS = {'User-Agent': 'RexReelAgent/1.0 (video editing tool)'};
const WIDTH = 1600;
const WAITS = [2000, 6000];

async function ask(api: string, params: Record<string, string>): Promise<any> {
  const q = new URLSearchParams({action: 'query', format: 'json', formatversion: '2', ...params});
  // Wikimedia's search says it is too busy, or turns a request away, for a moment at a time: it is asked again a little later.
  for (let tries = 0; ; tries++) {
    const r = await fetch(`${api}?${q}`, {headers: HEADERS, signal: AbortSignal.timeout(15_000)});
    const body = r.ok ? await r.json() : null;
    const failed = !r.ok ? `Wikimedia answered ${r.status}` : body.error ? `Wikimedia: ${body.error.info ?? body.error.code}` : '';
    if (!failed) return body;
    const passing = r.status === 429 || r.status === 503 || /too-busy|ratelimited|maxlag/.test(body?.error?.code ?? '');
    if (!passing || tries >= WAITS.length) throw new Error(failed);
    await new Promise((done) => setTimeout(done, WAITS[tries]));
  }
}

const plain = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Whether an article found by searching is about the subject asked for: one name holds every word of the other. */
export function sameSubject(subject: string, title: string): boolean {
  const [a, b] = [plain(subject).split(' '), plain(title).split(' ')].map((w) => w.filter(Boolean));
  if (!a.length || !b.length) return false;
  const within = (x: string[], y: string[]) => x.every((w) => y.includes(w));
  return within(a, b) || within(b, a);
}

const text = (html: string | undefined) =>
  (html ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&[a-z#0-9]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** The line a free picture is shown under: who made it, its licence, and where it is kept. */
export function commonsCredit(artist: string | undefined, licence: string | undefined): string {
  const by = text(artist).replace(/^(photo(graph)?( taken)? )?by /i, '');
  const parts = [by && by.length <= 40 && !/^unknown/i.test(by) ? by : '', text(licence).slice(0, 24), 'Wikimedia Commons'];
  return parts.filter(Boolean).join(' · ');
}

export type FreePhoto = {file: string; aspect: number; credit: string; title: string; about: string};

type Found = {info: any; title: string; about: string};

/** The picture that leads the subject's English Wikipedia article. */
async function fromArticle(subject: string): Promise<Found | {error: string}> {
  const props = {prop: 'pageimages|pageprops|description', piprop: 'name', ppprop: 'disambiguation', redirects: '1'};
  let page = (await ask(API, {...props, titles: subject})).query?.pages?.[0];
  // A name that Wikipedia sends on to a wider article, as a village to its district, has no picture of its own there.
  if (page && !page.missing && !page.invalid && !sameSubject(subject, page.title)) return {error: `Wikipedia files "${subject}" under ${page.title}, which is not the same thing`};
  if (!page || page.missing || page.invalid) {
    const hit = (await ask(API, {list: 'search', srsearch: subject, srlimit: '1'})).query?.search?.[0]?.title as string | undefined;
    if (!hit || !sameSubject(subject, hit)) return {error: `Wikipedia has no article called "${subject}"`};
    page = (await ask(API, {...props, titles: hit})).query?.pages?.[0];
  }
  if (!page || page.missing) return {error: `Wikipedia has no article called "${subject}"`};
  if (page.pageprops && 'disambiguation' in page.pageprops) return {error: `"${subject}" could be several things on Wikipedia`};
  // A name filed under a wider article, as a mascot under its company, is not what leads that article: a picture in it named for the subject is.
  const wider = plain(subject) !== plain(page.title);
  if (wider) {
    const own = await inArticle(subject, page.title);
    if (own) return own;
  }
  if (page.pageimage) {
    const info = (await ask(API, {titles: `File:${page.pageimage}`, prop: 'imageinfo', iiprop: 'url|size|extmetadata', iiurlwidth: String(WIDTH)})).query?.pages?.[0]?.imageinfo?.[0];
    if (usable(info)) return {info, title: page.title, about: page.description ?? ''};
  }
  // The picture that leads an article may not be free, as a company's logo is not, while one further down is.
  const own = wider ? null : await inArticle(subject, page.title);
  if (own) return own;
  return {error: page.pageimage ? `the picture of ${page.title} is too small or the wrong shape` : `the article on ${page.title} has no free picture`};
}

/** Whether a picture's file name says it is of the subject: it holds every word of the subject, and they are most of the name. */
export function namedFor(subject: string, fileTitle: string): boolean {
  const want = plain(subject).split(' ').filter(Boolean);
  const name = plain(fileTitle.replace(/^File:|\.\w+$/g, '')).split(' ').filter(Boolean);
  // The subject has to be most of the name: a photo named for a person who shares one word with it is not of it.
  return want.length > 0 && want.every((w) => name.includes(w)) && want.length * 2 >= name.filter((w) => !/^\d+$/.test(w)).length;
}

/** A free photo used in the article itself and named for the subject. Only Wikimedia Commons' pictures are taken: one Wikipedia keeps for itself is not free. */
async function inArticle(subject: string, article: string): Promise<Found | null> {
  const pages: any[] = (await ask(API, {generator: 'images', titles: article, gimlimit: '100', prop: 'imageinfo', iiprop: 'url|size|extmetadata', iiurlwidth: String(WIDTH)})).query?.pages ?? [];
  for (const p of pages) {
    const info = p.imageinfo?.[0];
    if (p.imagerepository === 'shared' && /\.(jpe?g|png|webp)$/i.test(p.title) && namedFor(subject, p.title) && usable(info)) return {info, title: String(p.title).replace(/^File:/, ''), about: text(info.extmetadata?.ImageDescription?.value).slice(0, 80)};
  }
  return null;
}

const usable = (info: any) => Boolean(info?.thumburl) && info.width >= 500 && info.thumbwidth / info.thumbheight >= 0.5 && info.thumbwidth / info.thumbheight <= 2.6;

/** A photo on Wikimedia Commons whose own name holds every word of the subject, so it is of that thing and not of something near it. */
async function fromCommons(subject: string): Promise<Found | {error: string}> {
  const pages: any[] = (await ask(COMMONS, {generator: 'search', gsrnamespace: '6', gsrlimit: '8', gsrsearch: `${subject} filetype:bitmap`, prop: 'imageinfo', iiprop: 'url|size|extmetadata', iiurlwidth: String(WIDTH)})).query?.pages ?? [];
  for (const p of pages.sort((a, b) => a.index - b.index)) {
    const info = p.imageinfo?.[0];
    if (namedFor(subject, String(p.title)) && usable(info)) return {info, title: String(p.title).replace(/^File:/, ''), about: text(info.extmetadata?.ImageDescription?.value).slice(0, 80)};
  }
  return {error: `Wikimedia Commons has no photo named for "${subject}"`};
}

/**
 * Find a free picture of the subject and save it as `outBase` plus the picture's own extension: the one that leads
 * its Wikipedia article, or failing that a photo on Wikimedia Commons named for it.
 */
export async function freePhoto(subject: string, outBase: string): Promise<FreePhoto | {error: string}> {
  try {
    // A description such as "the geologist" names no one, and its article would be of the idea, not of the person meant.
    if (!/^[A-Z0-9]/.test(subject)) return {error: `"${subject}" is not a name`};
    let found = await fromArticle(subject);
    if ('error' in found) {
      // If the search cannot be reached at all, what Wikipedia said still stands.
      const other = await fromCommons(subject).catch((e) => ({error: (e as Error).message}));
      if ('error' in other) return found;
      found = other;
    }
    const {info} = found;
    let r = await fetch(info.thumburl, {headers: HEADERS, signal: AbortSignal.timeout(30_000)});
    // Wikimedia turns away requests that come too close together; one more, a little later, is let through.
    if (r.status === 429) {
      await new Promise((done) => setTimeout(done, 4000));
      r = await fetch(info.thumburl, {headers: HEADERS, signal: AbortSignal.timeout(30_000)});
    }
    if (!r.ok) return {error: `Wikimedia answered ${r.status}`};
    const ext = /\.png$/i.test(info.thumburl) ? 'png' : /\.webp$/i.test(info.thumburl) ? 'webp' : 'jpg';
    const file = `${outBase}.${ext}`;
    writeFileSync(file, Buffer.from(await r.arrayBuffer()));
    return {file, aspect: info.thumbwidth / info.thumbheight, credit: commonsCredit(info.extmetadata?.Artist?.value, info.extmetadata?.LicenseShortName?.value), title: found.title, about: found.about};
  } catch (e) {
    return {error: (e as Error).message};
  }
}

/** About how many free files Wikimedia Commons has for a name: a rough sign of how much there is to show, not a count of usable ones. The name is searched as plain words: Commons turns an exact-phrase search away as too costly. */
export async function freeImageCount(subject: string): Promise<number> {
  const body = await ask(COMMONS, {list: 'search', srsearch: subject.replace(/[^\p{L}\p{N}' -]+/gu, ' ').trim(), srnamespace: '6', srlimit: '1', srinfo: 'totalhits'});
  return Number(body?.query?.searchinfo?.totalhits) || 0;
}
