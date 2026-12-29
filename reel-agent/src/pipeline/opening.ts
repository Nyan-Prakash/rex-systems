import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {z} from 'zod';
import {OPENING_GROUP, OPENING_KINDS, OPENING_LABELS, OPENING_TEMPLATES, type OpeningKind} from '../openings';
import type {Opening, Word} from '../types';
import {askClaude} from './direct';

/**
 * The animated openings are templates with blanks. For each take Claude reads the script's facts and the
 * opening as it was said, says how well each template fits the story, and fills in the three that fit best.
 * Only the script's facts may be used, and each opening is timed to the words of the hook.
 */
export {OPENING_KINDS, OPENING_LABELS, type OpeningKind};
type Template = (typeof OPENING_TEMPLATES)[number];

const short = (n: number) => z.string().trim().min(1).max(n);
const upTo = (n: number) => z.string().trim().max(n).default('');
const hit = z.number().int();
/** What Claude writes for each template: its blanks, and the numbers of the words its moments land on. */
const BLANKS = {
  slam: z.object({first: short(9), line: upTo(14), stamp: upTo(8), lead: upTo(16), value: short(7), firstAt: hit, lineAt: hit, turnAt: hit.nullish(), stampAt: hit.nullish(), leadAt: hit, hit}),
  pile: z.object({value: short(7), line: upTo(20), second: hit, hit}),
  number: z.object({label: short(34), prefix: upTo(3), value: z.number().positive(), suffix: upTo(3), unit: upTo(12), stamp: upTo(10), after: z.object({value: z.number().positive(), label: upTo(34), note: upTo(26)}).nullish().transform((a) => a ?? undefined), hit}),
  blackout: z.object({left: upTo(22), right: upTo(18), text: short(130), hidden: short(20), hit}),
  versus: z.object({leftLabel: short(18), leftValue: short(22), rightLabel: short(18), rightValue: short(22), loser: z.enum(['left', 'right']), second: hit, hit}),
  casefile: z.object({name: short(20), lines: z.array(z.object({label: short(9), value: short(26)})).min(1).max(3), stamp: short(14), hit}),
  map: z.object({place: short(24), note: short(30), second: hit, hit}),
  countdown: z.object({label: short(34), from: z.number(), to: z.number(), unit: upTo(8), after: upTo(26), hit}),
  stack: z.object({label: short(34), top: short(16), after: short(16), hit}),
} satisfies Record<Template, z.ZodTypeAny>;
const reply = z.object({
  fit: z.record(z.string(), z.number()).default({}),
  openings: z.array(z.object({kind: z.enum(OPENING_TEMPLATES)}).passthrough()).default([]),
});

/** What is kept beside the run: when the opening ends, the openings chosen for this take (best first), and their content. */
export type Openings = {endMs: number; picked: OpeningKind[]; made: Partial<Record<OpeningKind, Opening>>; fit?: Record<string, number>};

/** When the opening ends: a beat after the hook's sentence, and never so long that it sits over the story. */
function openingEnd(words: Word[]): number {
  const last = words.find((w) => w.endMs > 2600 && /[.?!]$/.test(w.text)) ?? words.find((w) => w.endMs > 4500);
  return Math.round(Math.min(6500, Math.max(3800, (last?.endMs ?? 4500) + 900)));
}

const prompt = (script: {facts?: {claim: string; status?: string}[]; corrections?: string; idea?: {title?: string; story?: string}}, heard: Word[], learned?: string, only?: OpeningKind[], must?: OpeningKind) => `You are designing the first seconds of a short vertical video. The speaker says the opening line below. Above their head an animation plays, timed to their words. There are nine animation templates. Say how well each fits THIS story, then fill in the three that fit best. Reply with one JSON object and nothing else.

The opening as it was said, each word with its number:
${heard.map((w, i) => `${i}:${w.text}`).join(' ')}

The story: ${script.idea?.title ?? ''}${script.idea?.story ? `. ${script.idea.story}` : ''}
The only facts you may use (anything else is an error):
${(script.facts ?? []).filter((f) => f.status !== 'rejected').map((f) => `- ${f.claim}`).join('\n')}
${script.corrections ? `Cautions about these facts: ${script.corrections}` : ''}

Rules:
- Every name, number, date and quote you write must be in the facts above, exactly. Never round a number in a way the facts do not, never invent a quote, and respect the cautions.
- The animation must show what the opening line is about, so the picture and the words say the same thing. A template that would need a fact the opening does not lead to fits badly.
- "fit" is 0 to 10 for every template: how strong a hook it makes for this story, honestly. A template whose blanks you cannot fill from the facts gets 0.
- Fill in exactly the three templates with the highest fit, best first, and no two from the same group. If fewer than three score 5 or more, fill in only those.
- "hit" is the number of the word on which the animation's big moment lands: the word in the opening that carries the surprise, in its second half. "second", where there is one, is an earlier word.
- Text must fit its limit. Keep it plain: no hashtags, no emoji.
${must ? `- This take has a photo of its subject, so "${must}" is always one of the three you fill in, whatever its fit.\n` : ''}${only ? `- This video's style can only draw these templates, so choose among them alone: ${only.join(', ')}.\n` : ''}${learned ? `- What earlier tests on this account showed (a template that keeps winning breaks a tie; one that keeps losing needs a clearly better fit): ${learned}` : ''}

The templates, by group:
- slam (group clash): for an opening line that sets one thing against another: a sum and what was paid, a promise and what was there, a claim and the truth. The speaker is thrown into the frame; the first thing is thrown down large as it is said, with a line under it; on the turn of the sentence the camera goes to the speaker's face and one word is stamped over their head; then a few words lead in and the second thing takes the whole frame on "hit". {"kind":"slam","first":"the first figure or thing, as said, max 9 chars, e.g. $40,000 or 2,500 SHOPS","line":"what it is, max 14 chars, e.g. in prizes","stamp":"one word for the turn, max 8 chars, e.g. WINNER or SOLD OUT; empty if the sentence has no turn before its last words","lead":"two or three words that lead to the last figure, max 16 chars, e.g. They only got","value":"the figure or word the line ends on, written short, max 7 chars, e.g. $20 or BRICKS","firstAt":0,"lineAt":0,"turnAt":0,"stampAt":0,"leadAt":0,"hit":0}  (each "...At" is the number of the word that piece lands on, in order: "firstAt" the word that says the first thing, "lineAt" a word after it, "turnAt" the first word of the turn such as "and" or "but", "stampAt" the word the stamp says or stands for, "leadAt" the first of the words that lead to the end; "turnAt" and "stampAt" are null when "stamp" is empty)
- pile (group photo): a photo of the story's subject lands, the page that proves the opening line is thrown down over its corner and its key words are marked, then on "hit" one figure is stamped over both. The photo and the page are found for you; you write only the figure. {"kind":"pile","value":"the figure the opening line turns on, written short, max 7 chars, e.g. $82M or 96% or 9 MONTHS","line":"what the figure is or what became of it, max 20 chars, e.g. They got it anyway","second":0,"hit":0}  ("second" is the word on which the proof is thrown down, a few words in)
- number (group number): one big number races up, then on "hit" it is smashed and stamped. {"kind":"number","label":"what the number is, max 34 chars","prefix":"£ or $ or empty","value":500,"suffix":"% or empty","unit":"million, or empty","stamp":"one word stamped on it at hit, max 10 chars, e.g. GONE or FAKE; empty if the number is not something lost or false","after":{"value":50,"label":"what the smaller figure is, max 34 chars","note":"what that makes it, max 26 chars, e.g. A tenth of the offer"},"hit":0}  ("after" only when the script itself gives a second figure, in the same unit and with the same prefix, that the first came down to; otherwise null)
- countdown (group number): a counter runs from one number to another and stops dead on "hit": seconds, days, years, a price falling. {"kind":"countdown","label":"what is counted, max 34 chars","from":10,"to":0,"unit":"max 8 chars, e.g. SEC, DAYS; empty for years","after":"what it came to, max 26 chars","hit":0}
- blackout (group quote): a typed note writes itself; its last words sit under a black bar that is ripped off on "hit". {"kind":"blackout","left":"place or source, max 22 chars","right":"the date, max 18 chars","text":"one sentence that sets up the hidden words and stops just before them, max 130 chars","hidden":"the words under the bar, max 20 chars: the quote or fact that is the surprise","hit":0}
- versus (group comparison): two cards face each other, before and after, promised and delivered, claimed and true; on "hit" the loser is crossed out. {"kind":"versus","leftLabel":"max 18 chars","leftValue":"max 22 chars, shorter is better","rightLabel":"max 18 chars","rightValue":"max 22 chars","loser":"left or right","second":0,"hit":0}  ("second" is the word on which the right card comes in)
- casefile (group person): a case file on the person or company at the centre, typed in line by line and stamped on "hit". {"kind":"casefile","name":"max 20 chars","lines":[{"label":"max 9 chars, e.g. ROLE, YEAR, KNOWN FOR","value":"max 26 chars"}],"stamp":"the verdict, max 14 chars","hit":0}  (one to three lines)
- map (group place): a pin lands on a drawn paper map and a note unrolls on "hit". Only if where it happened is part of the surprise. {"kind":"map","place":"max 24 chars","note":"what happened there, max 30 chars","second":0,"hit":0}  ("second" is the word on which the pin lands)
- stack (group arc): blocks stack up while the rise is described and topple on "hit". For a rise and a fall. {"kind":"stack","label":"what was built, max 34 chars","top":"the height of it, max 16 chars, e.g. 2,500 stores","after":"what was left, max 16 chars","hit":0}

Reply in this shape:
{"fit": {"slam": 0, "pile": 0, "number": 0, "countdown": 0, "blackout": 0, "versus": 0, "casefile": 0, "map": 0, "stack": 0}, "openings": [ {...}, {...}, {...} ]}`;

/** The openings for a take, written once: they are kept beside the run so every version of it is cut from the same ones. */
export function writeOpenings(file: string, scriptFile: string | undefined, words: Word[], learned?: string, only?: OpeningKind[], must?: OpeningKind): Openings {
  if (existsSync(file)) {
    const kept: Openings = JSON.parse(readFileSync(file, 'utf8'));
    const picked = kept.picked ?? (Object.keys(kept.made) as OpeningKind[]);
    return {...kept, picked: only ? picked.filter((k) => only.includes(k)) : picked};
  }
  const endMs = openingEnd(words);
  const out: Openings = {endMs, picked: [], made: {}};
  if (scriptFile && existsSync(scriptFile)) {
    // The words are listed a little past where the other openings end, for the one that follows the line to its last word.
    const heard = words.filter((w) => w.startMs < endMs + 1200);
    const r = reply.parse(askClaude(prompt(JSON.parse(readFileSync(scriptFile, 'utf8')), heard, learned, only, must)));
    out.fit = r.fit;
    const at = (i: number) => heard[Math.max(0, Math.min(heard.length - 1, i))].startMs;
    // The big moment needs room after it to be seen, and room before it to be set up.
    const land = (i: number) => Math.min(endMs - 1300, Math.max(1500, at(i)));
    const groups = new Set<string>();
    for (const raw of r.openings) {
      if (out.picked.length === 3 || out.made[raw.kind] || groups.has(OPENING_GROUP[raw.kind]) || (only && !only.includes(raw.kind))) continue;
      // An opening whose blanks came back wrong is left out; the others stand.
      const b = BLANKS[raw.kind].safeParse(raw);
      if (!b.success) continue;
      if (raw.kind === 'slam') {
        // This one follows the line word for word to its last, so it runs as long as the line does: its figure lands
        // on the word itself, however late that is said.
        const d = b.data as z.infer<typeof BLANKS.slam>;
        const said = heard[Math.max(0, Math.min(heard.length - 1, d.hit))];
        const hitMs = Math.max(1500, said.startMs);
        const turn = d.stamp && d.turnAt != null && d.stampAt != null;
        out.made.slam = {kind: 'slam', endMs: Math.round(Math.min(8500, Math.max(endMs, hitMs + 1100))), hitMs, firstMs: at(d.firstAt), lineMs: at(d.lineAt), ...(turn ? {turnMs: at(d.turnAt!), stampMs: at(d.stampAt!)} : {}), leadMs: at(d.leadAt), first: d.first, line: d.line, stamp: turn ? d.stamp : '', lead: d.lead, value: d.value};
        out.picked.push('slam');
        groups.add(OPENING_GROUP.slam);
        continue;
      }
      const {hit: h, second, ...blanks} = b.data as {hit: number; second?: number} & Record<string, unknown>;
      // The pile's photo and page are files of the run, put in when the take is put together.
      out.made[raw.kind] = {kind: raw.kind, endMs, hitMs: land(h), ...(second == null ? {} : {secondMs: Math.min(at(second), land(h) - 300)}), ...blanks} as Opening;
      out.picked.push(raw.kind);
      groups.add(OPENING_GROUP[raw.kind]);
    }
  }
  writeFileSync(file, JSON.stringify(out, null, 2));
  return out;
}
