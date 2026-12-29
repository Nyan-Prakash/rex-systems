import {existsSync, mkdirSync, readFileSync} from 'node:fs';
import path from 'node:path';
import {z} from 'zod';
import type {Settings} from '../config';
import {insertSchema, type Insert, type Layout, type Scene, type Word} from '../types';
import {archiveAddresses, capture, capturePhoto, openBrowser, pageText, type Browser} from './capture';
import {freePhoto} from './commons';
import {askClaude, direct} from './direct';
import {cutClip, findFootage, footageListing, type Shot} from './footage';
import {log} from './util';

/**
 * The archive style's director. It reads the pages the script was researched from, has Claude
 * write a timeline that asks for screenshots of them by quoting their words, and takes those
 * screenshots. It may also ask for a photo of what a line names: one from those pages, or failing
 * that a free one from Wikimedia. Whatever cannot be photographed is drawn as a card instead.
 */

/** A page the script's facts came from, as far as it could be read. */
export type Source = {n: number; name: string; url: string; title: string; text: string; photos: string[]; plain?: boolean};

const MAX_SOURCES = 12;
const MAX_TEXT = 6000;

const STOP = new Set('that this with from have were their they which about after before than into over under more most also been would could company'.split(' '));

/**
 * The part of a long page worth showing the director: where it opens, then the paragraphs that hold the most of
 * what the script's facts from that page say, in page order. A filing runs to hundreds of pages, and what a
 * fact rests on is rarely on the first.
 */
export function excerpt(text: string, claims: string[], max = MAX_TEXT): string {
  if (text.length <= max) return text;
  const terms = [...new Set(claims.flatMap((c) => c.toLowerCase().match(/\$?\d[\d,.]*\d|\d|[a-z][a-z'-]{3,}/g) ?? []))].filter((t) => !STOP.has(t));
  const paras = text.split(/\n\s*\n/).map((p, i) => ({i, p: p.trim()})).filter((x) => x.p.length > 60);
  const head = text.slice(0, 900);
  const scored = paras
    .filter((x) => text.indexOf(x.p) >= 900)
    .map((x) => {
      const low = x.p.toLowerCase();
      // A figure the fact gives counts for more than a word it uses: it is what the line will show.
      return {...x, score: terms.reduce((n, t) => n + (low.includes(t) ? (/\d/.test(t) ? 3 : 1) : 0), 0) / Math.sqrt(Math.max(1, x.p.length / 400))};
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  const kept: {i: number; p: string}[] = [];
  let room = max - head.length;
  for (const x of scored) {
    const p = x.p.slice(0, 900);
    if (p.length + 8 > room) continue;
    kept.push({i: x.i, p});
    room -= p.length + 8;
  }
  return [head, ...kept.sort((a, b) => a.i - b.i).map((x) => x.p)].join('\n[...]\n');
}

/** The script's sources, read in a browser. Pages that will not load are left out and named in the log. */
export async function gatherSources(b: Browser, scriptFile: string): Promise<Source[]> {
  if (!existsSync(scriptFile)) return [];
  const facts: {source: string; url: string; status: string}[] = JSON.parse(readFileSync(scriptFile, 'utf8')).facts ?? [];
  const seen = new Map<string, string>();
  const claims = new Map<string, string[]>();
  for (const f of facts as {source: string; url: string; status: string; claim?: string}[]) {
    if (!/^https?:\/\//.test(f.url ?? '') || f.status === 'unverified') continue;
    if (!seen.has(f.url)) seen.set(f.url, f.source);
    if (f.claim) claims.set(f.url, [...(claims.get(f.url) ?? []), f.claim]);
  }
  const sources: Source[] = [];
  const refused = new Set<string>();
  for (const [url, name] of [...seen].slice(0, MAX_SOURCES)) {
    const host = new URL(url).hostname.replace(/^www\./, '');
    // A site that refused one page will refuse the next, so it is not asked twice.
    if (refused.has(host)) continue;
    const page = await pageText(b, url);
    if ('error' in page) {
      // A filing may still be kept in the Internet Archive under another address, so one refusal does not rule out the site's other pages.
      if (archiveAddresses(url).length === 1) refused.add(host);
      log('evidence', `${host}: left out, ${page.error}`);
      continue;
    }
    sources.push({n: sources.length + 1, name, url: page.url, title: page.title, text: excerpt(page.text.replace(/\n{3,}/g, '\n\n'), claims.get(url) ?? []), photos: page.photos, plain: /\.txt$/i.test(new URL(page.url).pathname)});
    log('evidence', `${host}: read${page.url === url ? '' : ' from the Internet Archive'}`);
  }
  return sources;
}

/** What the director may ask for: a screenshot, named by source and by the words to find on it. */
const captureSchema = z.object({
  type: z.literal('capture'),
  source: z.number().int(),
  kind: z.enum(['headline', 'passage', 'read']),
  find: z.string().optional(),
  credit: z.string(),
  treatment: z.enum(['redact', 'focus']).optional(),
  stack: z.boolean().optional(),
});
/** Or a photo of what the line names: one of a source's own, by its number there, or a free one of a named subject. */
const photoSchema = z.object({
  type: z.literal('photo'),
  source: z.number().int().optional(),
  photo: z.number().int().optional(),
  subject: z.string().optional(),
  credit: z.string().optional(),
});
/** Or a shot of the footage found for the story, by its number in the list. */
const footageSchema = z.object({type: z.literal('footage'), shot: z.number().int()});
const draftSchema = z.object({
  scenes: z.array(
    z.object({
      fromWord: z.number().int(),
      toWord: z.number().int(),
      layout: z.enum(['full', 'split', 'cutout_over', 'full_animation']),
      insert: z.union([captureSchema, photoSchema, footageSchema, insertSchema]),
      emphasis: z.array(z.number().int()).default([]),
      move: z.enum(['right', 'down', 'up', 'stay']).optional(),
      link: z.string().optional(),
    }),
  ),
  closing: z.string().optional(),
  lead: photoSchema.nullish().transform((l) => l ?? undefined),
  corrections: z.array(z.object({word: z.number().int(), text: z.string().min(1)})).default([]),
});

/** Whether the speaker is only ever shown cut out in front of the evidence, or not at all: no full frame, no half and half. */
export const cutoutOnly = (layouts: readonly Layout[]) => !layouts.includes('full') && !layouts.includes('split');

/** What the blueprint style adds to the director's brief: the shape of the story, which is how the camera travels over the sheet. */
const SHAPE = `
The story's shape. In this style the story is laid out in a few sections on one big sheet of paper, one section for each beat of the story, and a camera travels from each section to the next along a ruled line. The camera moving tells the viewer the story has moved on, so it moves seldom: a reel has 3 to 5 sections, and most scenes stay where the camera already is. So for every scene after the first, also say how it follows from the scene before:
- "move":"stay": it is more of the same beat: more proof for the same point, the next detail of the same event, the source behind the figure just shown. The camera stays where it is and this scene's insert is laid on top of the last one, as a print is thrown onto a pile. The usual one.
- "move":"right": the story moves on to its next beat: a new event, a new year, a new company, the turn. The camera travels to a new section.
- "move":"down": the story moves on, and to something that fell, failed, was lost or got worse: a price drops, a deal collapses, a company is sold for less. The camera drops to a new section.
- "move":"up": the story moves on, and to something that rose or grew. The camera climbs to a new section.
A section holds 2 to 4 scenes and lasts 6 seconds or more. Do not stay through a change of subject to keep the camera still, and do not move for a new source alone.
Use "down" and "up" only where the line itself is about a fall or a rise, two or three times in the whole reel at most, and never both ways between the same two sections.
- "link": optional, on a scene with "down" or "up": the size of the change as one short figure, at most 7 characters, such as "−90%" or "9 years", set beside the line as the camera passes. Only a figure the speaker says or the sources give. Most scenes have none.
The last scene is the closing line. During it the camera draws back until the whole sheet shows, and the speaker leaves the shot. Give it {"type":"none"} as its insert and make it "full_animation"; it should last 3 to 6 seconds.
- "closing": beside "scenes", the story in 3 to 5 words, in the speaker's own words, such as "A tenth of the price". It is set large under the sheet in that last look.
The first scene of a section lasts 2.5 to 6 seconds, a little longer than usual, so the camera has time to arrive. A scene that stays can be as short as 1.5 seconds.
`;

export function archivePrompt(words: Word[], sources: Source[], layouts: readonly Layout[] = ['full', 'split', 'cutout_over', 'full_animation'], sheet = false, footage: Shot[] = []): string {
  const only = cutoutOnly(layouts);
  const listing = words.map((w, i) => `${i}\t${(w.startMs / 1000).toFixed(2)}\t${w.text}`).join('\n');
  const photos = (s: Source) => (s.photos.length ? `Photos on this page, by their captions:\n${s.photos.map((c, i) => `  photo ${i + 1}: ${c}`).join('\n')}\n` : '');
  const pages = sources.map((s) => `=== SOURCE ${s.n}: ${s.name}\nPage title: ${s.title}\n${s.plain ? 'This is a plain-text filing with no headline: ask only for "passage" captures of it. Parts are left out where it says [...].\n' : ''}${photos(s)}${s.text}`).join('\n\n');
  return `You are directing the edit of a short vertical talking-head reel about a true business story, in a documentary style: the speaker, and real evidence ${sheet ? 'laid out on a sheet of dark blue paper' : 'shown as paper prints on a dark desk'}. Below is the transcript after the clean cut, one word per line as index, start time in seconds, word. After it are the pages the script was researched from.

Write the timeline: split the transcript into consecutive scenes and choose a layout and an insert for each one.

Layouts:
${
  only
    ? `- cutout_over: the speaker stands in front of the evidence, which fills the top half behind them. The way nearly every scene is shown.
- full_animation: the evidence alone fills the frame while the voice continues, with the speaker out of shot. Two or three times, under 4 seconds each, for the most damning passages and for a capture that stacks.
There is no other layout: the speaker is never shown on their own, so every scene has an insert and none is {"type":"none"}.`
    : `- full: the speaker fills the frame. insert must be {"type":"none"}. Use "emphasis" for punch-in zooms.
- cutout_over: the speaker stands in front of the evidence, which fills the top half behind them. The main way evidence is shown: use it for most evidence scenes, about two in every three.
- split: evidence in the top half, the speaker in the bottom half. A change of pace from cutout_over: use it once or twice, or three times in a long take, and prefer it for a capture that stacks.
- full_animation: the evidence alone fills the frame while the voice continues. At most once, under 4 seconds, for the single most damning passage.`
}

Inserts:${only ? '' : '\n- {"type":"none"}'}
- {"type":"capture","source":1,"kind":"headline","credit":"CNN · 2 April 1997"}: a screenshot of that source's headline. Add "find" with words from the headline to highlight them.
- {"type":"capture","source":1,"kind":"passage","find":"...","credit":"CNN · 2 April 1997"}: a screenshot of the paragraph containing "find", with those words highlighted. "find" is 3 to 12 consecutive words copied exactly from the source text below, from inside one sentence. It is searched for on the page, so a paraphrase fails.
- {"type":"capture","source":1,"kind":"read","find":"...","credit":"CNN · 2 April 1997"}: one shot that opens on that source's headline and then runs down the page to the paragraph containing "find", which is highlighted. Use it in place of a headline scene followed by a passage scene from the same source, on a scene of 4 seconds or more. At most twice.
- {"type":"photo","source":1,"photo":2,"credit":"Reuters · CBC News"}: one of that source's own photos, by its number in the list under the source. "credit" is the photographer or agency if the caption names one, then the publisher.
- {"type":"photo","subject":"Gerald Ratner"}: a free photo of a person, company, product, building or place the speaker names, looked up by name on Wikipedia and Wikimedia Commons. "subject" is the proper name of the thing, as its Wikipedia article is titled if it has one, such as "Michael de Guzman" rather than "the geologist"; it may be a named thing within the story, such as "Pets.com sock puppet". It takes no "credit". Not every name has a free photo, and one that has none is shown as a plain title instead, so prefer names that are well known.
${footage.length ? `- {"type":"footage","shot":12}: a silent clip of real film found for this story, by its number in the Footage list at the end. It plays while the line is said. It takes no "credit".
` : ''}- {"type":"stat","value":"a number or short figure, e.g. $6B or 9,000","label":"<=5 words"}: a drawn ledger page on which the figure counts up, for a number the speaker says.
- {"type":"quote","text":"<=14 words","source":"who said it, and when"}: a drawn memo on which the words are typed out. Only for words that appear in a source below, when the source is a report or a person rather than a page worth showing.
- {"type":"headline","title":"<=4 words"}: plain type. The last resort, when the line has no evidence and no number.

A capture with a "find" may also carry one treatment, and most captures carry none:
- "treatment":"redact": the found words start under black bars, which are pulled off as the line is said. Only when the line is about something that was hidden, covered up, denied or kept from the public. At most twice.
- "treatment":"focus": the camera pushes in on the found words and the rest of the page goes dark. Only for the one or two documents the whole story turns on.
- "stack":true: the evidence shown before this one stays lying on the desk underneath it. Use it when this capture is a second or third piece of proof for the same point as the capture before it, so the viewer sees the case pile up. Not on "cutout_over", and not on the first capture of a new point.
A "read" capture takes no treatment.

"credit" is the publisher and the date as the page gives them, e.g. "CBC News · 2 June 1999". Leave the date out if the page does not give one.

Rules:
- Scenes cover every word exactly once, in order: the first starts at word 0, each next scene starts at the previous toWord + 1, the last ends at word ${words.length - 1}.
- Cut scenes at sentence or clause boundaries. Each scene lasts 1.5 to 6 seconds.
${
  only
    ? `- Open on "cutout_over" with a capture behind the speaker, so there is evidence on screen from the very first frame: the headline or passage that says what the story is about, lasting 3 to 6 seconds. It takes no "redact" treatment. End on "cutout_over" too, over the evidence that best sums the story up.
- "cutout_over" may run several scenes in a row, and the evidence changes with each scene. Never use "full_animation" twice in a row, and never first or last.
- A line with no source behind it, such as a turn in the story or the closing thought, still gets an insert: a stat if it has a number, a quote if a source has the words, otherwise a headline of its key words.`
    : `- Open on "cutout_over" with a capture behind the speaker, so there is evidence on screen from the very first frame: the headline or passage that says what the story is about, lasting 3 to 6 seconds. It takes no "redact" treatment. Only if no source fits the opening line, open on "full". End on "full". Never use "full" or "split" twice in a row. "cutout_over" may run two scenes in a row when the evidence changes, never three.
- Roughly 25% of the runtime should be "full": the turns in the story, and the ending.`
}
- Evidence must show what that exact line says. Prefer a capture wherever a source supports the line, and choose the passage whose highlighted words make the speaker's point on their own. Do not use the same headline twice, or the same passage twice.
- Photos. A capture proves a claim; a photo shows the thing itself, and a reel of nothing but text is dull. So wherever a line names or is about a person, a company, its product, its mascot, a building or a place, and there is a photo of exactly that, the scene shows the photo: a source's own photo whose caption says it is that thing, otherwise a "subject" photo. Go through every source's photo list before you start, and use each photo that shows something the speaker talks about, once, on the line that fits it best. Before settling on a "headline" insert for a line, try a photo first: "headline" is only for a line with nothing that can be pictured. A line whose point is a claim or a figure a source supports still gets a capture or a stat. A photo of something merely related misleads, so never stretch a caption. Up to one scene in three may be a photo, and no photo is used twice. In the first 10 seconds there should be at least one capture or photo beyond the opening scene, if any source or photo fits those lines.
${footage.length ? `- Footage. Film of the thing itself beats a page about it. Go through the Footage list before you start. Wherever a line names or describes what a shot shows, such as the advertisement, the crowd, the product in somebody's hands, the scene shows that shot in place of a capture, a quote or a headline. When the speaker mentions or quotes the advertisement, the broadcast or the crowd itself, and the list has it, that line shows it: the advertisement's own film on the line that quotes the advertisement, not a typed quote. A line whose whole point is a figure or an exact wording that only a page proves still gets its capture. A shot of something merely related misleads, so never stretch what a shot is said to show. Each shot is used once, never on the first scene, and never on a "full_animation" scene. Prefer a shot at least as long as its scene; a shorter one is slowed. Up to one scene in three may be footage, and two footage scenes in a row are fine when the shots differ.
` : ''}- "lead": beside "scenes", the photo the reel opens on, as a photo insert: the one picture that shows what the whole story is about, such as the company's product, its mascot, its founder or its shop. Choose the strongest and best known. It is shown in the first seconds, over the first scene, so the first scene is still a capture. It is not used again in a scene: where a second photo of the same thing exists, a scene may use that one. Leave "lead" out if no photo shows the story's subject.
- Add no facts. A stat or quote uses only the speaker's words or the sources' words.
- "emphasis" is 0 to 2 word indexes inside the scene: the words that carry the point.
- "corrections" fixes caption words the transcriber clearly misheard (wrong homophone, misspelt name, missing capital). One word in, one word out. Leave it empty if the transcript is right.
${sheet ? SHAPE : ''}${sources.length ? '' : only ? '\nThere are no sources for this take, so use no captures and no quotes: only stat and headline inserts.\n' : '\nThere are no sources for this take, so use no captures and no quotes: only full, stat and headline, and open on "full".\n'}
Reply with only a JSON object of this shape, no prose and no code fence:
{"lead":{"type":"photo","source":1,"photo":1,"credit":"Reuters · CBC News"},"scenes":[${only ? '{"fromWord":0,"toWord":7,"layout":"cutout_over","insert":{"type":"headline","title":"The Gold Rush"},"emphasis":[3]}' : '{"fromWord":0,"toWord":7,"layout":"full","insert":{"type":"none"},"emphasis":[3]}'}],${sheet ? '"closing":"A tenth of the price",' : ''}"corrections":[{"word":12,"text":"fees"}]}

Transcript:
${listing}
${pages ? `\nSources:\n\n${pages}` : ''}${footage.length ? `\n\nFootage:\n${footageListing(footage)}` : ''}`;
}

/** The card drawn when a screenshot could not be taken: the words that were to be shown, and where they are from. */
const drawn = (c: z.infer<typeof captureSchema>, s: Source | undefined): Insert => {
  const text = c.kind === 'passage' ? c.find : s?.title.split(/\s[|–—-]\s/)[0];
  return text ? {type: 'quote', text: text.trim().slice(0, 140), source: c.credit} : {type: 'headline', title: c.credit};
};

/**
 * Direct a take in the archive style. Falls back to the plain director if Claude or the browser fails,
 * so an edit is always made.
 */
export async function directArchive(
  words: Word[],
  settings: Settings,
  durationMs: number,
  opts: {useClaude: boolean; scriptFile?: string; publicDir: string; sheet?: boolean},
): Promise<{scenes: Scene[]; words: Word[]; by: 'claude' | 'fallback' | 'draft'; note: string; closing?: string; lead?: {src: string; aspect: number; credit: string}}> {
  const plain = () => ({...direct(words, settings, durationMs, {useClaude: false}), note: 'no evidence'});
  if (!opts.useClaude) return plain();
  let browser: Browser | null = null;
  try {
    browser = await openBrowser();
    const sources = opts.scriptFile ? await gatherSources(browser, opts.scriptFile) : [];
    if (!opts.scriptFile) log('evidence', 'this take has no script, so there are no sources to show: cards are drawn instead');
    // The director takes minutes and holds the process while it thinks, which the browser's connection does not survive: the screenshots get a fresh one.
    browser.close();
    browser = null;
    // Only the blueprint style plays footage.
    const facts: {claim?: string; status?: string}[] = opts.scriptFile && existsSync(opts.scriptFile) ? JSON.parse(readFileSync(opts.scriptFile, 'utf8')).facts ?? [] : [];
    const about = facts.filter((f) => f.claim && f.status !== 'unverified').map((f) => `- ${f.claim}`).join('\n');
    const footage = opts.sheet ? findFootage(words, {dir: path.join(path.dirname(opts.publicDir), 'footage'), cacheDir: path.join(process.cwd(), '.cache', 'footage'), about}) : [];
    const draft = draftSchema.parse(askClaude(archivePrompt(words, sources, settings.layoutsEnabled, opts.sheet, footage)));
    browser = await openBrowser();
    if (draft.scenes.length === 0) throw new Error('empty timeline');
    const dir = path.join(opts.publicDir, 'evidence');
    mkdirSync(dir, {recursive: true});
    let shots = 0;
    let cards = 0;
    let photos = 0;
    let clips = 0;
    const shown = new Set<number>();
    const scenes = [];
    const open = browser;
    /** Fetch the photo a draft asks for: one of a source's own, or a free one of a named subject. */
    const photo = async (c: z.infer<typeof photoSchema>, file: string, what: string): Promise<{src: string; aspect: number; credit: string} | {error: string}> => {
      const src = sources.find((x) => x.n === c.source);
      const caption = src?.photos[(c.photo ?? 0) - 1];
      if (src && caption) {
        const shot = await capturePhoto(open, src.url, caption, path.join(opts.publicDir, `${file}.png`));
        return 'error' in shot ? shot : {src: `${file}.png`, aspect: shot.aspect, credit: c.credit?.trim() || src.name};
      }
      if (!c.subject?.trim()) return {error: 'no such photo'};
      const free = await freePhoto(c.subject.trim(), path.join(opts.publicDir, file));
      if ('error' in free) return free;
      log('evidence', `${what}: "${c.subject.trim()}" is shown by Wikimedia's picture of ${free.title}${free.about ? ` (${free.about})` : ''}`);
      return {src: `evidence/${path.basename(free.file)}`, aspect: free.aspect, credit: free.credit};
    };
    for (const [i, s] of draft.scenes.entries()) {
      let insert: Insert;
      if (s.insert.type === 'photo') {
        const c = s.insert;
        const src = sources.find((x) => x.n === c.source);
        const file = `evidence/auto-${i}`;
        const got = await photo(c, file, `scene ${i + 1}`);
        if ('error' in got) {
          // With no photo, the line is shown by its source's headline if it has one, and by the name alone if not.
          log('evidence', `scene ${i + 1}: no photo, ${got.error}`);
          const shot: Awaited<ReturnType<typeof capture>> = src ? await capture(browser, src.url, 'headline', null, path.join(opts.publicDir, `${file}.png`)) : {error: 'no source'};
          if ('error' in shot) {
            insert = c.subject?.trim() ? {type: 'headline', title: c.subject.trim().slice(0, 40)} : drawn({type: 'capture', source: c.source ?? 0, kind: 'headline', credit: c.credit?.trim() || src?.name || 'Source'}, src);
            cards++;
          } else {
            insert = {type: 'evidence', src: `${file}.png`, credit: src!.name, aspect: shot.aspect, marks: shot.marks, dark: shot.dark};
            shots++;
          }
        } else {
          insert = {type: 'evidence', ...got};
          photos++;
        }
      } else if (s.insert.type === 'footage') {
        const shot = footage.find((x) => x.n === (s.insert as z.infer<typeof footageSchema>).shot);
        const file = `evidence/auto-${i}`;
        const to = Math.min(words.length - 1, Math.max(0, s.toWord)), from = Math.min(to, Math.max(0, s.fromWord));
        const cut = !shot ? {error: 'no such shot'} : shown.has(shot.n) ? {error: 'that shot is already shown'} : cutClip(shot, words[to].endMs - words[from].startMs, path.join(opts.publicDir, file));
        if ('error' in cut) {
          // With no clip, the line is shown by what the shot was to show, in words.
          log('evidence', `scene ${i + 1}: no footage, ${cut.error}`);
          insert = {type: 'headline', title: (shot?.shows ?? words.slice(from, to + 1).map((w) => w.text).join(' ')).split(' ').slice(0, 4).join(' ')};
          cards++;
        } else {
          shown.add(shot!.n);
          insert = {type: 'evidence', src: `${file}.jpg`, clip: `${file}.mp4`, credit: shot!.credit, aspect: cut.aspect};
          clips++;
        }
      } else if (s.insert.type !== 'capture') insert = s.insert;
      else {
        const c = s.insert;
        const src = sources.find((x) => x.n === c.source);
        const file = `evidence/auto-${i}.png`;
        const shot: Awaited<ReturnType<typeof capture>> = src ? await capture(browser, src.url, c.kind, c.find ?? null, path.join(opts.publicDir, file)) : {error: 'no such source'};
        if ('error' in shot) {
          log('evidence', `scene ${i + 1}: drawn instead, ${shot.error}`);
          insert = drawn(c, src);
          cards++;
        } else {
          // A page read down is its own treatment; a treatment with no words found to apply it to is dropped.
          const treatment = shot.scrollTo != null ? ('scroll' as const) : shot.marks.length ? c.treatment : undefined;
          insert = {type: 'evidence', src: file, credit: c.credit, aspect: shot.aspect, marks: shot.marks, dark: shot.dark, treatment, scrollTo: shot.scrollTo, stack: c.stack};
          shots++;
        }
      }
      scenes.push({...s, insert});
    }
    // The photo the reel may open on.
    let lead: {src: string; aspect: number; credit: string} | undefined;
    if (draft.lead) {
      const got = await photo(draft.lead, 'evidence/lead', 'the opening');
      if ('error' in got) log('evidence', `the opening: no photo, ${got.error}`);
      else lead = got;
    }
    if (cutoutOnly(settings.layoutsEnabled)) {
      // With the speaker never on their own, a scene with nothing to show keeps the evidence before it up instead.
      for (let i = scenes.length - 1; i >= 0; i--) {
        if (scenes[i].insert.type !== 'none') continue;
        // The blueprint style's last scene shows the whole sheet, and has no insert of its own.
        if (opts.sheet && draft.closing?.trim() && i === scenes.length - 1 && i > 0) continue;
        const into = scenes[i - 1] ?? scenes[i + 1];
        if (!into) throw new Error('no scene has anything to show');
        if (i > 0) into.toWord = scenes[i].toWord;
        else into.fromWord = scenes[i].fromWord;
        into.emphasis = [...into.emphasis, ...scenes[i].emphasis];
        scenes.splice(i, 1);
      }
      for (const s of scenes) if (!settings.layoutsEnabled.includes(s.layout)) s.layout = 'cutout_over';
    }
    const made = direct(words, settings, durationMs, {useClaude: false, draft: {scenes, corrections: draft.corrections}});
    return {...made, by: 'claude', note: `${shots} screenshots${photos ? `, ${photos} photos` : ''}${clips ? `, ${clips} clips of footage` : ''} from ${sources.length} sources, ${cards} drawn instead`, closing: opts.sheet ? draft.closing?.trim().slice(0, 40) || undefined : undefined, lead};
  } catch (e) {
    log('direct', `archive timeline failed, using the rule-based director: ${(e as Error).message}`);
    return plain();
  } finally {
    browser?.close();
  }
}
