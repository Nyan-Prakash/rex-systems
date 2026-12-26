import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {BUDGET, applyEdits, check, failing, measuredPace, parseScript, wholeSentences, withOpening, wordCount} from './checks.ts';
import type {Check, EditOp, Fact, Gives, Line, Opening, Patch, Plan} from './checks.ts';

/**
 * The scripts engine: reel ideas drawn from the niche profile, regenerated on request,
 * and a script written for the one the creator picks.
 *
 * Ideas come from what Claude already knows and are marked unchecked. Picking one starts a
 * research pass on the web that builds a fact sheet. The script is written from that sheet as a
 * plan plus spoken lines, checked in code, and sent back once for whatever the checks found.
 * A rewrite changes the telling but never the facts.
 */
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
/** REX_SCRIPTS_DIR points the engine at another folder, so it can be tried out on a copy. */
const dir = process.env.REX_SCRIPTS_DIR ? path.resolve(process.env.REX_SCRIPTS_DIR) : path.join(root, 'scripts');
const nicheFile = path.join(dir, 'niche.md');
const ideasFile = path.join(dir, 'ideas.json');
mkdirSync(dir, {recursive: true});

export const ENGINES = [
  ['The one decision', 'What single choice changed everything?'],
  ['The billion-dollar mistake', 'How did they throw it away?'],
  ['Rise and fall', 'How did the giant collapse?'],
  ['Underdog vs giant', 'How did the small one win?'],
  ['Rivalry', 'Who won, and what did it cost?'],
  ['Hidden origin', 'What was this company before you knew it?'],
  ['The pivot', 'Why did they abandon the first idea?'],
  ['The comeback', 'How did they return from the edge?'],
  ['The con', 'How did the fraud work, and how did it end?'],
  ["Founder's obsession", 'What was this person willing to do?'],
  ['Insult and revenge', 'Who told them no?'],
  ['The accident', 'What was it meant to be?'],
  ['The invisible giant', 'Who quietly owns everything?'],
  ['The bet', 'What did they risk, and on what?'],
  ['Timeline escalator', 'How did it go from X to Y in N years?'],
  ['Myth vs reality', 'What does everyone repeat, and what does the record show?'],
] as const;
const question = (engine: string) => ENGINES.find(([name]) => name === engine)?.[1] ?? '';

export type Idea = {
  id: string;
  /** A short name for the creator's list. The writer never sees it. */
  title: string;
  /** For example "UK, 1992". */
  where: string;
  kind: string;
  engine: string;
  seconds: 30 | 60 | 90;
  /** One sentence, from memory, the way you would sell it to a friend. Research checks it; the writer never sees it. */
  story: string;
  /** Older ideas carried an opening and an ending written from memory. They are kept for display and never used. */
  hook: {say: string; text: string; visual: string};
  ending: string;
  /** The company or person, name only. */
  subject?: string;
  /** Would most Americans aged 18 to 27 recognise the name? */
  known?: boolean;
  /** The one detail a friend would repeat. */
  absurd?: string;
  doer?: string;
  /** What the audience already knows that the story stands on. */
  anchor?: string;
  send?: string;
  /** Anything about real people that needs care. */
  risk?: string;
};
type Seen = {title: string; outcome: 'shown' | 'rejected' | 'picked'};
type Ideas = {ideas: Idea[]; seen: Seen[]};

export type {Fact, Plan, Gives, Check};
export type Beat = Line;
/** Another opening to film. "type" is the name tests are counted by; "patches" are words to cut from later lines when this opening is used. */
export type AltHook = {type: string; say: string; text: string; gives?: Gives; facts?: string[]; question?: string; patches?: Patch[]};
type Earlier = {at: number; note: string; beats: Beat[]; plan?: Plan; hookType?: string; altHooks?: AltHook[]};
export type Script = {
  id: string;
  idea: Idea;
  status: 'writing' | 'ready' | 'failed';
  /** What the engine is doing while status is "writing". */
  doing?: string;
  error?: string;
  createdAt: number;
  updatedAt: number;
  facts: Fact[];
  beats: Beat[];
  /** Earlier tellings, newest last, so a rewrite can be undone. */
  earlier: Earlier[];
  /** The creator asking for edits in their own words, and what was done about each. */
  chat?: {from: 'you' | 'rex'; text: string; at: number}[];
  /** What kind of opening line 1 is, and the other openings to film with it, so they can be tested against each other. */
  hookType?: string;
  altHooks?: AltHook[];
  /** What the writer decided before writing: what the opening gives away, the question it leaves, the fact it builds to, the fact it ends on. */
  plan?: Plan;
  /** How the story would go under the other kinds of opening, one sentence each. */
  otherPlans?: string;
  /** What research found wrong in the idea as pitched. */
  corrections?: string;
  /** The kinds of opening already written for this script, so a plain rewrite moves to the next. */
  tried?: Gives[];
  /** Which prompts, checks and model wrote this telling. */
  engine?: string;
  model?: string;
  /** Openings that were written and then refused, and why. */
  refused?: string[];
};

/** What an opening gives away. */
const GIVES: Record<Gives, string> = {
  hint: 'a hint: something impressive, and a sign that something is off. Nothing about how it ended',
  outcome: 'how it ended, said flat, and nothing about how it was done. How it was done becomes the body',
  nothing: 'nothing away. It starts on somebody doing one specific thing, or on the size of the claim, and the listener finds out along with the people in the story',
};
const KINDS = Object.keys(GIVES) as Gives[];
/** The names openings are shown and counted by. Tests are counted by these names, so they stay fixed. */
const TYPE: Record<Gives, string> = {hint: 'hint', outcome: 'outcome first', nothing: 'gives nothing away'};
export const HOOK_TYPES = KINDS.map((k) => [TYPE[k], GIVES[k]] as const);
const HOLDS: Record<number, string> = {30: 'about three events and one number', 60: 'about five events and two or three numbers', 90: 'about seven events and three or four numbers'};
const REACTS: Record<number, string> = {30: 'one reaction line at most', 60: 'two reaction lines at most', 90: 'three reaction lines at most'};
const budget = (seconds: number) => BUDGET[seconds] ?? Math.round((seconds * 140) / 60);

/**
 * What past tests showed about openings. The app still sets it, but nothing reads it for now: openings are
 * compared by what they give away, every script gets one of each kind, and a handful of tests cannot rank them.
 */
let learned: () => string = () => '';
export const setLearned = (fn: () => string) => (learned = fn);
export const pastTests = () => learned();

export const niche = () => (existsSync(nicheFile) ? readFileSync(nicheFile, 'utf8') : '');
export const saveNiche = (text: string) => writeFileSync(nicheFile, text);

const loadIdeas = (): Ideas => (existsSync(ideasFile) ? JSON.parse(readFileSync(ideasFile, 'utf8')) : {ideas: [], seen: []});
const saveIdeas = (d: Ideas) => writeFileSync(ideasFile, JSON.stringify(d, null, 2));
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

/** What is being generated right now: "all", "add" for one more idea, or the id of the one idea being replaced. */
let busy: string | null = null;
let ideasError: string | null = null;

// Starred ideas are kept whole in their own file, so they outlive a swap or five new ideas.
const savedIdeasFile = path.join(dir, 'starred-ideas.json');
const savedIdeas = (): Idea[] => (existsSync(savedIdeasFile) ? JSON.parse(readFileSync(savedIdeasFile, 'utf8')) : []);
const saveSavedIdeas = (list: Idea[]) => writeFileSync(savedIdeasFile, JSON.stringify(list, null, 2));
/** Star an idea to keep it for later, or take the star off. */
export function starIdea(id: string, on: boolean) {
  const saved = savedIdeas(), rest = saved.filter((i) => i.id !== id);
  if (!on) return saveSavedIdeas(rest);
  const idea = saved.find((i) => i.id === id) ?? loadIdeas().ideas.find((i) => i.id === id);
  if (!idea) throw new Error('That idea is no longer on the list.');
  saveSavedIdeas([...rest, idea]);
}

export const ideasView = () => ({...loadIdeas(), saved: savedIdeas(), busy, error: ideasError, hasNiche: !!niche().trim(), engines: ENGINES});

/* ---------- asking Claude ---------- */

type Stage = 'ideas' | 'research' | 'sort' | 'write' | 'fix' | 'openings' | 'chat' | 'caption';
/**
 * The model that writes. It is pinned so that scripts do not change when the CLI's default does.
 * To move to another model, change this one line (or set REX_SCRIPT_MODEL). If the installed CLI
 * cannot run the pinned model, the engine falls back to the CLI's default and the log says which ran.
 */
const MODEL = process.env.REX_SCRIPT_MODEL || 'claude-opus-5-6';
const EFFORT: Record<Stage, string> = {ideas: 'medium', research: 'medium', sort: 'low', write: 'high', fix: 'medium', openings: 'medium', chat: 'medium', caption: 'low'};
const MINUTES: Record<Stage, number> = {ideas: 5, research: 15, sort: 4, write: 8, fix: 6, openings: 6, chat: 6, caption: 3};
const ROLE = `You write the words one creator says out loud to a phone camera in short videos about real business stories. The listeners are Americans aged 18 to 27 with no business training. They are scrolling and owe the video nothing. Everything you write is heard once, at speed, and cannot be re-read. Facts come only from the fact sheet you are given.`;
let pinned: string | null = MODEL;
/** One id for "which prompts, checks and profile wrote this". */
const ENGINE = (() => {
  const h = createHash('sha256');
  for (const f of [path.join(here, 'engine.ts'), path.join(here, 'checks.ts'), nicheFile]) h.update(existsSync(f) ? readFileSync(f) : '');
  return h.digest('hex').slice(0, 10);
})();

/** Ask Claude through the CLI and return its reply as text. Every call is written to calls.jsonl beside the script it was for. */
function askClaude(stage: Stage, prompt: string, o: {web?: boolean; id?: string} = {}): Promise<string> {
  const attempt = (model: string | null): Promise<string> =>
    new Promise((resolve, reject) => {
      const args = ['-p', '--output-format', 'json', '--effort', EFFORT[stage], '--tools', o.web ? 'WebSearch,WebFetch' : '', '--strict-mcp-config', '--disable-slash-commands', '--no-session-persistence'];
      if (model) args.push('--model', model);
      if (o.web) args.push('--allowedTools', 'WebSearch,WebFetch'); // the research call keeps the tool's own system prompt
      else args.push('--system-prompt', ROLE);
      const started = Date.now();
      const child = spawn('claude', args, {cwd: dir, env: process.env});
      let out = '', err = '';
      const timer = setTimeout(() => child.kill(), MINUTES[stage] * 60_000);
      child.stdout.on('data', (c) => (out += c));
      child.stderr.on('data', (c) => (err += c));
      child.on('error', (e) => (clearTimeout(timer), reject(new Error(`Could not run the claude CLI: ${e.message}`))));
      child.on('close', (code) => {
        clearTimeout(timer);
        let envelope: any = null;
        try { envelope = JSON.parse(out); } catch { /* not the CLI's JSON wrapper */ }
        const text = typeof envelope?.result === 'string' ? envelope.result : '';
        const failed = code !== 0 || !envelope || envelope.is_error === true;
        try {
          const folder = o.id ? path.join(dir, o.id) : dir;
          if (existsSync(folder)) appendFileSync(path.join(folder, 'calls.jsonl'), JSON.stringify({at: Date.now(), stage, engine: ENGINE, model: Object.keys(envelope?.modelUsage ?? {}).join(', ') || model || 'the CLI default', effort: EFFORT[stage], ms: Date.now() - started, cost: envelope?.total_cost_usd ?? null, failed, prompt, reply: text || out.slice(-2000) || err.slice(-2000)}) + '\n');
        } catch { /* a log that cannot be written must not stop a script */ }
        if (failed && /not logged in|please run \/login/i.test(out + err)) return reject(new Error('The claude CLI is not logged in. Run `claude` once in a terminal and sign in.'));
        if (failed && model && /does not support this model|model[^.]{0,40}(not found|not available|not exist|invalid)/i.test(text + err)) return reject(Object.assign(new Error(text || err), {modelRefused: true}));
        if (failed) return reject(new Error(`Claude stopped before answering${code === null ? ' (it took too long)' : ''}. ${(text || err).slice(-300)}`.trim()));
        if (!text.trim()) return reject(new Error('Claude replied with nothing. Try again.'));
        resolve(text);
      });
      child.stdin.end(prompt);
    });
  return attempt(pinned).catch((e: Error & {modelRefused?: boolean}) => {
    if (!e.modelRefused) throw e;
    pinned = null; // the installed CLI cannot run the pinned model: use its default from here on
    return attempt(null);
  });
}

/** Ask for a JSON object and return it. */
async function askJson(stage: Stage, prompt: string, o: {web?: boolean; id?: string} = {}): Promise<any> {
  const out = await askClaude(stage, prompt, o);
  const a = out.indexOf('{'), b = out.lastIndexOf('}');
  if (a < 0 || b < a) throw new Error('Claude replied without the expected data. Try again.');
  try {
    return JSON.parse(out.slice(a, b + 1));
  } catch {
    throw new Error('Claude replied with data that could not be read. Try again.');
  }
}

/* ---------- your pace ---------- */

let paceAt = 0, paceNow = 140;
/** Words a minute in your own finished cuts, from runs/, or 140 until there are three of them. */
export function pace(): number {
  if (Date.now() - paceAt < 300_000) return paceNow;
  const cuts: {words: unknown[]; durationMs: number}[] = [];
  try {
    for (const d of readdirSync(path.join(root, 'runs'))) {
      const f = path.join(root, 'runs', d, 'cut.json');
      if (!existsSync(f)) continue;
      try { const c = JSON.parse(readFileSync(f, 'utf8')); cuts.push({words: c.words, durationMs: c.durationMs}); } catch { /* a cut that cannot be read is skipped */ }
    }
  } catch { /* no runs yet */ }
  paceAt = Date.now();
  return (paceNow = measuredPace(cuts, 140));
}

/* ---------- what every writing prompt shares ---------- */

const VOICE = `How this is told.

One person is telling one friend about something a company did. The friend is sharp, has never heard of this company, and will pick their phone back up the moment it starts to sound like a report. Write what the creator would say to that friend. Where nothing below covers a choice, that picture decides it.

It is talk, so it sounds like talk. Contractions. "You". Lines that start with "So" or "But" or "And". A fragment where a person would use one. A line is one breath. Lines join the way the facts join: "so" or "because" where one thing caused the next, "but" where something went against what was expected, "and" where the fact sheet only gives the order. The set-up is in the past tense, and it moves to the present when things start going wrong, the way people do when they reach the good part. A person or a company is named once and is he, she, they or it after that.

Every word is one the creator would say out loud to that friend. A word that lives only in print, such as "would-be", "prospective", "subsequently", "prior to" or "approximately", means the line was written and not said, and it is said again the plain way, in the creator's own short words. A role is said as what that somebody did, in a sentence with a plain subject such as "somebody else", "another company" or "they". A subject is never a stacked phrase such as "the people about to buy in". A business term the friend may not know, such as "penny stock", is said as the plain literal thing it is, in passing, without stopping to define it: shares that "cost a few cents", never a cute stand-in such as "pocket change". The plain word is always better than the clever one. One adjective at most sits in front of a noun, and never two joined by a comma: "a huge mining company", not "a big, established mining company". Wording is never lifted from the fact sheet, which is written, not said.

A question the script asks is answered by the next line with the plain fact, said flat. It is never answered with a quip, a slogan or a line built to be quoted, such as "You bring your own." If a line sounds like the punchline of an advert or a sitcom, it is cut and the fact is said instead. The dry reaction lines are small and throwaway; they are never the answer to anything.

The facts are the funny part. The creator says the ridiculous thing in plain words, with its key word last, and trusts it. They never tell the friend how to feel. After a fact that earns it they add one dry line of eight words or fewer with no fact in it, and the most ridiculous fact always gets one. The bigger the thing, the smaller the comment. Often the best version of that line is the company's own words, quoted exactly from the fact sheet, with a few flat words after them or nothing. Two numbers that do not belong together are said back to back, each ending its own line. One plain word from early on can come back once, at the reveal, meaning something else. Hard lines are aimed at whoever had the power. Never at people who lost money. When someone died, the creator says so once, plainly, and goes on to the next fact with no comment.

The creator says only what the fact sheet says, and no more firmly than it says it. Where a thing has a technical name, they say what the person actually did. A number is said only when the listener needs it to feel the line: the size of the claim, the money, how long something went on. A count that just happens to be on the fact sheet, such as how many holes were drilled or how many people were in a meeting, sounds oddly specific out loud and is left out. A script carries three or four numbers, not one in every line. Numbers come in the units an American says without thinking: US dollars, tons, pounds, miles, feet. Where the fact sheet gives a US-dollar figure or an everyday unit for a thing, that is the one said, and the foreign currency or the trade unit (ounces of gold, hectares, tonnes) is left out. A foreign currency or unit is said only when the fact sheet gives no American version, or when the story is about that currency or unit; then it is named. Dark subjects and swearing are fine where a friend would talk that way.`;

const shape = (seconds: number, wpm: number) => `How these stories are built.

The opening is one or two sentences, about ${Math.round(wpm / 12)} words. Inside its first ${Math.round(wpm / 20)} words it stands on something the listener already knows, such as money, a product, a place or a kind of person. It starts the way a person starts a story out loud, with "This company", "This guy", "So" or the name. It gives the listener one thing to picture: a number said out loud, an object, or somebody doing something they could watch. A size word such as "huge" or "one of the biggest ever" is not a picture; the number is. Its verbs are things somebody did with their hands or their money, such as drilled, signed or shipped, not "checked" or "looked into". It leaves one specific question that it cannot answer by itself, and that the listener cannot answer by guessing from its wording. It never tells how the thing was done, and it never uses the fact the script ends on. A name the listener knows comes at once. A name they do not know waits for the second line.

Soon after the opening, something goes against what the listener was just told. A turn is a line that makes what they just believed wrong or shaky. A new place, a new date or a bigger number of the same kind is not a turn. From there on, no more than about ${Math.max(25, Math.round(budget(seconds) * 0.3))} words pass without another turn or a new question. The most ridiculous fact comes after the middle, and the lines before it build up to it. Near it, once, the creator says out loud the question the listener now has. Then they answer it as things people did, in more than one line.

It is told by cause, not by calendar. At most one line in the whole script opens on a time word such as "then", "later", "by 1996" or "in March". A date is said only if the story stops working without it. Background the listener does not need in order to feel the next line is left out.

A ${seconds}-second telling has ${REACTS[seconds] ?? REACTS[60]}. Each is eight words or fewer, comes straight after a fact that earns it, and says less than the fact deserves. A reaction is something only this story could get: it picks up a word or a thing from the fact just said. The ones that land talk about the disaster as if it were the small everyday thing the person was doing at the time: whatever they were doing when it went wrong, the reaction stays inside that world and uses its ordinary phrase for a bad result. Two or three words is enough. Canned sarcasm that fits any story is cringe and is never written: "Not bad for …", "So that went well.", "Which is a decent jump.", "That's one way to …", "I mean, …", "Good work, I guess." If nothing specific and dry comes, the fact is left alone and there is no reaction, and a script with none is fine. Never two in a row, never on a death, and never at people who lost money.

The last line is the best thing in the story that has not been said yet: one new fact, twelve words or fewer, key word last. Then it stops. The strongest last line reaches into the listener's own life: a store they have walked past, a brand they have bought, something still around today that they did not know came from this. Next best is the single strangest detail of how it was done. A last line that only finishes the paperwork, such as a name change, a resignation, a court date or "nobody was convicted", is weak however true it is, and it goes one line earlier or is left out. No recap, no verdict, no lesson, and no call to follow, like, comment or share.

Most of the fact sheet stays out. A ${seconds}-second telling holds ${HOLDS[seconds] ?? HOLDS[60]}, one or two names, and one place.`;

const subjectOf = (idea: Idea) => idea.subject || idea.title;
const knownLine = (idea: Idea) => (idea.known === true ? 'The audience knows this name.' : idea.known === false ? 'The audience has never heard of this name.' : '');
const factLine = (f: Fact) => `- ${f.id} [${f.status}${f.tells ? ', ' + f.tells : ''}] ${f.claim}${f.care ? ` (Care: ${f.care})` : ''}`;
/** The script as numbered lines, each with what it rests on, the way the writer wrote it. */
const numbered = (beats: Beat[]) =>
  beats.map((b, i) => `${i + 1}. ${b.mark === 'turn' ? '> ' : b.mark === 'opens' ? '+ ' : ''}${b.say} [${b.kind === 'reaction' ? '-' : [...b.facts, ...(b.kind === 'question' ? ['?'] : [])].join(', ') || '-'}]`).join('\n');

/** A line the creator changed by hand: what was written for them, and what they said instead. Kept in reel-agent/voice/lessons.json. */
type Lesson = {subject: string; wrote: string; said: string; at: number};
const lessonsFile = path.join(root, 'voice', 'lessons.json');
function lessons(): Lesson[] { try { return JSON.parse(readFileSync(lessonsFile, 'utf8')) as Lesson[]; } catch { return []; } }
const sameStory = (x: {subject?: string}, idea: Idea) => !!x.subject && (subjectOf(idea).toLowerCase().includes(x.subject.toLowerCase()) || x.subject.toLowerCase().includes(subjectOf(idea).toLowerCase()));
/** Remember the lines a hand edit changed. Only reworded lines count: a line added, cut or moved teaches nothing about wording. */
function learn(idea: Idea, before: Beat[], after: Beat[]) {
  if (before.length !== after.length) return;
  const changed = after.flatMap((b, i) => (b.say.trim() && before[i].say.trim() && b.say.trim() !== before[i].say.trim() ? [{subject: subjectOf(idea), wrote: before[i].say.trim(), said: b.say.trim(), at: Date.now()}] : []));
  if (!changed.length) return;
  const kept = lessons().filter((l) => !changed.some((c) => c.subject === l.subject && c.wrote === l.said)); // a line edited twice keeps only the last pair's wording
  mkdirSync(path.dirname(lessonsFile), {recursive: true});
  writeFileSync(lessonsFile, JSON.stringify([...kept, ...changed].slice(-200), null, 1));
}
/** The creator's changes to other stories, for the writer to learn the move from. Never from the same story, so no line can come back as itself. */
function changes(idea: Idea): string {
  const xs = lessons().filter((l) => !sameStory(l, idea)).sort(() => Math.random() - 0.5).slice(0, 8);
  if (!xs.length) return '';
  return `
Lines this creator changed by hand in other scripts. "Written" is what was written for them. "Said" is what they said instead.
${xs.map((x) => `- Written: "${x.wrote}"\n  Said: "${x.said}"`).join('\n')}
Work out what they did each time: what got shorter, which word got harder, what they cut, how they started. Write this script the way the "Said" lines are written, so they would not need to change it. Those lines belong to other stories and are never reused: no line here repeats five words in a row from one, and no line here is one of them with the nouns swapped. The creator does not want every script to sound like the last one.
`;
}
/** Lines that carry five words in a row from something the creator said in another script. */
function borrowed(script: Script): string[] {
  const words = (t: string) => t.toLowerCase().replace(/[^a-z0-9' ]/g, ' ').split(/\s+/).filter(Boolean);
  const runs = new Set(lessons().filter((l) => !sameStory(l, script.idea)).flatMap((l) => { const w = words(l.said); return w.slice(0, Math.max(0, w.length - 4)).map((_, i) => w.slice(i, i + 5).join(' ')); }));
  return script.beats.flatMap((b, i) => { const w = words(b.say); const hit = w.slice(0, Math.max(0, w.length - 4)).map((_, k) => w.slice(k, k + 5).join(' ')).find((r) => runs.has(r)); return hit ? [`Line ${i + 1} reuses "${hit}" from a line the creator said in another script. Say it a new way.`] : []; });
}

/** The creator telling other stories out loud, if they have put any in reel-agent/voice/. Never one about the same subject. */
function examples(idea: Idea): string {
  const folder = path.join(root, 'voice');
  if (!existsSync(folder)) return '';
  type Told = {subject?: string; seconds?: number; facts?: string; said?: string; rejected?: string; difference?: string};
  const all: Told[] = readdirSync(folder).filter((f) => f.endsWith('.json')).flatMap((f) => { try { return [JSON.parse(readFileSync(path.join(folder, f), 'utf8')) as Told]; } catch { return []; } });
  const other = all.filter((x) => x.said && x.facts && (!x.subject || !subjectOf(idea).toLowerCase().includes(x.subject.toLowerCase())));
  const xs = other.sort(() => Math.random() - 0.5).slice(0, 2);
  if (!xs.length) return '';
  return `
This is the creator telling other stories out loud, each with the facts they started from. They are here for how this person talks: how blunt, how long a line runs, where they stop on a fact, what they find funny. The stories, the jokes and the phrases belong to those videos. This one gets its own.
${xs.map((x) => `<told seconds="${x.seconds ?? 60}">\n<facts>\n${x.facts}\n</facts>\n${x.rejected ? `<turned_down>\n${x.rejected}\n</turned_down>\n` : ''}<said>\n${x.said}\n</said>\n${x.difference ? `<difference>\n${x.difference}\n</difference>\n` : ''}</told>`).join('\n')}
`;
}

/* ---------- ideas ---------- */

const IDEA_SHAPE = `{"title":"short name for the creator's list. The writer never sees it","subject":"the company or person, name only","where":"country and year or years, e.g. UK, 1992","kind":"bad decision | scam","engine":"one engine name from the list","seconds":30 | 60 | 90,"known":true | false,"pitch":"one sentence, the way you would sell it to a friend","absurd":"the one detail a friend would repeat to someone else","doer":"who did it: a name, or a role if you are not sure of the name","anchor":"what an American aged 18 to 27 already knows that this story stands on","send":"who would send this to whom, in a few words","risk":"anything about real people that needs care: a death, an acquittal, an accusation never proven. Or empty"}`;

function ideasPrompt(count: number, keep: Idea[], seen: Seen[], note: string) {
  return `You suggest reel ideas for a creator. Their niche profile:

${niche()}

Story engines (name: the question the story answers):
${ENGINES.map(([n, q]) => `- ${n}: ${q}`).join('\n')}

Suggest ${count} new video idea${count === 1 ? '' : 's'}.

Rules:
- Each is a real, documented story that fits the niche. Judge the story, not its category. It needs one detail a friend would repeat, somebody who did something, and something this audience can already picture.
- Keep the profile's mix of brands people recognise and companies nobody has heard of. Set "known" honestly: would most Americans aged 18 to 27 recognise the name?
- For a scam, the method has to be bold enough to enjoy. If the people who lost were ordinary people the audience would feel for, say so in "risk".
- Never build an idea on a famous anecdote that is disputed or false (Ford "faster horses", Blockbuster "laughed at Netflix", Kodak "buried the digital camera" and the like) unless the idea is the "Myth vs reality" engine.
- The ${count === 1 ? 'idea must differ' : 'ideas must differ from each other'} in company, era, country and engine as far as the niche allows.
- Use an engine only if the story really has what it needs (no "Rivalry" without a rival).
- Pick seconds by how much has to be told: 30 for one decision and one consequence, 60 for about five events, 90 when how it worked has to be explained.
- Everything here is from memory and will be checked. Do not write an opening line or a last line. Those are written after research.
${keep.length ? `- These ideas stay on screen, so do not overlap with them: ${keep.map((i) => `${i.title} (${i.engine})`).join('; ')}.\n` : ''}${seen.length ? `- Already shown to the creator, never suggest again: ${seen.map((s) => s.title).join('; ')}.\n` : ''}${note ? `- The creator asked for: "${note}". Follow that within the niche.\n` : ''}
Reply with only a JSON object, no prose and no code fence:
{"ideas":[${IDEA_SHAPE}]}`;
}

function cleanIdea(raw: any): Idea | null {
  const pitch = str(raw?.pitch) || str(raw?.story);
  if (!raw || !str(raw.title) || !pitch) return null;
  const seconds = [30, 60, 90].includes(raw.seconds) ? raw.seconds : 60;
  return {
    id: newId(), title: str(raw.title), where: str(raw.where), kind: str(raw.kind), engine: str(raw.engine), seconds, story: pitch,
    hook: {say: '', text: '', visual: ''}, ending: '',
    subject: str(raw.subject) || str(raw.title), known: raw.known === true, absurd: str(raw.absurd), doer: str(raw.doer), anchor: str(raw.anchor), send: str(raw.send), risk: str(raw.risk),
  };
}

/** Replace all the ideas with five new ones, replace the one with this id, or with add, put one more on the list. It answers at once; the new ideas arrive in the background. */
export function regenerate(id: string | null, note: string, add = false) {
  if (busy) throw new Error('Ideas are already being generated.');
  if (!niche().trim()) throw new Error('Write your niche first.');
  const data = loadIdeas();
  if (id && !data.ideas.some((i) => i.id === id)) throw new Error('That idea is no longer on the list.');
  const keep = add ? data.ideas : id ? data.ideas.filter((i) => i.id !== id) : [];
  const count = add || id ? 1 : 5;
  busy = add ? 'add' : id ?? 'all';
  ideasError = null;
  askJson('ideas', ideasPrompt(count, keep, data.seen, note.trim()))
    .then((reply) => {
      const fresh = (Array.isArray(reply.ideas) ? reply.ideas : []).map(cleanIdea).filter(Boolean).slice(0, count) as Idea[];
      if (fresh.length < count) throw new Error('Claude sent back too few usable ideas. Try again.');
      const now = loadIdeas();
      const gone = add ? [] : id ? now.ideas.filter((i) => i.id === id) : now.ideas;
      const seen = now.seen.map((s) => (gone.some((g) => g.title === s.title) && s.outcome === 'shown' ? {...s, outcome: 'rejected' as const} : s));
      seen.push(...fresh.map((i) => ({title: i.title, outcome: 'shown' as const})));
      const ideas = add ? [...fresh, ...now.ideas] : id ? now.ideas.map((i) => (i.id === id ? fresh[0] : i)) : fresh;
      saveIdeas({ideas, seen});
    })
    .catch((e: Error) => (ideasError = e.message))
    .finally(() => (busy = null));
}

/** Take an idea off the list. It is remembered as passed on, so it is not suggested again. A starred copy stays under Starred. */
export function removeIdea(id: string) {
  if (busy === 'all' || busy === id) throw new Error('That idea is being replaced. Try again in a moment.');
  const data = loadIdeas(), idea = data.ideas.find((i) => i.id === id);
  if (!idea) throw new Error('That idea is no longer on the list.');
  saveIdeas({ideas: data.ideas.filter((i) => i.id !== id), seen: data.seen.map((s) => (s.title === idea.title && s.outcome === 'shown' ? {...s, outcome: 'rejected' as const} : s))});
}

/* ---------- scripts ---------- */

const scriptFile = (id: string) => path.join(dir, id, 'script.json');
export const loadScript = (id: string): Script | null => (existsSync(scriptFile(id)) ? JSON.parse(readFileSync(scriptFile(id), 'utf8')) : null);
const saveScript = (s: Script) => writeFileSync(scriptFile(s.id), JSON.stringify({...s, updatedAt: Date.now()}, null, 2));
const writing = new Set<string>();

// Stars live in their own file, so a script being written in the background cannot overwrite one.
const starredFile = path.join(dir, 'starred.json');
const starred = (): string[] => (existsSync(starredFile) ? JSON.parse(readFileSync(starredFile, 'utf8')) : []);
/** Star a script to find it again later, or take the star off. */
export function star(id: string, on: boolean) {
  const rest = starred().filter((s) => s !== id);
  writeFileSync(starredFile, JSON.stringify(on ? [...rest, id] : rest, null, 2));
}

/** Delete a script. Its folder is moved to scripts/.trash rather than erased, so it can be put back by hand. */
export function removeScript(id: string) {
  if (writing.has(id)) throw new Error('This script is being written. Delete it when that has finished.');
  const trash = path.join(dir, '.trash');
  mkdirSync(trash, {recursive: true});
  renameSync(path.join(dir, id), path.join(trash, `${id}-${newId()}`));
  star(id, false);
}

/** The checks for a script, the ones that block filming first, then the questions about the telling, then what passed. */
const checksFor = (s: Script): Check[] => {
  const all = check(s, pace());
  return [...all.filter((c) => !c.ok && c.level === 'fail'), ...all.filter((c) => !c.ok && c.level === 'hint'), ...all.filter((c) => c.ok)];
};

export const scriptView = (id: string) => {
  const s = loadScript(id);
  if (!s) return s;
  const checks = s.beats.length ? checksFor(s) : [], words = wordCount(s.beats);
  return {...s, starred: starred().includes(id), live: writing.has(id), words, checks, pace: pace(), spokenSeconds: Math.round((words * 60) / pace()), fails: failing(checks).length};
};
export const listScripts = (stars = starred()) =>
  readdirSync(dir, {withFileTypes: true})
    .filter((d) => d.isDirectory() && existsSync(scriptFile(d.name)))
    .map((d) => loadScript(d.name)!)
    .map((s) => ({id: s.id, title: s.idea.title, where: s.idea.where, seconds: s.idea.seconds, status: s.status, live: writing.has(s.id), starred: stars.includes(s.id), createdAt: s.createdAt}))
    .sort((a, b) => b.createdAt - a.createdAt);

// A script left "writing" by a server that has since stopped did not finish.
for (const s of listScripts()) if (s.status === 'writing') saveScript({...loadScript(s.id)!, status: loadScript(s.id)!.beats.length ? 'ready' : 'failed', doing: undefined, error: 'The app was stopped while this script was being written.'});

/* ---------- research ---------- */

const researchPrompt = (idea: Idea) => `Research this business story on the web so a short spoken reel can be written from checked facts only.

Subject: ${subjectOf(idea)} (${idea.where})
Kind of story: ${idea.engine}. ${question(idea.engine)}
The pitch, written from memory and possibly wrong: ${idea.story}
${idea.absurd ? `The detail the pitch leans on, also from memory: ${idea.absurd}\n` : ''}
Do this:
1. Search for the story. Prefer primary sources (court records, filings, company statements, newspaper reports from the time) and established outlets. Wikipedia is a way to find leads, not a source.
2. Check every claim in the pitch. Correct each number, date and name, and say so if a claim is a myth or disputed.
3. Collect 12 to 20 facts, one claim per fact. If a sentence needs "and", make it two facts. Collect them by what they do in the telling, not by date:
   - who: the company, and the one or two people who did something, each in words a stranger would understand.
   - claim: what they said or promised, in their own numbers.
   - how: how the scheme or the decision actually worked, as things people did. Several facts if the sources allow.
   - outcome: how it ended.
   - after: what happened to the people responsible, with the exact legal result.
   - detail: the two or three most ridiculous true details, however small.
   - today: what an American aged 18 to 27 would recognise that is still around because of this: the brands the company owns now, the store it became, the product still on shelves, the rule named after it. Look this up; it is often the best last line and is rarely in the old accounts.
   Give a date only where the order of events matters, and then say plainly which came first.
4. Numbers: put the unit and the currency inside the claim. For money that is not in US dollars, add a separate fact giving a US-dollar figure for the time, if a reliable source gives one. For the single biggest number, add one comparison an American with no business training would grasp, if a reliable source gives one. Do not work out either yourself.
5. Real people: put the legal position inside the claim itself (charged, convicted, acquitted, sued, never charged, blamed by others but not proven). If the sources do not establish who did something, the claim says so.
6. Their own words: collect one or two short quotes that are funny or damning. Exact words, with who said it, where and when.

Mark every fact:
- "verified": a primary source says it, or two or more independent reliable sources agree.
- "attributed": only one person or one side says it. Start the claim with who says so.
- "unverified": you could not confirm it. Include it only if the story is often told with it, so the writer knows to avoid it.
Never invent a quote.

For any fact about a death, an injury, an acquittal or an accusation never proven, add "care": one sentence on what a script must not imply. Add "careWords": two to four plain words a line about it would contain.

Reply with only a JSON object, no prose and no code fence:
{"facts":[{"id":"f1","claim":"one checkable sentence, one claim","tells":"who | claim | how | outcome | after | detail","source":"name of the source","url":"https://...","status":"verified","care":"","careWords":[]}],"subject":"the company or person, name only","known":true | false (would most Americans aged 18 to 27 recognise that name?),"corrections":"what in the pitch turned out wrong, or empty"}`;

/** For a fact sheet made before facts were sorted: say what each fact does in the telling, and where care is needed. No web, nothing new stated. */
const sortPrompt = (idea: Idea, facts: Fact[]) => `A fact sheet for a short spoken reel was researched earlier. Sort it. Do not change, add or drop any fact.

Subject: ${subjectOf(idea)} (${idea.where})

${facts.map((f) => `- ${f.id} [${f.status}] ${f.claim}`).join('\n')}

For each fact give "tells", what it does in the telling:
- who: the company or the people who did something.
- claim: what they said or promised.
- how: how the scheme or the decision actually worked.
- outcome: how it ended, or the moment it was found out.
- after: what happened to the people responsible.
- detail: a small, ridiculous, true detail.

For any fact about a death, an injury, an acquittal or an accusation never proven, add "care": one sentence on what a script must not imply, judged only from this sheet. Add "careWords": two to four plain words a line about it would contain. Otherwise leave both empty.

Reply with only a JSON object, no prose and no code fence:
{"facts":[{"id":"f1","tells":"who | claim | how | outcome | after | detail","care":"","careWords":[]}],"subject":"the company or person, name only","known":true | false (would most Americans aged 18 to 27 recognise that name?)}`;

const TELLS = ['who', 'claim', 'how', 'outcome', 'after', 'detail'];
function sorted(f: any): Pick<Fact, 'tells' | 'care' | 'careWords'> {
  const out: Pick<Fact, 'tells' | 'care' | 'careWords'> = {};
  if (TELLS.includes(str(f?.tells))) out.tells = str(f.tells) as Fact['tells'];
  if (str(f?.care)) out.care = str(f.care);
  const words = (Array.isArray(f?.careWords) ? f.careWords : []).map(str).filter(Boolean).slice(0, 6);
  if (words.length) out.careWords = words;
  return out;
}

/* ---------- writing ---------- */

type WriteOptions = {gives: Gives; wpm: number; examples: string; sentBack: string[]; turnedDown?: {opening: string; lastLine: string; note: string}};

const writePrompt = (idea: Idea, facts: Fact[], corrections: string, o: WriteOptions) => `Write what this creator will say in a ${idea.seconds}-second reel. Their niche profile:

${niche()}

The profile's example sentences are there to show a rule. Their wording and their facts are not for use in this script.

Subject: ${subjectOf(idea)} (${idea.where})
Kind of story: ${idea.engine}. ${question(idea.engine)}
${knownLine(idea)}
${corrections ? `Research corrected the pitch: ${corrections}\n` : ''}
Fact sheet. These are the only facts you may state:
${facts.map(factLine).join('\n')}

${shape(idea.seconds, o.wpm)}

${VOICE}
${o.examples}${o.sentBack.length ? `\nWhat this creator has sent back before, in their own words:\n${o.sentBack.map((x) => `- "${x}"`).join('\n')}\n` : ''}
${o.turnedDown ? `The creator turned down a telling that opened "${o.turnedDown.opening}" and ended "${o.turnedDown.lastLine}"${o.turnedDown.note ? `, saying: "${o.turnedDown.note}"` : ''}. Tell it another way, in new words.\n\n` : ''}This script's opening gives ${GIVES[o.gives]}.

Length: about ${budget(idea.seconds)} words, within 10%. Count only the words that are said, and for a reaction only its first wording. No sentence runs past fourteen words: a longer one becomes two.
Facts: every number, date, name and event comes from the fact sheet, and a line cites every fact it takes anything from. Leave "unverified" facts out, and do not hint at one. Use an "attributed" fact only with who says so. A quote is word for word from the fact sheet. A number is said as a person would say it out loud.

Reply as plain text in exactly this form:

PLAN
opening gives: ${o.gives}
question it leaves: (in the listener's words)
most ridiculous fact: (one fact id)
last line rests on: (one fact id that the opening does not use)
left out: (fact ids you chose not to use, and why, in a few words)
OTHER PLANS
- (one sentence each: how this story would go under the two other kinds of opening)
SCRIPT
(One line per breath, in order, with nothing else in this block. Line 1 is the whole opening: if the opening is two sentences, both go on line 1. End every line with the fact ids it rests on, in square brackets, like [f2, f5]. A reaction ends with [-]. The listener's question ends with [?], or like [f4 ?] if it needs a fact. Start a line with > where it goes against what was just said, and with + where it opens a new question. Where a reaction goes, give two or three wordings, each on its own line starting with ~. The first is the one you would say.)`;

const fixPrompt = (s: Script, wpm: number, must: string[], look: string[]) => `A reel script was written for this creator and then checked by code. Deal with what the checks found, changing as few lines as you can.

Subject: ${subjectOf(s.idea)} (${s.idea.where}), a ${s.idea.seconds}-second reel of about ${budget(s.idea.seconds)} words. ${knownLine(s.idea)}

Fact sheet. These are the only facts the script may state:
${s.facts.map(factLine).join('\n')}

The script as numbered lines. Each ends with the facts it rests on; [-] is a reaction and ? marks the listener's question. A line starting > is a turn and + opens a question:
${numbered(s.beats)}
${s.plan ? `\nThe plan it was written to: the opening gives ${GIVES[s.plan.gives]}. The question it leaves: ${s.plan.question} It builds to ${s.plan.worst || 'no named fact'} and ends on ${s.plan.lastFact || 'no named fact'}.\n` : ''}
First read every line against the facts it cites, one line at a time. A line that states something its facts do not say, says it more firmly than they do, or leans on a fact it does not cite, is an accuracy problem even if nothing below names it. Fix it by cutting or rewording the line, or by citing the fact it really rests on if that fact may be used.

${must.length ? `These are about accuracy and must be fixed:\n${must.map((x) => `- ${x}`).join('\n')}\n\n` : ''}${look.length ? `These are questions about the telling. A check can be wrong. Fix the ones that are real, and leave a line alone where it is right as it is:\n${look.map((x) => `- ${x}`).join('\n')}\n\n` : ''}${shape(s.idea.seconds, wpm)}

${VOICE}

Rules:
- Return only the lines you changed. Every other line stays exactly as it is and is not sent back.
- You may reword a line, cut it, or add a line after another. If a change breaks the line that follows, change that line too.
- Any number, date, name or event comes from the fact sheet, and the line cites every fact it takes anything from. Leave "unverified" facts out. Use an "attributed" fact only with who says so. Never say more than the fact says, or say it more firmly.
- A reaction line has no fact, no number and no name in it, and is eight words or fewer.
- Do not undo the plan: the opening still gives away only what it gives now, and the last line is still one new fact.

Reply with only a JSON object, no prose and no code fence:
{"edits":[{"line":6,"say":"the new line","facts":["f8"],"kind":"fact | reaction | question"},{"line":9,"cut":true},{"after":4,"say":"a new line","facts":[],"kind":"reaction"}]}`;

function cleanBeats(raw: any, facts: Fact[]): Beat[] {
  const ids = new Set(facts.map((f) => f.id));
  const beats = (Array.isArray(raw?.beats) ? raw.beats : [])
    .map((b: any) => {
      const beat: Beat = {say: str(b?.say), text: str(b?.text), visual: str(b?.visual), facts: (Array.isArray(b?.facts) ? b.facts : []).filter((f: unknown) => typeof f === 'string' && ids.has(f))};
      if (b?.kind === 'fact' || b?.kind === 'reaction' || b?.kind === 'question') beat.kind = b.kind;
      if (b?.mark === 'turn' || b?.mark === 'opens') beat.mark = b.mark;
      const options = (Array.isArray(b?.options) ? b.options : []).map(str).filter(Boolean);
      if (options.length > 1 && options.includes(beat.say)) beat.options = options;
      return beat;
    })
    .filter((b: Beat) => b.say);
  if (beats.length < 3) throw new Error('Claude sent back a script that was too short to use. Try again.');
  return beats;
}

const notOk = (cs: Check[]) => cs.filter((c) => !c.ok);
/** Send the script back once: every line is read against its facts, and what the checks found is dealt with. The result is kept unless it checks out worse. */
async function fix(script: Script): Promise<Script> {
  const before = check(script, pace());
  const must = failing(before).map((c) => c.detail), look = [...notOk(before).filter((c) => c.level === 'hint').map((c) => c.detail), ...borrowed(script)];
  try {
    const r = await askJson('fix', fixPrompt(script, pace(), must, look), {id: script.id});
    const edits: EditOp[] = Array.isArray(r.edits) ? r.edits : [];
    if (!edits.length) return script;
    const beats = applyEdits(script.beats, edits, new Set(script.facts.map((f) => f.id)));
    if (beats.length < 3) return script;
    const after = check({...script, beats}, pace());
    // The fix is kept unless the checks say it made something worse. It was asked to touch as little as it could.
    const worse = failing(after).length > failing(before).length || notOk(after).length > notOk(before).length;
    return worse ? script : {...script, beats};
  } catch {
    return script; // the first telling stands
  }
}

/* ---------- openings ---------- */

const openingsPrompt = (s: Script, wpm: number, refused: string[]) => `A reel script is written. The creator will film three openings for it one after another, then the rest once, and post all three to see which opening keeps viewers. Write the two other openings, and the on-screen text for every line.

Subject: ${subjectOf(s.idea)} (${s.idea.where}). ${knownLine(s.idea)}

The script, with the facts each line rests on:
${s.beats.map((b, i) => `${i + 1}. ${b.say} [${b.facts.join(', ') || '-'}]`).join('\n')}

Line 1 is the opening as written. ${s.plan ? `It gives ${GIVES[s.plan.gives]}. The question it leaves: ${s.plan.question}${s.plan.lastFact ? `\nThe last line rests on ${s.plan.lastFact}.` : ''}` : 'Say which of the three kinds below it is, as "first".'}

Facts you may use:
${s.facts.filter((f) => f.status !== 'unverified').map(factLine).join('\n')}

The two other openings:
- An opening is one or two sentences, about ${Math.round(wpm / 12)} words. The three must differ in what they give away, not in wording. There are three kinds. hint: ${GIVES.hint}. outcome: ${GIVES.outcome}. nothing: ${GIVES.nothing}. Write the two kinds that line 1 is not.
- No opening tells how it was done. No opening uses the fact the last line rests on.
- Inside its first ${Math.round(wpm / 20)} words each opening stands on something the listener already knows. ${s.idea.known === true ? 'Say the name in the first few words.' : s.idea.known === false ? 'Leave the name for line 2.' : 'A name the listener would not know waits for line 2.'}
- Each opening gives one thing to picture: a number said out loud, an object, or somebody doing something. Every word in it is one a person says out loud to a friend, and no role is a label such as "would-be partner".
- For each, write the question it leaves. If the opening alone answers that question, it is not an opening.
- The body is filmed once, so line 2 onward must follow each opening exactly as written. After writing an opening, read down the script. Where a later line now tells the listener, as news, something this opening has already said, name the exact words to cut from that line ("cut"). A cut is one or more whole sentences, never part of a sentence, so what is left still reads. It is made in the edit and needs no new filming. Later lines cannot be reworded, so if an opening would need a later line reworded, write a different opening of the same kind. Cut as little as you can, and nothing at all if the script still reads well.
- Every number, date and name comes from the fact sheet, and each opening lists the fact ids it rests on. Use an "attributed" fact only with who says so.
${refused.length ? `\nThese were written before and could not be used. Do not write them again:\n${refused.map((x) => `- ${x}`).join('\n')}\n` : ''}
On-screen text, for every line and for each opening:
- 2 to 5 words, or empty. It shows what that line says, never what a later line is going to say.
- A number on screen is the number the line says, with its currency.
- Nothing on screen over a line about a death.
- "visual" is what should be on screen. Never a real person's face over a line about something they were not found to have done.

${VOICE}

Reply with only a JSON object, no prose and no code fence:
{${s.plan ? '' : '"first":"hint | outcome | nothing",'}"openings":[{"gives":"hint | outcome | nothing","say":"the opening","facts":["f1"],"question":"the question it leaves","text":"on-screen text","patches":[{"line":4,"cut":"exact words to remove"}]}],"screen":[{"line":1,"text":"","visual":""}]}`;

/** Write the other openings for a finished script, and its on-screen text. Each opening is checked as a whole script before it is kept. */
async function writeOpenings(script: Script): Promise<Pick<Script, 'hookType' | 'altHooks' | 'beats' | 'refused'>> {
  const ids = new Set(script.facts.map((f) => f.id));
  const base = failing(check(script, pace())).length;
  const refused: string[] = [];
  let altHooks: AltHook[] = [], first: Gives | undefined = script.plan?.gives, beats = script.beats;
  for (let round = 0; round < 2 && altHooks.length < 2; round++) {
    const r = await askJson('openings', openingsPrompt({...script, beats}, pace(), refused), {id: script.id});
    if (!first) first = KINDS.find((k) => k === str(r.first).toLowerCase());
    // On-screen text fills in where a line has none, so the creator's own are never overwritten.
    if (round === 0) for (const x of Array.isArray(r.screen) ? r.screen : []) {
      const b = beats[x?.line - 1];
      if (b && !b.text && !b.visual) beats = beats.map((old, i) => (i === x.line - 1 ? {...old, text: str(x.text), visual: str(x.visual)} : old));
    }
    for (const h of Array.isArray(r.openings) ? r.openings : []) {
      const gives = KINDS.find((k) => k === str(h?.gives).toLowerCase()), say = str(h?.say);
      if (!gives || !say || gives === first || altHooks.some((x) => x.gives === gives)) continue;
      const patches: Patch[] = (Array.isArray(h?.patches) ? h.patches : []).map((p: any) => ({line: Number(p?.line), ...(str(p?.cut) ? {cut: str(p.cut)} : {}), ...(str(p?.say) ? {say: str(p.say)} : {})}));
      const opening: Opening = {gives, say, text: str(h?.text), facts: (Array.isArray(h?.facts) ? h.facts : []).filter((f: unknown) => typeof f === 'string' && ids.has(f)), question: str(h?.question), patches};
      let why = '';
      const partial = patches.find((p) => p.cut && !beats.slice(1).some((b) => wholeSentences(b.say, p.cut!)));
      if (patches.some((p) => p.say)) why = 'it needs a later line reworded, and the body is filmed once';
      else if (partial) why = `it cuts "${partial.cut}", which is not a whole sentence of a later line`;
      else try {
        const all = check({...script, beats: withOpening(beats, opening), plan: script.plan && {...script.plan, gives}}, pace()), fails = failing(all);
        const wording = all.filter((c) => !c.ok && (c.label === 'The opening gives something to picture' || (c.label === 'Said, not written' && /\bLine 1 /.test(c.detail))));
        if (fails.length > base) why = fails.map((c) => c.detail).join(' ');
        else if (wording.length) why = wording.map((c) => c.detail).join(' ');
      } catch (e) { why = (e as Error).message; }
      if (why) { refused.push(`"${say}" (${TYPE[gives]}): ${why}`); continue; }
      altHooks.push({type: TYPE[gives], say, text: opening.text, gives, facts: opening.facts, question: opening.question, patches: patches.filter((p) => p.cut)});
    }
  }
  if (!altHooks.length) throw new Error(`No other opening could be used. ${refused.join(' ')}`.trim());
  return {hookType: first ? TYPE[first] : 'original', altHooks: altHooks.slice(0, 2), beats, refused: refused.length ? refused : undefined};
}

/** Write the other openings again, or for a script made before there were any. It answers at once. */
export function openings(id: string) {
  const s = loadScript(id);
  if (!s?.beats.length) throw new Error('There is no script to write openings for yet.');
  if (writing.has(id)) throw new Error('This script is being worked on. Wait for it to finish.');
  const next: Script = {...s, status: 'writing', doing: 'hooks', error: undefined};
  saveScript(next);
  writing.add(id);
  writeOpenings(next)
    .then((h) => saveScript({...next, ...h, status: 'ready', doing: undefined}))
    .catch((e: Error) => saveScript({...next, status: 'ready', doing: undefined, error: e.message}))
    .finally(() => writing.delete(id));
}

/** Every opening to film for a script, line 1 first, each with the kind it is. Empty if there is nothing to compare. */
export function takeHooks(id: string): {type: string; say: string}[] {
  const s = loadScript(id);
  if (!s?.beats.length || !s.altHooks?.length) return [];
  return [{type: s.hookType || 'original', say: s.beats[0].say}, ...s.altHooks.map((h) => ({type: h.type, say: h.say}))];
}

/* ---------- caption ---------- */

const captionPrompt = (s: Script, problems: string[]) => `Write the Instagram caption for a reel. It will be read, not spoken.

What the reel says:
${s.beats.map((b) => b.say).join(' ')}

Verified facts. The caption states nothing that is not here, and nothing more firmly than it is put here:
${s.facts.filter((f) => f.status === 'verified').map((f) => `- ${f.claim}`).join('\n')}
${s.plan?.question ? `\nThe reel's opening leaves this question open: ${s.plan.question}\n` : ''}
Rules:
- One or two short sentences that tease the story. Do not answer the open question, and do not give away the reel's last line.
- Plain words. No hype, no emoji. No "biggest", "first", "only" or "ever" unless a fact above says it in those words.
- Nothing about anyone's death. Nothing about who was to blame unless a fact above says a court found it.
- Money says its currency.
- No call to follow, like, comment or share.
- Then a blank line and 3 to 5 hashtags a viewer of business history or scam stories would browse.
- Under 300 characters in all.
${problems.length ? `\nThe last caption was refused: ${problems.join(' ')}\n` : ''}
Reply with only a JSON object, no prose and no code fence:
{"caption":"..."}`;

/** A caption for the finished reel, written from the verified facts and checked like the script. Falls back to the title. */
export async function caption(id: string): Promise<string> {
  const s = loadScript(id);
  if (!s) return '';
  let problems: string[] = [];
  for (let round = 0; round < 2; round++) {
    try {
      const text = str((await askJson('caption', captionPrompt(s, problems), {id})).caption).slice(0, 2000);
      if (!text) continue;
      problems = check({...s, caption: text}, pace()).filter((c) => !c.ok && (c.label === 'Caption stays on the fact sheet' || (c.label === 'No call to follow, comment or share' && /caption/i.test(c.detail)))).map((c) => c.detail);
      if (!problems.length) return text;
    } catch {
      break; // the title will do
    }
  }
  return s.idea.title;
}

/* ---------- picking, writing, rewriting ---------- */

/** Start a script for an idea: research, then write. It answers at once with the script's id. */
export function pick(ideaId: string): string {
  const data = loadIdeas();
  const wasStarred = savedIdeas().some((i) => i.id === ideaId);
  const idea = data.ideas.find((i) => i.id === ideaId) ?? savedIdeas().find((i) => i.id === ideaId);
  if (!idea) throw new Error('That idea is no longer on the list.');
  let id = slug(idea.title) || newId();
  if (existsSync(path.join(dir, id))) id += '-' + newId().slice(-4);
  mkdirSync(path.join(dir, id), {recursive: true});
  const script: Script = {id, idea, status: 'writing', doing: 'research', createdAt: Date.now(), updatedAt: Date.now(), facts: [], beats: [], earlier: []};
  saveScript(script);
  // A starred idea becomes a starred script, so it stays on the Starred page.
  if (wasStarred) { starIdea(ideaId, false); star(id, true); }
  saveIdeas({ideas: data.ideas, seen: data.seen.map((s) => (s.title === idea.title ? {...s, outcome: 'picked'} : s))});
  run(script, '');
  return id;
}

/** Everything the creator has sent back, in their own words: this script's notes first, then other scripts'. */
function sentBack(script: Script): string[] {
  const said = (s: Script) => [...s.earlier.map((e) => ({at: e.at, text: e.note})), ...(s.chat ?? []).filter((m) => m.from === 'you').map((m) => ({at: m.at, text: m.text}))].filter((x) => x.text?.trim()).sort((a, b) => b.at - a.at).map((x) => x.text.trim().slice(0, 240));
  const others = listScripts().filter((x) => x.id !== script.id).flatMap((x) => said(loadScript(x.id)!).slice(0, 3));
  return [...new Set([...said(script).slice(0, 6), ...others])].slice(0, 8);
}

/** Research if there is no fact sheet yet, then write, check, fix once, and write the other openings. */
function run(script: Script, note: string, gives?: Gives) {
  writing.add(script.id);
  (async () => {
    if (!script.facts.length) {
      const r = await askJson('research', researchPrompt(script.idea), {web: true, id: script.id});
      script.facts = (Array.isArray(r.facts) ? r.facts : [])
        .map((f: any, i: number): Fact => ({id: str(f?.id) || `f${i + 1}`, claim: str(f?.claim), source: str(f?.source), url: /^https?:\/\//.test(str(f?.url)) ? str(f.url) : '', status: ['verified', 'attributed', 'unverified'].includes(f?.status) ? f.status : 'unverified', ...sorted(f)}))
        .filter((f: Fact) => f.claim);
      if (script.facts.length < 4) throw new Error('The research found too few facts to write from. Try the idea again, or pick another.');
      script.corrections = str(r.corrections);
      script.idea = {...script.idea, subject: script.idea.subject || str(r.subject) || undefined, known: script.idea.known ?? (typeof r.known === 'boolean' ? r.known : undefined)};
      script.doing = 'write';
      saveScript(script);
    } else if (!script.facts.some((f) => f.tells)) {
      // A fact sheet from before facts were sorted. Sorting it lets the plan hold back the right ones. If it cannot be done, write anyway.
      const r = await askJson('sort', sortPrompt(script.idea, script.facts), {id: script.id}).catch(() => null);
      if (r) {
        const by = new Map<string, any>((Array.isArray(r.facts) ? r.facts : []).map((f: any) => [str(f?.id), f]));
        script.facts = script.facts.map((f) => ({...f, ...sorted(by.get(f.id))}));
        script.idea = {...script.idea, subject: script.idea.subject || str(r.subject) || undefined, known: script.idea.known ?? (typeof r.known === 'boolean' ? r.known : undefined)};
        saveScript(script);
      }
    }
    const previous = script.beats.length ? script.beats : null;
    const tried = script.tried ?? [];
    const kind = gives ?? (previous ? KINDS.find((k) => !tried.includes(k)) ?? KINDS[(KINDS.indexOf(tried[tried.length - 1]) + 1) % KINDS.length] : 'hint');
    const options: WriteOptions = {gives: kind, wpm: pace(), examples: examples(script.idea) + changes(script.idea), sentBack: sentBack(script).filter((x) => x !== note), turnedDown: previous ? {opening: previous[0].say, lastLine: previous[previous.length - 1].say, note} : undefined};
    const ids = new Set(script.facts.map((f) => f.id));
    let parsed = parseScript(await askClaude('write', writePrompt(script.idea, script.facts, script.corrections ?? '', options), {id: script.id}), ids);
    if (parsed.beats.length < 3) parsed = parseScript(await askClaude('write', writePrompt(script.idea, script.facts, script.corrections ?? '', options), {id: script.id}), ids);
    if (parsed.beats.length < 3) throw new Error('Claude sent back a script that could not be read. Try again.');
    if (previous) script.earlier.push({at: Date.now(), note, beats: previous, plan: script.plan, hookType: script.hookType, altHooks: script.altHooks});
    script = {...script, beats: parsed.beats, plan: parsed.plan ?? {gives: kind, question: '', worst: '', lastFact: ''}, otherPlans: parsed.otherPlans || undefined, tried: [...tried.filter((k) => k !== kind), kind], engine: ENGINE, model: pinned ?? 'the CLI default', hookType: TYPE[kind], altHooks: undefined, refused: undefined, error: undefined};
    saveScript(script);
    script = await fix(script);
    // The openings belong to this telling. If they cannot be written the script is still usable, with one opening.
    script = {...script, doing: 'hooks'};
    saveScript(script);
    const hooks = await writeOpenings(script).catch((e: Error) => ({refused: [e.message]}));
    saveScript({...script, ...hooks, status: 'ready', doing: undefined});
  })()
    .catch((e: Error) => { const now = loadScript(script.id)!; saveScript({...now, status: now.beats.length ? 'ready' : 'failed', doing: undefined, error: e.message}); })
    .finally(() => writing.delete(script.id));
}

/**
 * Write the script again from the same fact sheet, or research again if that never finished.
 * With no note it moves to the next kind of opening not yet tried. The note is passed to the writer as the creator's reason.
 */
export function rewrite(id: string, note: string, gives?: Gives) {
  const s = loadScript(id);
  if (!s) throw new Error('No such script.');
  if (writing.has(id)) throw new Error('This script is already being written.');
  const next: Script = {...s, status: 'writing', doing: s.facts.length ? 'write' : 'research', error: undefined};
  saveScript(next);
  run(next, note.trim(), gives && KINDS.includes(gives) ? gives : undefined);
}

/** Save the creator's own edits to the lines. */
export function edit(id: string, beats: Beat[]) {
  const s = loadScript(id);
  if (!s) throw new Error('No such script.');
  if (writing.has(id)) throw new Error('This script is being written. Wait for it to finish.');
  const cleaned = cleanBeats({beats}, s.facts);
  learn(s.idea, s.beats, cleaned);
  saveScript({...s, beats: cleaned});
}

/** Put the previous telling back, with its plan and its openings. */
export function undo(id: string) {
  const s = loadScript(id);
  if (!s?.earlier.length) throw new Error('There is no earlier version.');
  if (writing.has(id)) throw new Error('This script is being written. Wait for it to finish.');
  const last = s.earlier[s.earlier.length - 1];
  const whole = 'altHooks' in last || 'plan' in last; // a whole earlier telling, not one line edit
  saveScript({...s, beats: last.beats, earlier: s.earlier.slice(0, -1), ...(whole ? {plan: last.plan, hookType: last.hookType, altHooks: last.altHooks} : {})});
}

/* ---------- asking for changes ---------- */

function chatPrompt(s: Script, message: string) {
  const talk = (s.chat ?? []).slice(-8);
  return `You are editing a reel script together with its creator. Their niche profile:

${niche()}

Subject: ${subjectOf(s.idea)} (${s.idea.where}), a ${s.idea.seconds}-second reel of about ${budget(s.idea.seconds)} words.

Fact sheet. These are the only facts the script may state:
${s.facts.map(factLine).join('\n')}

The script now, as numbered lines. Each ends with the facts it rests on; [-] is a reaction and ? marks the listener's question:
${numbered(s.beats)}
${talk.length ? `\nEarlier in this conversation:\n${talk.map((m) => `${m.from === 'you' ? 'Creator' : 'You'}: ${m.text}`).join('\n')}\n` : ''}
The creator now says: "${message}"

Rules:
- First decide what kind of request this is.
  - About particular lines or words: change those lines and nothing else.
  - About the script as a whole (boring, flat, too much detail, not funny, wrong order, more of a mystery, the ending): do not patch it. Set "replan" to true, say in one or two sentences what you would do differently, and return no edits. The script will be written again from the fact sheet with the creator's message as its brief.
  - A question, or a request for your opinion: answer honestly and plainly, with no edits. Do not flatter.
- Return only the lines you changed. Every other line stays exactly as it is and is not sent back.
- You may reword a line, cut it, or add a line after another. If a change breaks the line that follows, change that line too and say so.
- Any number, date, name or event you add comes from the fact sheet, with its ids. Leave "unverified" facts out, and do not hint at one. Use an "attributed" fact only with who says so.
- Never say more than the fact says, or say it more firmly. If they ask for something the fact sheet cannot support, change nothing and say what is missing.
- If they ask for a reaction or a joke on a line that has a care note, say what the note rules out and offer the next line instead.
- A reaction line has no fact, no number and no name in it, and is eight words or fewer.

${VOICE}

Reply with only a JSON object, no prose and no code fence:
{"reply":"one or two plain sentences to the creator","replan":false,"edits":[{"line":6,"say":"the new line","facts":["f8"],"kind":"fact | reaction | question"},{"line":9,"cut":true},{"after":4,"say":"a new line","facts":[],"kind":"reaction"}]}`;
}

/** The creator asks for an edit, or asks a question, in their own words. It answers at once; the reply arrives in the background. */
export function chat(id: string, message: string) {
  const s = loadScript(id);
  if (!s) throw new Error('No such script.');
  if (writing.has(id)) throw new Error('This script is being worked on. Wait for it to finish.');
  if (!s.beats.length) throw new Error('There is no script to edit yet.');
  if (!message.trim()) throw new Error('Type what you want changed.');
  const note = message.trim();
  const asked: Script = {...s, status: 'writing', doing: 'chat', error: undefined, chat: [...(s.chat ?? []), {from: 'you', text: note, at: Date.now()}]};
  saveScript(asked);
  writing.add(id);
  const said = (text: string, more: Partial<Script> = {}): Script => ({...asked, ...more, status: 'ready', doing: undefined, chat: [...asked.chat!, {from: 'rex', text, at: Date.now()}]});
  let again: Script | null = null;
  askJson('chat', chatPrompt(s, note), {id})
    .then((r) => {
      const reply = str(r.reply);
      if (r.replan === true) {
        // A complaint about the whole telling is not patched line by line: the script is written again with it as the brief.
        again = {...said(`${reply || 'That is about the whole telling, not one line.'} I am writing it again from the fact sheet with that as the brief. Undo brings this version back.`), status: 'writing', doing: 'write'};
        return saveScript(again);
      }
      const edits: EditOp[] = Array.isArray(r.edits) ? r.edits : [];
      const beats = edits.length ? applyEdits(s.beats, edits, new Set(s.facts.map((f) => f.id))) : s.beats;
      if (beats.length < 3) throw new Error('That would leave fewer than three lines.');
      const changed = JSON.stringify(beats.map((b) => b.say)) !== JSON.stringify(s.beats.map((b) => b.say));
      const fails = changed ? failing(check({...s, beats}, pace())).filter((c) => !failing(check(s, pace())).some((x) => x.label === c.label && x.detail === c.detail)) : [];
      saveScript(said(`${reply || (changed ? 'Done.' : 'I left the script as it is.')}${fails.length ? ` One thing to look at: ${fails.map((c) => c.detail).join(' ')}` : ''}`, changed ? {beats, earlier: [...s.earlier, {at: Date.now(), note, beats: s.beats}]} : {}));
    })
    .catch((e: Error) => saveScript(said(`That did not work, so the script is unchanged. ${e.message}`)))
    .finally(() => {
      writing.delete(id);
      if (again) run(again, note);
    });
}
