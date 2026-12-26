import {existsSync, mkdirSync, readFileSync} from 'node:fs';
import path from 'node:path';
import {z} from 'zod';
import type {Settings} from '../config';
import {insertSchema, type Insert, type Layout, type Scene, type Word} from '../types';
import {capture, openBrowser, pageText, type Browser} from './capture';
import {askClaude, direct} from './direct';
import {log} from './util';

/**
 * The archive style's director. It reads the pages the script was researched from, has Claude
 * write a timeline that asks for screenshots of them by quoting their words, and takes those
 * screenshots. Whatever cannot be photographed is drawn as a card instead.
 */

/** A page the script's facts came from, as far as it could be read. */
export type Source = {n: number; name: string; url: string; title: string; text: string};

const MAX_SOURCES = 8;
const MAX_TEXT = 6000;

/** The script's sources, read in a browser. Pages that will not load are left out and named in the log. */
export async function gatherSources(b: Browser, scriptFile: string): Promise<Source[]> {
  if (!existsSync(scriptFile)) return [];
  const facts: {source: string; url: string; status: string}[] = JSON.parse(readFileSync(scriptFile, 'utf8')).facts ?? [];
  const seen = new Map<string, string>();
  for (const f of facts) if (/^https?:\/\//.test(f.url ?? '') && f.status !== 'unverified' && !seen.has(f.url)) seen.set(f.url, f.source);
  const sources: Source[] = [];
  const refused = new Set<string>();
  for (const [url, name] of [...seen].slice(0, MAX_SOURCES)) {
    const host = new URL(url).hostname.replace(/^www\./, '');
    // A site that refused one page will refuse the next, so it is not asked twice.
    if (refused.has(host)) continue;
    const page = await pageText(b, url);
    if ('error' in page) {
      refused.add(host);
      log('evidence', `${host}: left out, ${page.error}`);
      continue;
    }
    sources.push({n: sources.length + 1, name, url: page.url, title: page.title, text: page.text.replace(/\n{3,}/g, '\n\n').slice(0, MAX_TEXT)});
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
const draftSchema = z.object({
  scenes: z.array(
    z.object({
      fromWord: z.number().int(),
      toWord: z.number().int(),
      layout: z.enum(['full', 'split', 'cutout_over', 'full_animation']),
      insert: z.union([captureSchema, insertSchema]),
      emphasis: z.array(z.number().int()).default([]),
    }),
  ),
  corrections: z.array(z.object({word: z.number().int(), text: z.string().min(1)})).default([]),
});

/** Whether the speaker is only ever shown cut out in front of the evidence, or not at all: no full frame, no half and half. */
export const cutoutOnly = (layouts: readonly Layout[]) => !layouts.includes('full') && !layouts.includes('split');

export function archivePrompt(words: Word[], sources: Source[], layouts: readonly Layout[] = ['full', 'split', 'cutout_over', 'full_animation']): string {
  const only = cutoutOnly(layouts);
  const listing = words.map((w, i) => `${i}\t${(w.startMs / 1000).toFixed(2)}\t${w.text}`).join('\n');
  const pages = sources.map((s) => `=== SOURCE ${s.n}: ${s.name}\nPage title: ${s.title}\n${s.text}`).join('\n\n');
  return `You are directing the edit of a short vertical talking-head reel about a true business story, in a documentary style: the speaker, and real evidence shown as paper prints on a dark desk. Below is the transcript after the clean cut, one word per line as index, start time in seconds, word. After it are the pages the script was researched from.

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
- {"type":"stat","value":"a number or short figure, e.g. $6B or 9,000","label":"<=5 words"}: a drawn ledger page on which the figure counts up, for a number the speaker says.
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
- Add no facts. A stat or quote uses only the speaker's words or the sources' words.
- "emphasis" is 0 to 2 word indexes inside the scene: the words that carry the point.
- "corrections" fixes caption words the transcriber clearly misheard (wrong homophone, misspelt name, missing capital). One word in, one word out. Leave it empty if the transcript is right.
${sources.length ? '' : only ? '\nThere are no sources for this take, so use no captures and no quotes: only stat and headline inserts.\n' : '\nThere are no sources for this take, so use no captures and no quotes: only full, stat and headline, and open on "full".\n'}
Reply with only a JSON object of this shape, no prose and no code fence:
{"scenes":[${only ? '{"fromWord":0,"toWord":7,"layout":"cutout_over","insert":{"type":"headline","title":"The Gold Rush"},"emphasis":[3]}' : '{"fromWord":0,"toWord":7,"layout":"full","insert":{"type":"none"},"emphasis":[3]}'}],"corrections":[{"word":12,"text":"fees"}]}

Transcript:
${listing}
${pages ? `\nSources:\n\n${pages}` : ''}`;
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
  opts: {useClaude: boolean; scriptFile?: string; publicDir: string},
): Promise<{scenes: Scene[]; words: Word[]; by: 'claude' | 'fallback' | 'draft'; note: string}> {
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
    const draft = draftSchema.parse(askClaude(archivePrompt(words, sources, settings.layoutsEnabled)));
    browser = await openBrowser();
    if (draft.scenes.length === 0) throw new Error('empty timeline');
    const dir = path.join(opts.publicDir, 'evidence');
    mkdirSync(dir, {recursive: true});
    let shots = 0;
    let cards = 0;
    const scenes = [];
    for (const [i, s] of draft.scenes.entries()) {
      let insert: Insert;
      if (s.insert.type !== 'capture') insert = s.insert;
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
    if (cutoutOnly(settings.layoutsEnabled)) {
      // With the speaker never on their own, a scene with nothing to show keeps the evidence before it up instead.
      for (let i = scenes.length - 1; i >= 0; i--) {
        if (scenes[i].insert.type !== 'none') continue;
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
    return {...made, by: 'claude', note: `${shots} screenshots from ${sources.length} sources, ${cards} drawn instead`};
  } catch (e) {
    log('direct', `archive timeline failed, using the rule-based director: ${(e as Error).message}`);
    return plain();
  } finally {
    browser?.close();
  }
}
