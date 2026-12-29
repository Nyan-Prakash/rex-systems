import {spawnSync} from 'node:child_process';
import {z} from 'zod';
import type {Settings} from '../config';
import {fullShare} from '../config';
import {insertSchema, LAYOUTS, type Insert, type Layout, type Scene, type Word} from '../types';
import {log} from './util';

/** What the director writes: scenes addressed by word index, so timing cannot drift. */
const draftSchema = z.object({
  scenes: z.array(
    z.object({
      fromWord: z.number().int(),
      toWord: z.number().int(),
      layout: z.enum(LAYOUTS),
      insert: insertSchema,
      emphasis: z.array(z.number().int()).default([]),
      /** Blueprint style: which way the camera travels to reach this scene, and a figure set beside the line it follows. */
      move: z.enum(['right', 'down', 'up', 'stay']).optional(),
      link: z.string().optional(),
    }),
  ),
  /** Caption fixes for words the transcriber misheard. Timing is untouched. */
  corrections: z.array(z.object({word: z.number().int(), text: z.string().min(1)})).default([]),
});
type Draft = z.infer<typeof draftSchema>;

const MIN_SCENE_MS = 1200;

export function prompt(words: Word[], settings: Settings): string {
  const listing = words.map((w, i) => `${i}\t${(w.startMs / 1000).toFixed(2)}\t${w.text}`).join('\n');
  return `You are directing the edit of a short vertical talking-head reel. Below is the transcript after the clean cut, one word per line as index, start time in seconds, word.

Write the timeline: split the transcript into consecutive scenes and choose a layout and an animated insert for each one.

Layouts (use only these, and only the enabled ones: ${settings.layoutsEnabled.join(', ')}):
- full: speaker fills the frame. insert must be {"type":"none"}. Use "emphasis" for punch-in zooms.
- cutout_over: speaker cut out over an animated background. Insert shows behind the speaker in the top third: use "headline" with at most 4 words, or "none".
- split: animation in the top half, speaker in the bottom half. Any insert type.
- full_animation: animation fills the frame while the voice continues. Any insert type except none. Keep under 4 seconds.
- corner: animation fills the frame, speaker small in the bottom corner. Any insert type except none.

Insert types:
- {"type":"none"}
- {"type":"headline","title":"<=5 words"}
- {"type":"bullets","title":"optional, <=4 words","items":["2 to 4 items, <=4 words each"]}
- {"type":"stat","value":"a number or short figure, e.g. 3x or 90%","label":"<=5 words"}
- {"type":"keywords","items":["2 to 6 single words or two-word phrases"]}

Rules:
- Scenes cover every word exactly once, in order: the first starts at word 0, each next scene starts at the previous toWord + 1, the last ends at word ${words.length - 1}.
- Cut scenes at sentence or clause boundaries. Each scene lasts 1.5 to 6 seconds.
- Open on "full" so the viewer sees the speaker say the hook. Never use the same layout twice in a row.
- Roughly ${Math.round(fullShare[settings.animationAmount] * 100)}% of the runtime should be "full".
- Every insert must show what that exact line says. Use the speaker's own words and numbers; do not add facts. Use "stat" only when the line contains a number, and "bullets" only when the line lists things.
- "emphasis" is 0 to 2 word indexes inside the scene: the words that carry the point.

- "corrections" fixes caption words the transcriber clearly misheard (wrong homophone, misspelt name, missing capital). One word in, one word out. Leave it empty if the transcript is right.

Reply with only a JSON object of this shape, no prose and no code fence:
{"scenes":[{"fromWord":0,"toWord":7,"layout":"full","insert":{"type":"none"},"emphasis":[3]}],"corrections":[{"word":12,"text":"fees"}]}

Transcript:
${listing}`;
}

export function askClaude(text: string, opts: {look?: boolean} = {}): unknown {
  // `look` lets it open the pictures the question names, and nothing else.
  const r = spawnSync('claude', ['-p', '--output-format', 'text', ...(opts.look ? ['--permission-mode', 'dontAsk', '--allowedTools', 'Read'] : [])], {
    input: text,
    encoding: 'utf8',
    timeout: 900_000,
    maxBuffer: 1 << 26,
  });
  if (r.status !== 0) throw new Error(`claude exited ${r.status}: ${(r.stderr || r.error?.message || '').slice(-500)}`);
  const out = r.stdout;
  if (/not logged in/i.test(out)) throw new Error('the claude CLI is not logged in (run `claude` once and sign in, or set ANTHROPIC_API_KEY)');
  const a = out.indexOf('{');
  const b = out.lastIndexOf('}');
  if (a < 0 || b < 0) throw new Error('no JSON in the reply');
  return JSON.parse(out.slice(a, b + 1));
}

/** Rule-based director, used when Claude is unavailable or its timeline is invalid. */
export function fallbackDraft(words: Word[], settings: Settings): Draft {
  const enabled = (l: Layout) => settings.layoutsEnabled.includes(l);
  // With no full frame and no half and half to go to, the speaker stays in front of the animation, which takes the whole frame now and then.
  const cutoutOnly = enabled('cutout_over') && !enabled('full') && !enabled('split') && !enabled('corner');
  const cycle = cutoutOnly
    ? (['cutout_over', 'cutout_over', 'cutout_over', 'full_animation'] as Layout[]).filter(enabled)
    : (['cutout_over', 'split', 'corner', 'full_animation'] as Layout[]).filter(enabled);
  const scenes: Draft['scenes'] = [];
  let from = 0;
  let k = 0;
  for (let i = 0; i < words.length; i++) {
    const dur = words[i].endMs - words[from].startMs;
    const boundary = /[.!?,;:]$/.test(words[i].text);
    const last = i === words.length - 1;
    if (last || (boundary && dur >= 1800) || dur >= 4500) {
      const chunk = words.slice(from, i + 1);
      const useFull = cycle.length === 0 || (enabled('full') && scenes.length % 2 === 0);
      const key = [...chunk]
        .map((w, j) => ({t: w.text.replace(/[^\p{L}\p{N}%']/gu, ''), j}))
        .filter((x) => x.t.length > 3)
        .sort((a, b) => b.t.length - a.t.length);
      let layout: Layout = 'full';
      let insert: Insert = {type: 'none'};
      if (!useFull) {
        layout = cycle[k++ % cycle.length];
        const top = key.slice(0, 3).sort((a, b) => a.j - b.j).map((x) => x.t);
        if (top.length === 0) top.push(chunk[0].text);
        insert = layout === 'cutout_over' ? {type: 'headline', title: top.slice(0, 2).join(' ')} : {type: 'keywords', items: top};
      }
      scenes.push({fromWord: from, toWord: i, layout, insert, emphasis: key[0] ? [from + key[0].j] : []});
      from = i + 1;
    }
  }
  return {scenes, corrections: []};
}

/** Repair coverage, enforce the layout rules, and convert word indexes to times. */
export function finalize(draft: Draft, words: Word[], settings: Settings, durationMs: number): Scene[] {
  const sorted = [...draft.scenes].sort((a, b) => a.fromWord - b.fromWord);
  const scenes: Scene[] = [];
  let next = 0;
  sorted.forEach((s, i) => {
    const from = next;
    const to = i === sorted.length - 1 ? words.length - 1 : Math.min(Math.max(s.toWord, from), words.length - 1);
    if (from > words.length - 1) return;
    next = to + 1;
    let layout = settings.layoutsEnabled.includes(s.layout) ? s.layout : settings.layoutsEnabled[0];
    let insert = s.insert;
    if (layout === 'full') insert = {type: 'none'};
    if ((layout === 'full_animation' || layout === 'corner') && insert.type === 'none') {
      layout = settings.layoutsEnabled.includes('full') ? 'full' : layout;
    }
    scenes.push({
      startMs: scenes.length === 0 ? 0 : words[from].startMs,
      endMs: 0,
      layout,
      insert,
      emphasisMs: s.emphasis.filter((e) => e >= from && e <= to).slice(0, 2).map((e) => words[e].startMs),
      line: words.slice(from, to + 1).map((w) => w.text).join(' '),
      ...(s.move ? {move: s.move} : {}),
      ...(s.link?.trim() ? {link: s.link.trim().slice(0, 12)} : {}),
    });
  });
  // Merge scenes that are too short to read into the previous one.
  const merged: Scene[] = [];
  scenes.forEach((s, i) => {
    s.endMs = i === scenes.length - 1 ? durationMs : scenes[i + 1].startMs;
    const prev = merged[merged.length - 1];
    if (prev && s.endMs - s.startMs < MIN_SCENE_MS) {
      prev.endMs = s.endMs;
      prev.line += ' ' + s.line;
      prev.emphasisMs.push(...s.emphasisMs);
    } else merged.push(s);
  });
  if (merged.length) merged[merged.length - 1].endMs = durationMs;
  return merged;
}

/**
 * Step 4. Claude reads the transcript and writes the timeline. A draft written
 * by an agent session (or by hand) can be passed in instead.
 */
export function direct(
  words: Word[],
  settings: Settings,
  durationMs: number,
  opts: {useClaude: boolean; draft?: unknown},
): {scenes: Scene[]; words: Word[]; by: 'claude' | 'fallback' | 'draft'} {
  const {useClaude} = opts;
  const build = (draft: Draft, by: 'claude' | 'fallback' | 'draft') => {
    const fixed = words.map((w) => ({...w}));
    for (const c of draft.corrections) {
      if (fixed[c.word] && !/\s/.test(c.text.trim())) fixed[c.word].text = c.text.trim();
    }
    return {scenes: finalize(draft, fixed, settings, durationMs), words: fixed, by};
  };
  if (opts.draft) return build(draftSchema.parse(opts.draft), 'draft');
  if (useClaude) {
    try {
      const draft = draftSchema.parse(askClaude(prompt(words, settings)));
      if (draft.scenes.length === 0) throw new Error('empty timeline');
      return build(draft, 'claude');
    } catch (e) {
      log('direct', `Claude timeline failed, using the rule-based director: ${(e as Error).message}`);
    }
  }
  return build(fallbackDraft(words, settings), 'fallback');
}
