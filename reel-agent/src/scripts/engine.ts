import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {BUDGET, FACTS_NEEDED, THIN, applyEdits, check, failing, measuredPace, parseScript, wholeSentences, withOpening, wordCount} from './checks.ts';
import {freeImageCount} from '../pipeline/commons.ts';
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
  /** The whole story in one or two plain sentences, how it ended included. From memory, like the rest. */
  explain?: string;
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
  /** The things that happen, in order, a few words each. From memory, like the rest. */
  beats?: string[];
  /** Claude's own guesses, 1 to 10, each with a few words of why. Nothing checks them. */
  scores?: Scores;
  /** What could be shown on screen: photos, footage, documents. */
  evidence?: string;
  /** How much the story has already been told on short video, as far as Claude knows. */
  covered?: string;
  /** Free files Wikimedia Commons finds for the subject. Null when it could not be asked. */
  images?: number | null;
};
export const SCORES = ['hook', 'share', 'footage', 'fresh'] as const;
export type Scores = Record<(typeof SCORES)[number], {n: number; why: string}>;
type Seen = {title: string; outcome: 'shown' | 'rejected' | 'picked'; /** What the creator said when passing on it. */ why?: string};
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
  nothing: 'nothing away about how it ended. It says the one thing somebody did that makes no sense on its face, with the size of it, and the listener finds out the rest along with the people in the story',
};
const KINDS = Object.keys(GIVES) as Gives[];
/** The names openings are shown and counted by. Tests are counted by these names, so they stay fixed. */
const TYPE: Record<Gives, string> = {hint: 'hint', outcome: 'outcome first', nothing: 'gives nothing away'};
export const HOOK_TYPES = KINDS.map((k) => [TYPE[k], GIVES[k]] as const);
const HOLDS: Record<number, string> = {30: 'about three events and one number', 60: 'six to eight events and two or three numbers', 90: 'eight to ten events and three or four numbers'};
/** The fewest events a telling holds. Fewer than this and it is a summary. */
const EVENTS: Record<number, number> = {30: 3, 60: 6, 90: 8};
/**
 * The shortest telling the engine writes. A 30-second one is about 75 words: room for a set-up and an ending and
 * nothing in between, which reads as a summary. Ideas sized at 30 seconds are written at this length instead.
 */
const SHORTEST = 60;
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

/** What is being generated right now: "all", "add" for more ideas, "enrich" while older ideas are scored, or the id of the one idea being replaced. */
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

The facts are the funny part. The creator says the ridiculous thing in plain words, with its key word last, and trusts it. They never tell the friend how to feel. After a fact that earns it they add one dry line of eight words or fewer with no fact in it, and the most ridiculous fact always gets one. The bigger the thing, the smaller the comment. Often the best version of that line is the company's own words, quoted exactly from the fact sheet, with a few flat words after them or nothing. That only holds for words somebody said out loud, or words short and plain enough to say. Words from a filing, a contract or a press release, such as "below our actual costs to attract customers", are written language, and reading them out makes the creator sound like a document. Those are never quoted: the creator says what the company did, in their own words. No line has a phrase dropped into its middle between commas, such as "Its plan, in writing, was to". Two numbers that do not belong together are said back to back, each ending its own line. One plain word from early on can come back once, at the reveal, meaning something else. Hard lines are aimed at whoever had the power. Never at people who lost money. When someone died, the creator says so once, plainly, and goes on to the next fact with no comment.

The creator says only what the fact sheet says, and no more firmly than it says it. Where a thing has a technical name, they say what the person actually did. A number is said only when the listener needs it to feel the line: the size of the claim, the money, how long something went on. A count that just happens to be on the fact sheet, such as how many holes were drilled or how many people were in a meeting, sounds oddly specific out loud and is left out. A script carries three or four numbers, not one in every line. Every figure is written in digits, never spelled out, because the creator reads it off a screen at a glance: "$45 billion", "$4.5 billion", "62%", "6 months", "2,000 tons", "2008". Money is written with its sign in front and rounded the way a person says it, so "$4.5 billion" and not "$4.48 billion". Only the small words that are not really figures stay words: "one of them", "a couple", "half", "a tenth". Numbers come in the units an American says without thinking: US dollars, tons, pounds, miles, feet. Where the fact sheet gives a US-dollar figure or an everyday unit for a thing, that is the one said, and the foreign currency or the trade unit (ounces of gold, hectares, tonnes) is left out. A foreign currency or unit is said only when the fact sheet gives no American version, or when the story is about that currency or unit; then it is named. Dark subjects and swearing are fine where a friend would talk that way.`;

const shape = (seconds: number, wpm: number) => `How these stories are built.

It is one story, and the listener follows one somebody through it: a person where the fact sheet names the one who decided, otherwise the company, said as "they". That somebody wants something, something gets in the way, they do something about it, and it costs them. Before any line is written, the whole story is said in one sentence of that shape. Every fact line is then the next step of that sentence: it happens because of the line before it, and the line after it could not happen without it. A fact that is true, striking and on the fact sheet, but is not a step, stays out. The test for a line is to cut it: if the friend would still follow what happens next, it was never part of the story. A short script that is all story beats a full one with loose facts in it. A caveat is not a step either. Where a line needs care to stay true, the care is in its own wording, in a word or two, such as "the main business" where only part of a company was sold. What was left out of a deal, what a number does not cover, and the small print of a comparison are never listed, as a line or as the tail of one.

One thing is measured one way. If the opening says a price as a total, every later price in the script is a total, so the listener can hold them side by side. A second measure of the same thing, such as the price per share, the percent over the stock price, or where the stock last stood, belongs to another telling and stays out. Where the fact sheet has no figure in the measure this script is using, the line says what happened with no number, such as "So they asked for even more."

Things happen in it. A story is a run of events, and an event is something a named somebody did that a camera could have filmed or a filing recorded: bought, launched, promised, signed, sued, fired, shut. A ${seconds}-second telling has at least ${EVENTS[seconds] ?? EVENTS[60]} of them, and every one is a step of the one story sentence: each makes the one before it worse, or bigger, or wrong. Length comes from going further into that one chain, never from going wider. Going further means the company's own words for what it was doing, the number that shows what it cost, and the next thing they did about it. Going wider means a second thread: what happened to the mascot afterwards, who else was asked for money, where a person works now. However odd or true those are, they are another story, and one of them at the end is the worst kind of last line, because it pays off nothing the opening set up. A telling that only says they spent too much and closed is a summary, and the listener has heard that one about every company. No line is there only to say that things carried on, such as "And people are ordering." or "So they kept going.", and no line is there to move the pieces, such as "So they sold stock. Now they had the money." Every fact line brings something the listener could not have guessed, and leaves them worse off for the company than the line before. If the script comes out short of its length, steps of the chain are missing, and they are on the fact sheet. It is never filled out with comment or with facts from beside the story.

It is told, not reported. "According to", "one report said" and "reportedly" are how the news talks. A fact that can only be said that way is left out. A fact one person in the story claims is said as that person saying it.

The opening is one or two sentences, about ${Math.round(wpm / 12)} words. Inside its first ${Math.round(wpm / 20)} words it stands on something the listener already knows, such as money, a product, a place or a kind of person. It starts the way a person starts a story out loud, with "This company", "This guy", "So" or the name. It gives the listener one thing to picture: a number said out loud, an object, or somebody doing something they could watch. A size word such as "huge" or "one of the biggest ever" is not a picture; the number is. Its verbs are things somebody did with their hands or their money, such as drilled, signed or shipped, not "checked" or "looked into". It leaves one specific question that it cannot answer by itself, and that the listener cannot answer by guessing from its wording. It never tells how the thing was done, and it never uses the fact the script ends on.

An opening is a hook only if it holds two things that should not go together, in the plainest words: a huge sum and somebody saying no to it, a famous name and the thing it should never have done, a promise and what was really there. Said alone to a stranger, it gets "wait, what?" back. The surprise is in the first sentence. A scene is not a hook: somebody walking into a meeting, a place, a date, or a set-up whose surprise comes later gives a scrolling listener nothing to stay for, and they are gone before line 2. A name the listener knows comes at once. A name they do not know waits for the second line.

The story runs on four moves. Uncertainty is what keeps somebody watching: they stay for as long as they do not know how it comes out, and they leave the moment they think they do. The plan names all four before any line is written.

Stakes. Inside the first two lines the listener knows who they are with, what that somebody stands to win or lose, and why it has to be decided now. It does not have to be life or death. It has to be something this listener would hate to lose themselves: money, a company they built, their name. Until the listener knows what is at risk, nothing that happens matters to them.

The big question. The opening leaves one question the listener cannot answer, and it stays open until the last line or the one before it. Everything between is the listener waiting to find out. It is never answered early, and no line lets the listener work the answer out.

The head fake. Once, before the last third, the lines lead the listener to expect one thing, and the next line shows that the other thing happened. The lines before it are there to build the wrong guess, out of true facts and nothing else: nothing false is said, the listener is only allowed to assume. It is the biggest turn in the script and gets a line to itself.

The re-hook. No question closes without the next one opening. The line that answers something, or the line straight after it, hands the listener a new thing to wonder about, so there is never a moment when they know everything they wanted to know. The head fake is always followed by one. Only the last line closes a question and opens nothing.

Smaller turns sit between those moves. A turn is a line that makes what they just believed wrong or shaky. A turn is something somebody did or said. A new place, a new date, a bigger number of the same kind or a statistic about the thing is not a turn. From there on, no more than about ${Math.max(25, Math.round(budget(seconds) * 0.3))} words pass without another turn or a new question. The most ridiculous fact comes after the middle, and the lines before it build up to it. Near it, once, the creator says out loud the question the listener now has. Then they answer it as things people did, in more than one line.

Nothing is left hanging. When the script brings in somebody who could end it, such as an auditor, an inspector, a reporter or a buyer who comes to look, the listener is told what that somebody concluded, in a line of its own, before the story moves on: they were fooled, they found it, or they walked away. When something falls, such as a bankruptcy, an arrest or a collapse, a line before it says what actually brought it down, as something somebody did. A fall with no cause is a missing page, and so is a check with no result. The test is to read the script as the friend and write down every "wait, so did they…?" and "so how did they get caught?". Each one is answered by a fact, and the plan names which. If the fact sheet has no answer, the line that raises the question is told so that it does not raise it, or is left out.

The trick is shown, not named. Where the script says something was faked, hidden or passed off, the next lines say what people did with their hands to do it: the sign they hung, who they paid, what they filled the room with. "Acted like it was theirs", "made it look real" and "covered it up" are summaries, and the listener has heard them about every scam. Two concrete things beat one line that sums them up.

It is told by cause, not by calendar. At most one line in the whole script opens on a time word such as "then", "later", "by 1996" or "in March". A date is said only if the story stops working without it. Background the listener does not need in order to feel the next line is left out.

A ${seconds}-second telling has ${REACTS[seconds] ?? REACTS[60]}. Each is eight words or fewer, comes straight after a fact that earns it, and says less than the fact deserves. A reaction is something only this story could get: it picks up a word or a thing from the fact just said. The ones that land talk about the disaster as if it were the small everyday thing the person was doing at the time: whatever they were doing when it went wrong, the reaction stays inside that world and uses its ordinary phrase for a bad result. Two or three words is enough. Canned sarcasm that fits any story is cringe and is never written: "Not bad for …", "So that went well.", "Which is a decent jump.", "That's one way to …", "I mean, …", "Good work, I guess." If nothing specific and dry comes, the fact is left alone and there is no reaction, and a script with none is fine. Never two in a row, never on a death, and never at people who lost money.

The last line is where the whole story was heading: what it cost them, the fact that makes the opening hurt. It is one fact the listener has not heard yet, twelve words or fewer, key word last. Then it stops. The plan picks it before any line is written, and the lines before it are there to set it up. The best last line stands its fact next to the opening's: what they turned down and what they got, what they said they had and what was there. The opening's number is many lines back by then, so the gap is said out loud as a plain fraction a person would use, such as "about a tenth of what they were offered" or "half". It is said only when both numbers are on the fact sheet, both are cited, and the sum is simple enough to do in your head. Just as strong is one that reaches into the listener's own life: a store they have walked past, a brand they have bought, something still around today that they did not know came from this. Next is somebody in the story saying, in their own quoted words, the thing the listener is thinking. A last line that only finishes the paperwork, such as a name change, a resignation, a job title, a court date or "nobody was convicted", is weak however true it is, and it goes earlier or is left out. So is a small odd detail that has nothing to do with what the opening set up. No recap, no verdict, no lesson, and no call to follow, like, comment or share.

A ${seconds}-second telling holds ${HOLDS[seconds] ?? HOLDS[60]}, one or two names, and one place. It rests on at least ${FACTS_NEEDED[seconds] ?? FACTS_NEEDED[60]} different facts. The rest of the fact sheet stays out.`;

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

const DETAIL_SHAPE = `"explain":"the whole story in one or two plain sentences: who did what, why, and how it came out. It gives the ending away and teases nothing","beats":["the things that happen, in order, a few words each, at least six"],"scores":{"hook":{"n":1 to 10,"why":"a few words"},"share":{"n":1 to 10,"why":"a few words"},"footage":{"n":1 to 10,"why":"a few words"},"fresh":{"n":1 to 10,"why":"a few words"}},"evidence":"what real material could be shown on screen: photos, news footage, adverts, court papers. A short list","covered":"how much this has already been told on short video, as far as you know, in a few words"`;
const SCORE_RULES = `- Score each idea from 1 to 10 and use the whole range. hook: how hard the one detail stops a scroll. share: how likely someone sends it to a friend. footage: how much real pictures and film of it exist. fresh: how little it has already been told on short video. Most ideas are weak somewhere, so say where. The creator picks between ideas by these numbers, and flattery makes them useless.`;
const IDEA_SHAPE = `{"title":"short name for the creator's list. The writer never sees it","subject":"the company or person, name only","where":"country and year or years, e.g. UK, 1992","kind":"bad decision | scam","engine":"one engine name from the list","seconds":60 | 90,"known":true | false,"pitch":"one sentence, the way you would sell it to a friend","absurd":"the one detail a friend would repeat to someone else","doer":"who did it: a name, or a role if you are not sure of the name","anchor":"what an American aged 18 to 27 already knows that this story stands on","send":"who would send this to whom, in a few words","risk":"anything about real people that needs care: a death, an acquittal, an accusation never proven. Or empty",${DETAIL_SHAPE}}`;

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
- Pick seconds by how much has to be told: 60 for a story of about six events, 90 when how it worked has to be explained or more than that happens. A story with fewer than six things happening in it is not an idea yet.
- Everything here is from memory and will be checked. Do not write an opening line or a last line. Those are written after research.
${SCORE_RULES}
${keep.length ? `- These ideas stay on screen, so do not overlap with them: ${keep.map((i) => `${i.title} (${i.engine})`).join('; ')}.\n` : ''}${seen.length ? `- Already shown to the creator, never suggest again: ${seen.map((s) => s.title).join('; ')}.\n` : ''}${passedOn(seen)}${note ? `- The creator asked for: "${note}". Follow that within the niche.\n` : ''}
Reply with only a JSON object, no prose and no code fence:
{"ideas":[${IDEA_SHAPE}]}`;
}

/** The reasons the creator gave for passing on ideas, newest last, for the next ideas to learn from. */
const passedOn = (seen: Seen[]) => {
  const xs = seen.filter((s) => s.why).slice(-12);
  return xs.length ? `- The creator passed on these and said why. Take the reasons as their taste: ${xs.map((s) => `${s.title} ("${s.why}")`).join('; ')}.\n` : '';
};

function cleanDetail(raw: any): Pick<Idea, 'explain' | 'beats' | 'scores' | 'evidence' | 'covered'> {
  const beats = (Array.isArray(raw?.beats) ? raw.beats : []).map(str).filter(Boolean).slice(0, 12);
  const got = SCORES.map((k) => [k, {n: Math.round(Number(raw?.scores?.[k]?.n)), why: str(raw?.scores?.[k]?.why)}] as const);
  const scores = got.every(([, v]) => v.n >= 1 && v.n <= 10) ? (Object.fromEntries(got) as Scores) : undefined;
  return {explain: str(raw?.explain) || undefined, beats: beats.length ? beats : undefined, scores, evidence: str(raw?.evidence) || undefined, covered: str(raw?.covered) || undefined};
}

/** Ask Wikimedia Commons how many free pictures it has for each idea's subject. An idea it cannot be asked about is left without a number. */
async function countImages(ideas: Idea[]) {
  // One at a time: Commons turns away several searches at once.
  for (const i of ideas) i.images = await freeImageCount(subjectOf(i)).catch(() => null);
}

function cleanIdea(raw: any): Idea | null {
  const pitch = str(raw?.pitch) || str(raw?.story);
  if (!raw || !str(raw.title) || !pitch) return null;
  const seconds = raw.seconds === 90 ? 90 : SHORTEST;
  return {
    id: newId(), title: str(raw.title), where: str(raw.where), kind: str(raw.kind), engine: str(raw.engine), seconds, story: pitch,
    hook: {say: '', text: '', visual: ''}, ending: '',
    subject: str(raw.subject) || str(raw.title), known: raw.known === true, absurd: str(raw.absurd), doer: str(raw.doer), anchor: str(raw.anchor), send: str(raw.send), risk: str(raw.risk),
    ...cleanDetail(raw),
  };
}

/** Replace all the ideas with five new ones, replace the one with this id, or with add, put one or five more on the list. It answers at once; the new ideas arrive in the background. */
export function regenerate(id: string | null, note: string, add = false, five = false) {
  if (busy) throw new Error('Ideas are already being generated.');
  if (!niche().trim()) throw new Error('Write your niche first.');
  const data = loadIdeas();
  if (id && !data.ideas.some((i) => i.id === id)) throw new Error('That idea is no longer on the list.');
  const keep = add ? data.ideas : id ? data.ideas.filter((i) => i.id !== id) : [];
  const count = id || (add && !five) ? 1 : 5;
  busy = add ? 'add' : id ?? 'all';
  ideasError = null;
  askJson('ideas', ideasPrompt(count, keep, data.seen, note.trim()))
    .then(async (reply) => {
      const fresh = (Array.isArray(reply.ideas) ? reply.ideas : []).map(cleanIdea).filter(Boolean).slice(0, count) as Idea[];
      if (fresh.length < count) throw new Error('Claude sent back too few usable ideas. Try again.');
      await countImages(fresh);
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

/** Fill in the explanation, beats, scores and evidence for ideas written before those existed. An idea that already has scores keeps them and gains only the explanation. It answers at once; the details arrive in the background. */
export function enrich() {
  if (busy) throw new Error('Ideas are already being generated.');
  const old = loadIdeas().ideas.filter((i) => !i.scores || !i.explain);
  if (!old.length) return;
  busy = 'enrich';
  ideasError = null;
  askJson('ideas', `A creator is choosing between these reel ideas. Their niche profile:

${niche()}

The ideas, written from memory and not yet checked:
${old.map((i, n) => `${n + 1}. ${subjectOf(i)} (${i.where}), ${i.seconds} seconds. ${i.story}${i.absurd ? ` The detail it leans on: ${i.absurd}` : ''}`).join('\n')}

For each idea, in the same order, add what the creator needs to choose.
${SCORE_RULES}
- Everything is from memory and will be checked later. Do not invent a detail to fill a gap.

Reply with only a JSON object, no prose and no code fence:
{"ideas":[{${DETAIL_SHAPE}}]}`)
    .then(async (reply) => {
      const details = Array.isArray(reply.ideas) ? reply.ideas : [];
      if (details.length !== old.length) throw new Error('Claude sent back details for the wrong number of ideas. Try again.');
      const filled = old.map((i, n) => { const d = cleanDetail(details[n]); return i.scores ? {...i, explain: d.explain} : {...i, ...d}; });
      await countImages(filled.filter((i) => i.images == null));
      const now = loadIdeas();
      saveIdeas({...now, ideas: now.ideas.map((i) => filled.find((f) => f.id === i.id) ?? i)});
    })
    .catch((e: Error) => (ideasError = e.message))
    .finally(() => (busy = null));
}

/** Take an idea off the list. It is remembered as passed on, with the reason if one was given, so it is not suggested again and the next ideas learn from it. A starred copy stays under Starred. */
export function removeIdea(id: string, why = '') {
  if (busy === 'all' || busy === id) throw new Error('That idea is being replaced. Try again in a moment.');
  const data = loadIdeas(), idea = data.ideas.find((i) => i.id === id);
  if (!idea) throw new Error('That idea is no longer on the list.');
  saveIdeas({ideas: data.ideas.filter((i) => i.id !== id), seen: data.seen.map((s) => (s.title === idea.title && s.outcome === 'shown' ? {...s, outcome: 'rejected' as const, ...(why.trim() ? {why: why.trim().slice(0, 200)} : {})} : s))});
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

// Where a script sits on the board. Kept in its own file for the same reason as the stars.
export const COLUMNS = ['draft', 'ready', 'filmed', 'done'] as const;
export type Column = (typeof COLUMNS)[number];
const stagesFile = path.join(dir, 'stages.json');
const stages = (): Record<string, Column> => (existsSync(stagesFile) ? JSON.parse(readFileSync(stagesFile, 'utf8')) : {});
/** Move a script to a column of the board. */
export function setStage(id: string, stage: Column | null) {
  if (stage !== null && !COLUMNS.includes(stage)) throw new Error('No such column.');
  const {[id]: _, ...rest} = stages();
  writeFileSync(stagesFile, JSON.stringify(stage ? {...rest, [id]: stage} : rest, null, 2));
}

/** Delete a script. Its folder is moved to scripts/.trash rather than erased, so it can be put back by hand. */
export function removeScript(id: string) {
  if (writing.has(id)) throw new Error('This script is being written. Delete it when that has finished.');
  const trash = path.join(dir, '.trash');
  mkdirSync(trash, {recursive: true});
  renameSync(path.join(dir, id), path.join(trash, `${id}-${newId()}`));
  star(id, false);
  setStage(id, null);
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
// Until a script is moved by hand it sits in Ready once its openings are written, and in Draft before that.
export const listScripts = (stars = starred(), at = stages()) =>
  readdirSync(dir, {withFileTypes: true})
    .filter((d) => d.isDirectory() && existsSync(scriptFile(d.name)))
    .map((d) => loadScript(d.name)!)
    .map((s) => ({id: s.id, title: s.idea.title, where: s.idea.where, seconds: s.idea.seconds, status: s.status, live: writing.has(s.id), starred: stars.includes(s.id), stage: at[s.id] ?? (s.status === 'ready' ? 'ready' : 'draft'), createdAt: s.createdAt}))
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
   - claim: what they said or promised, in their own numbers. Also what they were at their height, before it went wrong: how big, how rich or how famous, as things a listener could picture (what they bought, where they showed up, who backed them).
   - how: how the scheme or the decision actually worked, as things people did with their hands: what they put up, who they paid, what they forged. Several facts if the sources allow. A summary such as "they passed it off as theirs" is not enough by itself; find what they did to pass it off.
   - outcome: how it ended.
   - caught: what actually brought it down. Who found out, what tipped them off, and what they did about it, as things people did. This is often something small and beside the main scheme, and old accounts skip it. Look it up; a telling that goes from the trick straight to the collapse has a page missing.
   - Every close call: each time somebody could have found out before the end (an auditor, an inspector, a reporter, a regulator, a buyer who came to look), one fact for what they were shown and a second for what they concluded. If they were fooled, find their own words for it.
   - after: what happened to the people responsible, with the exact legal result.
   - detail: the two or three most ridiculous true details, however small.
   - today: what an American aged 18 to 27 would recognise that is still around because of this: the brands the company owns now, the store it became, the product still on shelves, the rule named after it. Look this up; it is often the best last line and is rarely in the old accounts.
   Give a date only where the order of events matters, and then say plainly which came first.
4. Numbers: put the unit and the currency inside the claim. For money that is not in US dollars, add a separate fact giving a US-dollar figure for the time, if a reliable source gives one. For the single biggest number, add one comparison an American with no business training would grasp, if a reliable source gives one. Do not work out either yourself. Where a deal or an offer is reported per share, give its total in dollars as well, from a source, and put the total first: a listener can compare totals and cannot compare a share price with one.
5. Real people: put the legal position inside the claim itself (charged, convicted, acquitted, sued, never charged, blamed by others but not proven). If the sources do not establish who did something, the claim says so.
6. Their own words: collect one or two short quotes that are funny or damning. Exact words, with who said it, where and when.

Mark every fact:
- "verified": a primary source says it, or two or more independent reliable sources agree.
- "attributed": only one person or one side says it. Start the claim with who says so.
- "unverified": you could not confirm it. Include it only if the story is often told with it, so the writer knows to avoid it.
Never invent a quote.

For any fact about a death, an injury, an acquittal or an accusation never proven, add "care": one sentence on what a script must not imply. Add "careWords": two to four plain words a line about it would contain.

Reply with only a JSON object, no prose and no code fence:
{"facts":[{"id":"f1","claim":"one checkable sentence, one claim","tells":"who | claim | how | outcome | caught | after | detail","source":"name of the source","url":"https://...","status":"verified","care":"","careWords":[]}],"subject":"the company or person, name only","known":true | false (would most Americans aged 18 to 27 recognise that name?),"corrections":"what in the pitch turned out wrong, or empty"}`;

/** For a fact sheet made before facts were sorted: say what each fact does in the telling, and where care is needed. No web, nothing new stated. */
const sortPrompt = (idea: Idea, facts: Fact[]) => `A fact sheet for a short spoken reel was researched earlier. Sort it. Do not change, add or drop any fact.

Subject: ${subjectOf(idea)} (${idea.where})

${facts.map((f) => `- ${f.id} [${f.status}] ${f.claim}`).join('\n')}

For each fact give "tells", what it does in the telling:
- who: the company or the people who did something.
- claim: what they said or promised.
- how: how the scheme or the decision actually worked.
- outcome: how it ended.
- caught: what actually brought it down: who found out, and how.
- after: what happened to the people responsible.
- detail: a small, ridiculous, true detail.

For any fact about a death, an injury, an acquittal or an accusation never proven, add "care": one sentence on what a script must not imply, judged only from this sheet. Add "careWords": two to four plain words a line about it would contain. Otherwise leave both empty.

Reply with only a JSON object, no prose and no code fence:
{"facts":[{"id":"f1","tells":"who | claim | how | outcome | caught | after | detail","care":"","careWords":[]}],"subject":"the company or person, name only","known":true | false (would most Americans aged 18 to 27 recognise that name?)}`;

const TELLS = ['who', 'claim', 'how', 'outcome', 'caught', 'after', 'detail'];
function sorted(f: any): Pick<Fact, 'tells' | 'care' | 'careWords'> {
  const out: Pick<Fact, 'tells' | 'care' | 'careWords'> = {};
  if (TELLS.includes(str(f?.tells))) out.tells = str(f.tells) as Fact['tells'];
  if (str(f?.care)) out.care = str(f.care);
  const words = (Array.isArray(f?.careWords) ? f.careWords : []).map(str).filter(Boolean).slice(0, 6);
  if (words.length) out.careWords = words;
  return out;
}

/* ---------- writing ---------- */

type WriteOptions = {gives: Gives; wpm: number; examples: string; sentBack: string[]; turnedDown?: {opening: string; lastLine: string; note: string}; /** What the checks said about a first telling that was too thin to keep. */ thin?: string[]};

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
${o.turnedDown ? `The creator turned down a telling that opened "${o.turnedDown.opening}" and ended "${o.turnedDown.lastLine}"${o.turnedDown.note ? `, saying: "${o.turnedDown.note}"` : ''}. Change what they complained about, and tell it in new words. A fact that was the right one to end on can still be the ending, said a new way.\n\n` : ''}${o.thin?.length ? `A first telling of this was written and refused as too thin:\n${o.thin.map((x) => `- ${x}`).join('\n')}\nTell the whole story this time. More of what happened goes in, each event on its own fact. The same few lines padded out would be refused again.\n\n` : ''}This script's opening gives ${GIVES[o.gives]}.

Length: about ${budget(idea.seconds)} words, within 10%. A telling under ${Math.round(budget(idea.seconds) * 0.8)} words is refused. Count only the words that are said, and for a reaction only its first wording. No sentence runs past fourteen words: a longer one becomes two.
Facts: every number, date, name and event comes from the fact sheet, and a line cites every fact it takes anything from. Leave "unverified" facts out, and do not hint at one. Use an "attributed" fact only when the story cannot be told without it, and then as the person in the story saying it. The hands-on detail of how a trick was done counts as that: where the only facts that show the trick are attributed, use them with a short "they say" or "the story goes", ahead of a summary that shows nothing. A quote is word for word from the fact sheet.

Reply as plain text in exactly this form:

PLAN
stakes: (who the listener is with, what they stand to lose, and why it has to be decided now)
the story: (one sentence: who wanted what, what got in the way, what they did about it, and what it cost them)
measure: (the one way size is said in this script, such as "the total price in US dollars")
events: (what happens, in the order it is told, at least ${EVENTS[idea.seconds] ?? EVENTS[60]}: a few words and one fact id each. Each is something somebody did, and each is there because of the one before it. All of them belong to the one story sentence above; none starts a second thread)
opening gives: ${o.gives}
question it leaves: (the big question, in the listener's words. It stays open until the end)
head fake: (what the listener is led to expect, then the one fact id that shows what happened instead)
re-hooks: (the new question each answer opens, in order, a few words each)
loose ends: (every question the events raise in the listener, such as "did the auditor find anything?" or "so how did they get caught?", each with the fact id of the line that answers it. One with no fact to answer it means its set-up changes or goes)
most ridiculous fact: (one fact id)
last line rests on: (one fact id that the opening does not use)
left out: (fact ids you chose not to use, and why, in a few words. A fact that is not a step of the story is left out for that reason)
OTHER PLANS
- (one sentence each: how this story would go under the two other kinds of opening)
SCRIPT
(One line per breath, in order, with nothing else in this block. Every fact line is a step of the story sentence in the plan. The head fake starts with > and the line after it starts with + or is the listener's question. Line 1 is the whole opening: if the opening is two sentences, both go on line 1. End every line with the fact ids it rests on, in square brackets, like [f2, f5]. A reaction ends with [-]. The listener's question ends with [?], or like [f4 ?] if it needs a fact. Start a line with > where it goes against what was just said, and with + where it opens a new question. Where a reaction goes, give two or three wordings, each on its own line starting with ~. The first is the one you would say.)`;

const fixPrompt = (s: Script, wpm: number, must: string[], look: string[]) => `A reel script was written for this creator and then checked by code. Deal with what the checks found, changing as few lines as you can.

Subject: ${subjectOf(s.idea)} (${s.idea.where}), a ${s.idea.seconds}-second reel of about ${budget(s.idea.seconds)} words. ${knownLine(s.idea)}

Fact sheet. These are the only facts the script may state:
${s.facts.map(factLine).join('\n')}

The script as numbered lines. Each ends with the facts it rests on; [-] is a reaction and ? marks the listener's question. A line starting > is a turn and + opens a question:
${numbered(s.beats)}
${s.plan ? `\nThe plan it was written to: the opening gives ${GIVES[s.plan.gives]}. The question it leaves: ${s.plan.question} It builds to ${s.plan.worst || 'no named fact'} and ends on ${s.plan.lastFact || 'no named fact'}.${s.plan.stakes ? `\nThe stakes: ${s.plan.stakes}` : ''}${s.plan.fake ? `\nThe head fake: ${s.plan.fakeNote || 'the listener expects one thing and gets another'} It lands on ${s.plan.fake}.` : ''}${s.plan.story ? `\nThe story it tells, in one sentence: ${s.plan.story}` : ''}${s.plan.measure ? `\nSize is said one way in it: ${s.plan.measure}.` : ''}\n` : ''}
First read every line against the facts it cites, one line at a time. A line that states something its facts do not say, says it more firmly than they do, or leans on a fact it does not cite, is an accuracy problem even if nothing below names it. Fix it by cutting or rewording the line, or by citing the fact it really rests on if that fact may be used.

Then read every fact line against the story. A line that is not a step of it, that the listener would not miss in order to follow what happens next, is cut, and nothing is put in its place. A line or a tail of a line that only lists a caveat, such as what a deal left out, is cut, and the care goes into a word or two of the line it belongs to. A line that measures a thing a second way (a price per share where the script gives totals, a percent, where a stock last stood) is cut, or said with no number.

${must.length ? `These must be fixed:\n${must.map((x) => `- ${x}`).join('\n')}\n\n` : ''}${look.length ? `These are questions about the telling. A check can be wrong. Fix the ones that are real, and leave a line alone where it is right as it is:\n${look.map((x) => `- ${x}`).join('\n')}\n\n` : ''}${shape(s.idea.seconds, wpm)}

${VOICE}

Rules:
- Return only the lines you changed. Every other line stays exactly as it is and is not sent back.
- You may reword a line, cut it, or add a line after another. If a change breaks the line that follows, change that line too.
- Any number, date, name or event comes from the fact sheet, and the line cites every fact it takes anything from. Leave "unverified" facts out. Use an "attributed" fact only with who says so. Never say more than the fact says, or say it more firmly.
- A reaction line has no fact, no number and no name in it, and is eight words or fewer.
- Do not undo the plan: the opening still gives away only what it gives now, and the last line is still one new fact.
- Do not leave it thin. After your changes the script is still at least ${Math.round(budget(s.idea.seconds) * 0.9)} words and rests on at least ${FACTS_NEEDED[s.idea.seconds] ?? FACTS_NEEDED[60]} different facts. If a cut would take it under, put the next thing that happened, from the fact sheet, where the cut line was.
- Read line 1 alone, as a stranger scrolling would hear it. If it is a scene or a set-up whose surprise comes later, reword it so the two things that should not go together are both in its first sentence.
- Read the last line. If it only finishes the paperwork, or has nothing to do with what the opening set up, replace it with the fact that pays the opening off.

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
- Each opening is a hook: it holds two things that should not go together, and the surprise is in its first sentence. A scene, a meeting, a place or a set-up whose surprise comes later is not an opening.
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

/* ---------- the words posted with the reel ---------- */

/** What goes up with a finished reel: a title (YouTube), a description (Instagram's caption, YouTube's description) and the creator's own first comment. */
export type PostCopy = {title: string; description: string; comment: string; at: number};
const copyFile = (id: string) => path.join(dir, id, 'copy.json');
/** The words already written for a script's reel, or null. */
export const savedCopy = (id: string): PostCopy | null => {
  try { return existsSync(copyFile(id)) ? JSON.parse(readFileSync(copyFile(id), 'utf8')) : null; } catch { return null; }
};

const copyPrompt = (s: Script, problems: string[]) => `Write the words posted with a reel: its title, its description and the first comment. They will be read, not spoken.

What the reel says:
${s.beats.map((b) => b.say).join(' ')}

Verified facts. Nothing below states anything that is not here, or more firmly than it is put here:
${s.facts.filter((f) => f.status === 'verified').map((f) => `- ${f.claim}`).join('\n')}
${s.plan?.question ? `\nThe reel's opening leaves this question open: ${s.plan.question}\n` : ''}
Rules for all three:
- Plain words. No hype, no emoji. No "biggest", "first", "only" or "ever" unless a fact above says it in those words.
- Nothing about anyone's death. Nothing about who was to blame unless a fact above says a court found it.
- Money says its currency.
- No call to follow, like, comment, subscribe or share.

The title is shown above the video on YouTube:
- Under 60 characters. No hashtags, no < or >, no full stop at the end.
- It names the company or person and the strange thing they did. It does not answer the open question or give away the reel's last line.

The description is the Instagram caption and the YouTube description:
- One or two short sentences that tease the story. It does not answer the open question or give away the reel's last line, and it does not repeat the title word for word.
- Then a blank line and 3 to 5 hashtags a viewer of business history or scam stories would browse.
- Under 300 characters in all.

The comment is posted by the creator under their own reel, for someone who has just watched it:
- One or two sentences, under 200 characters, no hashtags.
- It adds one verified fact the reel did not say: what happened next, or a detail that makes the story stranger. If every fact was used, it says the most surprising one again in different words.
${problems.length ? `\nThe last try was refused: ${problems.join(' ')}\n` : ''}
Reply with only a JSON object, no prose and no code fence:
{"title":"...","description":"...","comment":"..."}`;

const writingCopy = new Map<string, Promise<PostCopy>>();
/** True while the words for this script's reel are being written. */
export const copyBusy = (id: string) => writingCopy.has(id);

/**
 * The title, description and first comment for a script's reel, written from the verified facts and checked like the
 * script. They are written once and kept beside the script; `fresh` writes them again. Whatever cannot be written
 * well falls back to the script's title, or to nothing for the comment.
 */
export function postCopy(id: string, fresh = false): Promise<PostCopy> {
  const had = savedCopy(id);
  if (had && !fresh) return Promise.resolve(had);
  const going = writingCopy.get(id);
  if (going) return going;
  const s = loadScript(id);
  if (!s) return Promise.resolve({title: '', description: '', comment: '', at: Date.now()});
  const refused = (what: string, text: string) =>
    check({...s, caption: text}, pace())
      .filter((c) => !c.ok && (c.label === 'Caption stays on the fact sheet' || (c.label === 'No call to follow, comment or share' && /caption/i.test(c.detail))))
      .map((c) => c.detail.replace(/\bcaption\b/gi, what));
  const work = (async () => {
    const good: Partial<Record<'title' | 'description' | 'comment', string>> = {};
    let problems: string[] = [];
    for (let round = 0; round < 2; round++) {
      let raw: any;
      try { raw = await askJson('caption', copyPrompt(s, problems), {id}); } catch { break; /* the fallbacks will do */ }
      problems = [];
      const parts = {title: str(raw.title).replace(/[<>]/g, '').replace(/\.$/, '').slice(0, 100), description: str(raw.description ?? raw.caption).slice(0, 2000), comment: str(raw.comment).slice(0, 2000)};
      for (const [k, text] of Object.entries(parts) as ['title' | 'description' | 'comment', string][]) {
        if (!text || good[k]) continue;
        const p = refused(k, text);
        if (p.length) problems.push(...p);
        else good[k] = text;
      }
      if (good.title && good.description && good.comment) break;
    }
    const out: PostCopy = {title: good.title ?? s.idea.title, description: good.description ?? s.idea.title, comment: good.comment ?? '', at: Date.now()};
    try { writeFileSync(copyFile(id), JSON.stringify(out, null, 2)); } catch { /* the script's folder has gone: the words are still returned */ }
    return out;
  })().finally(() => writingCopy.delete(id));
  writingCopy.set(id, work);
  return work;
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
    // An idea sized at 30 seconds is written at the shortest length a story fits in.
    if (script.idea.seconds < SHORTEST) script.idea = {...script.idea, seconds: SHORTEST};
    const previous = script.beats.length ? script.beats : null;
    const tried = script.tried ?? [];
    const kind = gives ?? (previous ? KINDS.find((k) => !tried.includes(k)) ?? KINDS[(KINDS.indexOf(tried[tried.length - 1]) + 1) % KINDS.length] : 'hint');
    const options: WriteOptions = {gives: kind, wpm: pace(), examples: examples(script.idea) + changes(script.idea), sentBack: sentBack(script).filter((x) => x !== note), turnedDown: previous ? {opening: previous[0].say, lastLine: previous[previous.length - 1].say, note} : undefined};
    const ids = new Set(script.facts.map((f) => f.id));
    let parsed = parseScript(await askClaude('write', writePrompt(script.idea, script.facts, script.corrections ?? '', options), {id: script.id}), ids);
    if (parsed.beats.length < 3) parsed = parseScript(await askClaude('write', writePrompt(script.idea, script.facts, script.corrections ?? '', options), {id: script.id}), ids);
    if (parsed.beats.length < 3) throw new Error('Claude sent back a script that could not be read. Try again.');
    // A telling well under its length, or resting on too few facts, is a summary. It is written once more, with what was missing as the brief.
    const thinOf = (p: typeof parsed) => check({...script, beats: p.beats, plan: p.plan}, pace()).filter((c) => !c.ok && THIN.includes(c.label)).map((c) => c.detail);
    const thin = thinOf(parsed);
    if (thin.length) {
      const again = parseScript(await askClaude('write', writePrompt(script.idea, script.facts, script.corrections ?? '', {...options, thin}), {id: script.id}), ids);
      if (again.beats.length >= 3 && (thinOf(again).length < thin.length || (thinOf(again).length === thin.length && wordCount(again.beats) > wordCount(parsed.beats)))) parsed = again;
    }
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
