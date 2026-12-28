/**
 * Checks on a written script. They run in code, on every view, so hand edits are checked too.
 *
 * Two levels. A "fail" is about accuracy, about one of the niche profile's own bans, or about a telling too
 * thin to be the story (well short of its length, or resting on too few facts): it stops a script being
 * called ready to film. A "hint" is about how the story is told: it is a question for the creator
 * and never blocks. Every threshold here is a first guess, so tune them against your own taste.
 */
export type Tells = 'who' | 'claim' | 'how' | 'outcome' | 'caught' | 'after' | 'detail';
export type Fact = {
  id: string;
  claim: string;
  source: string;
  url: string;
  status: 'verified' | 'attributed' | 'unverified';
  /** What the fact does in the telling. Research fills it in. */
  tells?: Tells;
  /** What a line using this fact must not imply. */
  care?: string;
  /** Words that mean a line is about this fact, for example "helicopter". */
  careWords?: string[];
};
export type Line = {
  say: string;
  text: string;
  visual: string;
  facts: string[];
  kind?: 'fact' | 'reaction' | 'question';
  /** "turn": goes against what was just said. "opens": opens a new question. */
  mark?: 'turn' | 'opens' | '';
  /** Other wordings for a reaction line, for the creator to pick from. */
  options?: string[];
};
/** What an opening gives away. Tests are counted by these names, so they stay fixed. */
export type Gives = 'hint' | 'outcome' | 'nothing';
export type Plan = {gives: Gives; question: string; worst: string; lastFact: string; leftOut?: string; /** Who the listener is with, what they stand to lose, and why now. */ stakes?: string; /** The fact that shows the listener guessed wrong, and what they were led to expect. */ fake?: string; fakeNote?: string; /** The whole story in one sentence, which every line is a step of. */ story?: string; /** The one way size is said, for example "the total price in US dollars". */ measure?: string};
export type Patch = {line: number; cut?: string; say?: string; facts?: string[]};
export type Opening = {gives: Gives; say: string; text: string; facts: string[]; question: string; patches: Patch[]};
export type Checked = {idea: {seconds: number; subject?: string; known?: boolean}; facts: Pick<Fact, 'id' | 'claim' | 'status' | 'tells' | 'care' | 'careWords'>[]; beats: Line[]; plan?: Plan; caption?: string};
export type Check = {level: 'fail' | 'hint'; ok: boolean; label: string; detail: string};

/** Words to say, straight from the niche profile. */
export const BUDGET: Record<number, number> = {30: 75, 60: 140, 90: 210};
/** A telling under this share of its budget is too short to hold the story. The "Length" hint still asks about anything 10% off. */
export const SHORT_OF = 0.8;
/** Different facts a telling has to rest on before it counts as a run of events and not a summary. Your kept 60- and 90-second scripts rest on 9 to 14. */
export const FACTS_NEEDED: Record<number, number> = {30: 4, 60: 7, 90: 9};
/** The checks that say a telling is too thin. The engine writes such a telling again before it shows it. */
export const THIN = ['Long enough to tell the story', 'Enough happens'];

const count = (s: string) => (s.trim().match(/\S+/g) ?? []).length;
const sentences = (s: string) => s.split(/(?<=[.?!])["”]?\s+/).filter(Boolean);
/** Capitalised words that do not start a sentence: a rough list of the names in a line. */
const names = (s: string) => (s.replace(/(^|[.?!]["”]?\s+)[A-Z]/g, '$1_').match(/\b[A-Z][a-z]+(?:-[A-Z])?/g) ?? []).map((w) => w.toLowerCase());
const plain = (s: string) => s.toLowerCase().replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const wordCount = (beats: {say: string}[]) => beats.reduce((n, b) => n + count(b.say), 0);
/** Seconds to say it at a given pace, in words a minute. */
export const duration = (beats: {say: string}[], pace = 140) => Math.round((wordCount(beats) * 60) / pace);

/* ---------- numbers, spoken or written ---------- */
const SMALL: Record<string, number> = {zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90};
const BIG: Record<string, number> = {hundred: 1e2, thousand: 1e3, million: 1e6, billion: 1e9, trillion: 1e12};
const SHORT: Record<string, number> = {k: 1e3, m: 1e6, mm: 1e6, b: 1e9, bn: 1e9}; // "$6B", "84m": only straight after digits
/** Every number in a text as a value: "six billion", "C$6 billion", "two hundred twenty thousand", "a hundred", "40,000", "nineteen ninety-six". A bare "one" is not counted. */
export function numbersIn(text: string): number[] {
  const tokens = text.toLowerCase().replace(/(\d),(?=\d{3})/g, '$1').match(/\d+(?:\.\d+)?|[a-z]+|[,.;:!?]/g) ?? []; // punctuation ends a number
  const out: number[] = [];
  let cur: number | null = null; // the group being read: under a thousand in words, or a number in digits
  let acc: number | null = null; // thousands and millions already read, as in "two hundred twenty thousand five hundred"
  let bareOne = false, digits = false, spoken = false;
  const flush = () => { if (cur !== null || acc !== null) { const v = (acc ?? 0) + (cur ?? 0); if (!(bareOne && v === 1)) out.push(v); } cur = acc = null; bareOne = false; spoken = false; };
  let skip = 0;
  tokens.forEach((t, i) => {
    if (skip) { skip--; return; }
    const afterDigits = digits; digits = false;
    const next = tokens[i + 1] ?? '', afterHundred = cur !== null && spoken && cur >= 100 && cur % 100 === 0;
    // "four and a half billion" and "four point five billion" are one number.
    if (t === 'and' && cur !== null && next === 'a' && tokens[i + 2] === 'half') { cur += 0.5; skip = 2; bareOne = false; digits = afterDigits; }
    else if (t === 'point' && cur !== null && next in SMALL && SMALL[next] < 10) { cur += SMALL[next] / 10; skip = 1; bareOne = false; digits = afterDigits; }
    else if (/^\d/.test(t)) { flush(); cur = parseFloat(t); digits = true; }
    else if (afterDigits && t in SHORT && cur !== null) { cur *= SHORT[t]; flush(); }
    else if (t in SMALL) {
      const v = SMALL[t];
      if (cur === null) { cur = v; spoken = true; bareOne = t === 'one' && acc === null; }
      else if (!spoken) { flush(); cur = v; spoken = true; bareOne = t === 'one'; }
      else if (afterHundred) cur += v;
      else if (v < 10 && cur % 10 === 0 && cur % 100 >= 20) cur += v;
      else if (cur >= 10 && cur <= 99 && v >= 10 && acc === null) cur = cur * 100 + v; // a year said in two halves
      else { flush(); cur = v; spoken = true; bareOne = t === 'one'; }
    }
    else if (t === 'hundred' && cur !== null && cur < 100) { cur *= 100; bareOne = false; spoken = true; }
    else if (t in BIG && t !== 'hundred' && cur !== null) { acc = (acc ?? 0) + cur * BIG[t]; cur = null; bareOne = false; spoken = true; }
    else if (t === 'a' && next in BIG) { flush(); cur = 1; spoken = true; }
    else if (t === 'and' && afterHundred && next in SMALL) { /* "two hundred and twenty" */ }
    else flush();
  });
  flush();
  return out;
}
const show = (v: number) => (v >= 1e12 ? `${v / 1e12} trillion` : v >= 1e9 ? `${v / 1e9} billion` : v >= 1e6 ? `${v / 1e6} million` : String(v));
const HEDGE = /\b(about|around|roughly|nearly|almost|over|under|more than|less than|close to|something like|or so|some)\b/i;
const yearLike = (v: number) => Number.isInteger(v) && v >= 1500 && v <= 2100;
/** A number is backed if a fact has it, give or take the rounding of saying it aloud (1%), or, when the line says "about" or the like, within a tenth of it. */
const backedBy = (v: number, allowed: Set<number>, hedged: boolean) =>
  allowed.has(v) || (!yearLike(v) && [...allowed].some((a) => a > 0 && !yearLike(a) && Math.abs(v - a) / a <= (hedged ? 0.1 : 0.01)));

/* ---------- word lists. Edit freely ---------- */
/** Phrases that make a script sound machine-written or cringy. */
const STOCK: [RegExp, string][] = [
  [/^(so,? )?(that|this|it) went (well|great)\b|\bnot bad for\b|\bthat'?s one way to\b|^which is a (decent|nice|solid|pretty)\b|\b(good|nice) (work|job|one),? I guess\b|^I mean,/i, 'canned sarcasm that fits any story'],
  [/\b(it'?s|this is|that'?s|was)n[o']t (just |only |merely )?[^.?!]{1,40}[,;] ?(it'?s|it was|this is|that'?s)\b/i, '"it\'s not X, it\'s Y"'],
  [/\bnot (just|only) [^.?!]{1,40} but\b/i, '"not just X but Y"'],
  [/—/, 'an em dash'],
  [/\bhere(?:'?s| is) the (thing|kicker|twist|crazy part)\b/i, '"here\'s the thing"'],
  [/\blet that sink in\b/i, '"let that sink in"'],
  [/\b(buckle up|game[- ]changer|spoiler alert|plot twist|fast forward to|little did (they|he|she) know)\b/i, 'a stock phrase'],
  [/\byou won'?t believe\b/i, '"you won\'t believe"'],
  [/\b(delve|tapestry|testament to|in today'?s world|at the end of the day)\b/i, 'a stock phrase'],
];
/** Famous business anecdotes that are disputed or false as usually told. */
const MYTHS: [RegExp, string][] = [
  [/faster horses?/i, 'Ford\'s "faster horses" line has no source'],
  [/640 ?k/i, 'Gates\'s "640K" line has no source'],
  [/(five|5) computers/i, 'Watson\'s "five computers" line has no source'],
  [/blockbuster[^.]*laugh|laugh[^.]*netflix/i, 'Blockbuster "laughing" at Netflix is one side\'s account and is denied'],
  [/kodak[^.]*(buried|hid|shelved)/i, 'Kodak "burying" the digital camera is an oversimplification'],
  [/chevy nova[^.]*(no va|doesn'?t go|won'?t go)|no va\b/i, 'the Chevy Nova "no va" story is a legend'],
  [/coca[- ]?cola[^.]*(invented|created)[^.]*santa|santa[^.]*(invented|created)[^.]*coca/i, 'Coca-Cola did not invent the modern Santa'],
];
const ATTRIB = /\b(according to|(is |was |are |were )?quoted|report(s|ed|edly)?|says?|said|claims?|claimed|told|estimate[sd]?|usually put|put (it |that |the \w+ )?(at|around)|reckon(s|ed)?|believed|thought to|alleged(ly)?|apparently|supposedly|by (his|her|their|its) own account|the story goes|recall(s|ed)?|wrote|writes|blame[sd]?|cite[sd]?|insist(s|ed)?|admit(s|ted)?|call(s|ed) (it|him|her|them)|goes,)\b/i;
const SUPER = /\b(biggest|largest|greatest|worst|first|only)\b[^.?!]*?\b(ever|in (\w+ )?history|of all time|in the (entire |whole )?world)\b/i;
/** Words that can mean a death. Only read that way when the fact sheet has a death on it. */
const DEATH = /\b(die[sd]?|dead|death|killed|suicide|body|(fell|falls?|fallen) (from|out of))\b/i;
const SAYS_DEATH = /\b(die[sd]?|dead|death|killed)\b/i;
const PERSON_DEATH = /\b(die[sd]|dead|death|killed|suicide|murdered|drowned|fatal(ly)?)\b/i;
const INSINUATE = /\b(coincidence|coincidentally|convenient(ly)?|suspicious(ly)?|mysterious(ly)?|allegedly|supposedly|officially|pushed|faked|(right|just) before|just as|just in time)\b/i;
const HINTING = /\b(coincidence|coincidentally|convenient(ly)?|suspicious(ly)?|mysterious(ly)?|what are the odds|funny (how|that))\b/i;
const HYPE = /\b(insane(ly)?|crazy|wild(ly)?|unbelievabl[ey]|shocking(ly)?|literally|absolutely|mind[- ]blowing|jaw[- ]dropping)\b/i;
const SWEAR = /\b(fuck\w*|shit\w*|damn|ass(hole)?|bastards?)\b/i;
const VICTIM = /\b(investors?|victims?|famil(y|ies)|workers?|employees?|customers?|pensioners?|savers?)\b/i;
const CTA = /\b(follow (me|us|for more)|like and (subscribe|follow|share|comment)|subscribe|comment (below|down)|share this|send this to|hit the (like|follow|bell|button|link)|link in (my |the )?bio|part (two|2) (is|drops|coming))\b/i;
/** Words people write and do not say. Quoted words are left alone: a company's own words are said as they were written. */
const WRITTEN = /\b(would-be|prospective|subsequent(ly)?|aforementioned|thus|hence|moreover|furthermore|nevertheless|nonetheless|whereby|wherein|thereafter|thereby|whilst|amidst?|upon|prior to|in order to|commenced?|utili[sz]ed?|regarding|approximately|numerous|the (latter|former)|respectively|due to the fact|in excess of|purported(ly)?|so-called|erstwhile|notwithstanding)\b/i;
const unquoted = (t: string) => t.replace(/["“][^"”]*["”]/g, '');
const VAGUE = /\b(one of the (biggest|largest|greatest|worst)|huge|massive|giant|enormous|gigantic|a fortune)\b/i;
const LESSON = /\b(\w+ (means|is when|is where)|(that's|that is|it's|which is) called|, which is (when|where))\b/i;
const TIME_OPENER = /^(and |but |so )?(then|next|later|after that|eventually|soon after|by \d{4}|in \d{4}|on (january|february|march|april|may|june|july|august|september|october|november|december) \d|in (january|february|march|april|may|june|july|august|september|october|november|december)\b|(a|one|two|three|four|five|six|\d+) (days?|weeks?|months?|years?) later|(the|that) (next|following)? ?(day|week|month|year|january|february|march|april|may|june|july|august|september|october|november|december))\b/i;
const JOIN = /\b(so|but|because)\b/i;
const SUMMARY_END = /^(so|in the end|ultimately|turns out|and that'?s)\b/i;
/** How the news says a thing it will not stand behind. A person in the story saying it ("the chairman says") is fine. */
const REPORTED = /\b(according to|(one|a|some|several|news) (news )?reports?\b|reports? (said|say|says)|reportedly|sources? (said|say|says))/i;
const PER_SHARE = /\b(a|per|each) share\b/i;
const TOTAL = /\b(million|billion|trillion)\b/i;
/** Numbers a telling can carry before it starts to sound like a list: one more than the writer is asked to keep to. */
const NUMBERS: Record<number, number> = {30: 3, 60: 5, 90: 6};
/** A figure spelled out in words. The creator reads off a screen, so figures are written in digits. */
const SPELLED = /\b((ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\b|(one|two|three|four|five|six|seven|eight|nine)(-| )?(and a half |point \w+ )?(hundred|thousand|million|billion|trillion|percent|dollars?|days?|weeks?|months?|years?|tons?|miles?|feet|pounds?)\b)/i;
const DOLLARS = /\$|\b(dollars?|bucks?)\b/i;
const OTHER_MONEY = /£|€|¥|\b(pounds?|euros?|yen|deutsche ?marks?|francs?|rupees?|pesos?|yuan|rubles?|roubles?|lira|krona|kronor|kroner)\b/i;
/** A dollar that is not American: [how the fact writes it, the word the line must say, its name]. */
const FOREIGN: [RegExp, RegExp, string][] = [
  [/\bC\$|\bCAD\b|Canadian dollars?/i, /canadian/i, 'Canadian'],
  [/\bA\$|\bAUD\b|Australian dollars?/i, /australian/i, 'Australian'],
  [/\bHK\$|\bHKD\b|Hong Kong dollars?/i, /hong kong/i, 'Hong Kong'],
  [/\bNZ\$|\bNZD\b|New Zealand dollars?/i, /new zealand/i, 'New Zealand'],
  [/\bS\$|\bSGD\b|Singapore dollars?/i, /singapore/i, 'Singapore'],
];

/** A superlative needs one claim with a superlative of the same family that shares a content word with it. */
function backing(phrase: string, around: string, claims: string[]): string {
  const family = /\b(biggest|largest|greatest)\b/i.test(phrase) ? /\b(biggest|largest|greatest)\b/i : new RegExp(`\\b${esc(phrase.split(/\s+/)[0])}\\b`, 'i');
  const content = (phrase.toLowerCase().match(/[a-z]{4,}/g) ?? []).slice(1);
  const c = claims.find((x) => family.test(x) && (!content.length || content.some((w) => x.toLowerCase().includes(w))));
  if (!c) return 'none of its facts does';
  return /\bone of\b/i.test(c) && !/\bone of\b/i.test(around) ? 'the fact says "one of"' : '';
}

export function check(s: Checked, pace = 140): Check[] {
  const out: Check[] = [];
  const add = (level: Check['level'], label: string, problems: string[], fine = 'Fine.') =>
    out.push({level, ok: !problems.length, label, detail: problems.length ? [...new Set(problems)].join(' ') : fine});
  const byId = new Map(s.facts.map((f) => [f.id, f]));
  const claimsOf = (b: Line) => b.facts.map((id) => byId.get(id)?.claim ?? '');
  const L = s.beats, n = (i: number) => `Line ${i + 1}`;
  const isQuestion = (b: Line) => b.kind === 'question' || (b.kind === undefined && /\?\s*$/.test(b.say));
  const isReaction = (b: Line) => b.kind === 'reaction' || (b.kind === undefined && !b.facts.length && !isQuestion(b));
  const total = L.reduce((k, b) => k + count(b.say), 0);
  const endsAt = (i: number) => L.slice(0, i + 1).reduce((k, b) => k + count(b.say), 0) / (total || 1);
  const usable = s.facts.filter((f) => f.status !== 'unverified');
  const planned = L.some((b) => b.kind !== undefined); // scripts written before plans existed carry no kinds or marks

  /* ===== fails: accuracy, and the profile's own bans. These stop "ready to film" ===== */
  add('fail', 'No unverified facts', L.flatMap((b, i) => b.facts.filter((id) => byId.get(id)?.status === 'unverified').map((id) => `${n(i)} relies on ${id}, which research could not confirm.`)), 'Every fact used was confirmed or is attributed to who said it.');

  add('fail', 'Attributed facts say who says so', L.flatMap((b, i) => b.facts.filter((id) => byId.get(id)?.status === 'attributed' && !ATTRIB.test(b.say) && !(i > 0 && /^(and|so|because|that)\b/i.test(b.say) && L[i - 1].facts.includes(id) && ATTRIB.test(L[i - 1].say))).map((id) => `${n(i)} states ${id} flat. Say who reports it, or take ${id} off the line if it is not used.`)));

  add('fail', 'Numbers belong to the line', L.flatMap((b, i) => {
    const allowed = new Set(numbersIn(claimsOf(b).join(' '))), hedged = HEDGE.test(b.say);
    const where = (v: number) => { const f = usable.find((x) => numbersIn(x.claim).includes(v)); return f ? `It is in ${f.id}, which the line does not cite.` : 'It is on no fact.'; };
    const loose = [...new Set(numbersIn(b.say))].filter((v) => !backedBy(v, allowed, hedged));
    const onScreen = [...new Set(numbersIn(b.text))].filter((v) => !backedBy(v, allowed, true));
    return [...loose.map((v) => `${n(i)} says ${show(v)}, which is not in the facts it cites (${b.facts.join(', ') || 'none'}). ${where(v)}`), ...onScreen.map((v) => `${n(i)} shows ${show(v)} on screen, which is not in its facts.`)];
  }), 'Every number said is in a fact its line cites.');

  add('fail', 'Money says its currency', L.flatMap((b, i) => {
    const said = `${b.say} ${b.text}`, cs = claimsOf(b).filter(Boolean);
    if (!DOLLARS.test(said) || !cs.length) return [];
    // What is said and what is shown are judged apart: "C$6 billion" on screen is right even when the line only says "that six billion".
    const bare = (inFact: RegExp, inLine: RegExp) => (DOLLARS.test(b.say) && !inLine.test(b.say) && !inFact.test(b.say)) || (DOLLARS.test(b.text) && !inLine.test(b.text) && !inFact.test(b.text));
    const p = FOREIGN.filter(([inFact, inLine]) => cs.some((c) => inFact.test(c)) && !cs.some((c) => /\bUS\$|\bUSD\b|U\.?S\.? dollars?/i.test(c)) && bare(inFact, inLine)).map(([, , word]) => `${n(i)} says dollars; its fact is in ${word} dollars.`);
    if (!p.length && !cs.some((c) => DOLLARS.test(c)) && cs.some((c) => OTHER_MONEY.test(c))) p.push(`${n(i)} says dollars; its facts give no dollar figure.`);
    return p;
  }));

  add('fail', 'No bigger claim than the fact', L.flatMap((b, i) => [b.say, b.text].flatMap((t) => {
    const m = t.match(SUPER); if (!m) return [];
    const why = backing(m[0], t, claimsOf(b));
    return why ? [`${n(i)} says "${m[0]}"; ${why}.`] : [];
  })));

  add('fail', 'Quoted words are on the sheet', L.flatMap((b, i) => [...b.say.matchAll(/["“]([^"”]{12,})["”]/g)].map((m) => m[1].replace(/[.,!?]+$/, '')).filter((q) => !claimsOf(b).some((c) => plain(c).includes(plain(q)))).map((q) => `${n(i)} quotes "${q}", which is in none of its facts word for word.`)));

  // A line is about a death only when the fact sheet has a death on it. Otherwise "killed the brand" is just talk.
  const deathFacts = s.facts.filter((f) => PERSON_DEATH.test(f.claim));
  const deathIds = new Set(deathFacts.map((f) => f.id));
  const deathWords = deathFacts.flatMap((f) => f.careWords ?? []).filter((w) => w.trim().length > 2);
  const hasDeathWord = (t: string) => deathWords.some((w) => new RegExp(`\\b${esc(w.trim())}\\b`, 'i').test(t));
  const aboutDeath = (b: Line) => deathIds.size > 0 && (DEATH.test(b.say) || hasDeathWord(b.say)) && (b.facts.some((id) => deathIds.has(id)) || !b.facts.length);
  add('fail', 'Nothing is hinted about a death', L.flatMap((b, i) => {
    if (!aboutDeath(b)) return [];
    const p: string[] = [], next = L[i + 1], m = b.say.match(INSINUATE) ?? b.text.match(INSINUATE);
    if (m) p.push(`${n(i)} has "${m[0]}" on a death, which hints at a cause the fact sheet does not give.`);
    if (next && HINTING.test(next.say)) p.push(`${n(i + 1)} hints at a cause straight after a death.`);
    return p;
  }));

  add('fail', 'Reaction lines state nothing', L.flatMap((b, i) => (b.kind === 'reaction' && [b.say, ...(b.options ?? [])].some((t) => numbersIn(t).length || /\d/.test(t)) ? [`${n(i)} is a reaction with a number in it. A reaction rests on no fact, so it cannot carry one.`] : [])));

  add('fail', 'No call to follow, comment or share', [...L.map((b, i) => (CTA.test(b.say) || CTA.test(b.text) ? `${n(i)} asks the viewer to do something. Your niche says not to.` : '')), s.caption && CTA.test(s.caption) ? 'The caption asks the viewer to do something.' : ''].filter(Boolean) as string[]);

  const all = L.map((b) => b.say).join(' ');
  const myths = MYTHS.filter(([re]) => re.test(all)).map(([, why]) => why);
  if (myths.length) add('fail', 'Known myth', myths.map((m) => m + '.'));

  if (s.caption !== undefined) {
    const words = s.caption.replace(/#\w+/g, ' ');
    const sheet = s.facts.filter((f) => f.status === 'verified').map((f) => f.claim), allowed = new Set(numbersIn(sheet.join(' ')));
    const p = [...new Set(numbersIn(words))].filter((v) => !backedBy(v, allowed, HEDGE.test(words))).map((v) => `The caption says ${show(v)}, which is not a verified fact.`);
    const m = words.match(SUPER), why = m ? backing(m[0], words, sheet) : '';
    if (m && why) p.push(`The caption says "${m[0]}"; ${why.replace('its facts', 'the verified facts')}.`);
    if (deathIds.size && (DEATH.test(words) || hasDeathWord(words))) p.push('The caption touches a death. Captions leave deaths out.');
    if (HINTING.test(words)) p.push('The caption has a word that hints at something the sheet does not say.');
    add('fail', 'Caption stays on the fact sheet', p);
  }

  // A thin telling: the facts in it may all be right, and the story is still not there. Both thresholds are taste; they sit at the top of this file.
  const target = BUDGET[s.idea.seconds] ?? Math.round((s.idea.seconds * 140) / 60);
  add('fail', THIN[0], total < target * SHORT_OF ? [`${total} words against a budget of ${target}. That is too short to tell this story: events are missing, not words. Go back to the fact sheet for what happened.`] : [], `${total} words against a budget of ${target}.`);
  const rested = new Set(L.flatMap((b) => b.facts).filter((id) => byId.has(id) && byId.get(id)!.status !== 'unverified'));
  const needed = Math.max(3, Math.min(FACTS_NEEDED[s.idea.seconds] ?? Math.round(s.idea.seconds / 9), usable.length - 1));
  const unused = (['how', 'outcome', 'caught', 'after', 'detail'] as const).map((t) => [t, usable.filter((f) => f.tells === t && !rested.has(f.id)).map((f) => f.id)] as const).filter(([, ids]) => ids.length).map(([t, ids]) => `${t}: ${ids.join(', ')}`);
  add('fail', THIN[1], rested.size < needed ? [`The script rests on ${rested.size} different facts, and a ${s.idea.seconds}-second telling needs at least ${needed}. It sums the story up and leaves out what happened.${unused.length ? ` Not used yet (${unused.join('; ')}).` : ''}`] : [], `The script rests on ${rested.size} different facts.`);

  /* ===== hints: how it is told. Shown to you; they never block ===== */
  add('hint', 'Length', Math.abs(total - target) > target * 0.1 ? [`${total} words against a budget of ${target}.`] : [], `${total} words: about ${Math.round((total * 60) / 140)} s at 140 words a minute, about ${Math.round((total * 60) / pace)} s at your pace (${pace}).`);

  const first = L[0], last = L[L.length - 1];
  const firstFacts = first?.facts ?? [];
  if (s.plan && first) {
    const tells = (id: string) => byId.get(id)?.tells, pp: string[] = [];
    for (const id of firstFacts) {
      if (tells(id) === 'how') pp.push(`The opening uses ${id}, which tells how it was done.`);
      if (tells(id) === 'outcome' && s.plan.gives !== 'outcome') pp.push(`The opening uses ${id}, which tells how it ended, but the plan says it gives ${s.plan.gives === 'hint' ? 'only a hint' : 'nothing'} away.`);
      if (id === s.plan.lastFact) pp.push(`The opening uses ${id}, the fact the last line rests on.`);
    }
    add('hint', 'The opening holds back what the plan says', pp);
  }
  if (first && s.idea.known === false && s.idea.subject && s.idea.subject.length > 2 && plain(first.say).includes(plain(s.idea.subject)))
    add('hint', 'The name waits until it means something', [`The opening leads with "${s.idea.subject}", a name this audience does not know. Stand on money, a product or a place, and give the name in line 2.`]);

  const sents = L.flatMap((b, i) => sentences(b.say).map((t) => ({t, i})));
  const timeLed = sents.filter((x) => TIME_OPENER.test(x.t));
  add('hint', 'Told, not listed by date', timeLed.length >= 2 && timeLed.length / sents.length > 0.11 ? [`${timeLed.length} of ${sents.length} sentences open on a time word (lines ${[...new Set(timeLed.map((x) => x.i + 1))].join(', ')}). Join by cause, or cut the date.`] : []);
  // The fall has a cause: a script that says how it ended also says what brought it down, when the sheet knows.
  const caught = usable.filter((f) => f.tells === 'caught'), ended = L.findIndex((b) => b.facts.some((id) => byId.get(id)?.tells === 'outcome'));
  if (caught.length && ended >= 0) add('hint', 'The fall has a cause', caught.some((f) => rested.has(f.id)) ? [] : [`${n(ended)} says how it ended, and no line says what brought it down. The listener is left asking how they got caught. The fact sheet has it (${caught.map((f) => f.id).join(', ')}).`]);
  add('hint', 'Lines follow from each other', JOIN.test(all) ? [] : ['No "so", "but" or "because" anywhere. Either nothing causes anything in this telling, or the links are missing.']);

  const marked = L.map((b, i) => (i === 0 || b.mark === 'turn' || b.mark === 'opens' || isQuestion(b) ? i : -1)).filter((i) => i >= 0);
  const limit = Math.max(25, Math.round(target * 0.3)), fp: string[] = [];
  if (planned) {
    if (marked.length < 2) fp.push('No line after the opening is marked as a turn or as opening a question.');
    else marked.forEach((from, k) => { const to = marked[k + 1] ?? L.length, w = L.slice(from + 1, to).reduce((x, b) => x + count(b.say), 0); if (w > limit) fp.push(`Lines ${from + 2} to ${to} run ${w} words with no turn and no new question (limit ${limit}).`); });
  } else if (!L.slice(1).some(isQuestion)) fp.push('Nothing after the opening asks a question. A viewer needs a new reason to stay about every 20 seconds.');
  add('hint', 'A question is always open', fp);

  if (s.plan?.worst) {
    const w = L.findIndex((b) => b.facts.includes(s.plan!.worst)), wp: string[] = [];
    if (w < 0) wp.push(`No line uses ${s.plan.worst}, the fact the plan calls the most ridiculous.`);
    else {
      const on = L.map((b, i) => (b.facts.includes(s.plan!.worst) ? i : -1)).filter((i) => i >= 0), lands = on[on.length - 1];
      if (endsAt(lands) < 0.5) wp.push(`${n(lands)} lands the most ridiculous fact ${Math.round(endsAt(lands) * 100)}% of the way in. Build up to it.`);
      if (!on.some((i) => aboutDeath(L[i]) || (L[i + 1] && (isReaction(L[i + 1]) || isQuestion(L[i + 1]))))) wp.push(`Nothing reacts to the most ridiculous fact (${on.map((i) => n(i).toLowerCase()).join(', ')}).`);
    }
    add('hint', 'The most ridiculous fact is built up to', wp);
  }

  // The four moves: stakes, the big question, the head fake, the re-hook. Only scripts planned with them are checked for them.
  if (s.plan?.story !== undefined || s.plan?.stakes !== undefined || s.plan?.fake) {
    add('hint', 'Something is at stake', s.plan.stakes ? [] : ['The plan names no stakes: who the listener is with, what they stand to lose, and why now.']);
    const hp: string[] = [];
    if (!s.plan.fake) hp.push('The plan names no head fake: what the listener is led to expect, and the fact that shows what happened instead.');
    else {
      const on = L.map((b, i) => (i > 0 && b.facts.includes(s.plan!.fake!) ? i : -1)).filter((i) => i >= 0), at = on.find((i) => L[i].mark === 'turn') ?? on[0];
      if (at === undefined) hp.push(`No line after the opening uses ${s.plan.fake}, the head fake.`);
      else {
        if (L[at].mark !== 'turn') hp.push(`${n(at)} carries the head fake but is not written as a turn.`);
        if (at < 2) hp.push(`${n(at)} is the head fake, with nothing before it to build the wrong guess.`);
        if (endsAt(at) > 0.75) hp.push(`${n(at)} lands the head fake ${Math.round(endsAt(at) * 100)}% of the way in. It belongs before the last third.`);
        // A reaction may sit between the head fake and the new question.
        const next = L.slice(at + 1, at + 3), last = at >= L.length - 2;
        if (!last && !next.some((b) => b.mark === 'opens' || b.mark === 'turn' || isQuestion(b))) hp.push(`Nothing re-hooks after the head fake (${n(at).toLowerCase()}). The next line opens a new question.`);
      }
    }
    add('hint', 'The head fake lands, and is followed by a re-hook', hp);
    const lastOpen = Math.max(...marked), tail = L.slice(lastOpen + 1).reduce((x, b) => x + count(b.say), 0);
    add('hint', 'The last loop is still open near the end', planned && total && tail > total * 0.4 ? [`The last ${tail} words (from line ${lastOpen + 2}) open nothing new. The listener knows how it comes out and is only waiting for it to end.`] : []);
  }

  const reactions = L.map((b, i) => (isReaction(b) ? i : -1)).filter((i) => i >= 0);
  const rp: string[] = [];
  // A script with no reaction lines is fine: the creator would sooner have none than a canned one.
  reactions.forEach((i) => {
    if (i === 0) rp.push('Line 1 is a reaction.');
    if (reactions.includes(i + 1)) rp.push(`${n(i)} and ${n(i + 1)} are two reactions in a row.`);
    if (count(L[i].say) > 8) rp.push(`${n(i)} is a ${count(L[i].say)}-word reaction. Eight or fewer.`);
    if (L[i].kind === 'reaction' && names(L[i].say).length) rp.push(`${n(i)} is a reaction that names someone or something (${names(L[i].say).join(', ')}). Check it states nothing.`);
    if (VICTIM.test(L[i].say)) rp.push(`${n(i)} may aim a reaction at people who lost out.`);
  });
  const rw = reactions.reduce((k, i) => k + count(L[i].say), 0);
  if (total && rw > total * 0.12) rp.push(`Reactions are ${Math.round((rw / total) * 100)}% of the words.`);
  add('hint', 'Reactions', rp);

  // Care around a death. This one is taste, not accuracy: loosen or delete the block if you want to react there.
  if (deathIds.size) add('hint', 'A death is told plainly', L.flatMap((b, i) => {
    if (!aboutDeath(b)) return [];
    const p: string[] = [], next = L[i + 1];
    if (HYPE.test(b.say) || SWEAR.test(b.say)) p.push(`${n(i)} has a hype word or a swear word on a death.`);
    if (next && isReaction(next)) p.push(`${n(i + 1)} is a reaction straight after a death. It reads as a theory about the cause. Move it one fact later.`);
    return p;
  }).concat([...deathIds].flatMap((id) => { const on = L.filter((b) => b.facts.includes(id)); return on.length && !on.some((b) => SAYS_DEATH.test(b.say)) ? [`${n(L.indexOf(on[0]))} tells a death (${id}) without saying the person died.`] : []; })));

  add('hint', 'Nothing is hinted that the sheet does not say', L.flatMap((b, i) => (!aboutDeath(b) && HINTING.test(b.say) ? [`${n(i)} says "${b.say.match(HINTING)![0]}". Check it hints at nothing the fact sheet does not give.`] : [])));

  add('hint', 'Sayable in one breath', sents.filter((x) => count(x.t) >= 15).map((x) => `${n(x.i)} has a ${count(x.t)}-word sentence.`));

  const lastSent = sentences(last?.say ?? '').pop() ?? '';
  const ep: string[] = [];
  // The last line may stand its new fact next to the opening's. It is stale only when it has nothing the opening did not.
  if (first && last && L.length > 1 && last.facts.length && last.facts.every((id) => firstFacts.includes(id))) ep.push(`The last line rests only on facts the opening already used (${last.facts.join(', ')}).`);
  if (count(lastSent) > 12) ep.push(`The last sentence is ${count(lastSent)} words.`);
  if (SUMMARY_END.test(lastSent) || SUPER.test(lastSent)) ep.push('The last sentence reads as a summary.');
  if (last && isReaction(last)) ep.push('The last line is a reaction, not a new fact.');
  if (s.plan?.lastFact && last && !last.facts.includes(s.plan.lastFact)) ep.push(`The plan ends on ${s.plan.lastFact}; the last line does not use it.`);
  add('hint', 'Ends on something new', ep);

  // A later line repeats the opening if it rests only on the opening's facts and brings no new figure and no new name.
  const opened = new Set(numbersIn(first?.say ?? '')), openNames = new Set(names(first?.say ?? ''));
  add('hint', 'No line repeats the opening as news', L.flatMap((b, i) => (i > 1 && i < L.length - 1 && b.facts.length && !isQuestion(b) && !isReaction(b) && b.facts.every((id) => firstFacts.includes(id)) && numbersIn(b.say).every((v) => opened.has(v)) && names(b.say).every((w) => openNames.has(w)) ? [`${n(i)} rests only on facts the opening already gave (${b.facts.join(', ')}) and adds no new figure or name.`] : [])));

  add('hint', 'Plain words for the big thing', L.flatMap((b, i) => (HYPE.test(b.say) ? [`${n(i)} tells the viewer how to feel ("${b.say.match(HYPE)![0]}").`] : [])));
  add('hint', 'Said, not written', L.flatMap((b, i) => { const m = unquoted(b.say).match(WRITTEN); return m ? [`${n(i)} says "${m[0]}", which people write and do not say.`] : []; }));
  add('hint', 'The opening gives something to picture', L.length && VAGUE.test(unquoted(L[0].say)) && !numbersIn(L[0].say).length ? [`The opening says "${unquoted(L[0].say).match(VAGUE)![0]}" and no number. Say the number.`] : []);
  add('hint', 'One adjective, not two', L.flatMap((b, i) => { const m = unquoted(b.say).match(/\b(a|an|the|this|that|its|their|his|her)\s+([a-z]+),\s+([a-z-]+)\s+[a-z]+/i); return m && !/^(and|but|so|or|which|who|then|a|an|the|this|that|its|their|his|her|he|she|it|they|we|you|i|one|some|there|people|nobody|somebody)$/i.test(m[3]) && !/^(and|but|so|or|which|who|then|time|year|day|week|month|point|way)$/i.test(m[2]) ? [`${n(i)} stacks two describing words ("${m[2]}, ${m[3]}"). Keep one.`] : []; }));
  const totals = L.some((b) => TOTAL.test(unquoted(b.say)));
  add('hint', 'One thing is measured one way', L.flatMap((b, i) => (totals && PER_SHARE.test(unquoted(b.say)) ? [`${n(i)} gives a price per share, and the script gives totals elsewhere. A listener cannot compare the two. Say the total, or say what happened with no number.`] : [])));
  const said = [...new Set(L.flatMap((b) => numbersIn(unquoted(b.say))))], most = NUMBERS[s.idea.seconds] ?? 5;
  add('hint', 'A few numbers, not a list of them', said.length > most ? [`The script says ${said.length} different numbers (${said.map(show).join(', ')}). Keep the ones the story turns on, ${most - 1} at most, and cut the lines that are only there for a number.`] : []);
  add('hint', 'Told, not reported', L.flatMap((b, i) => { const m = unquoted(b.say).match(REPORTED); return m ? [`${n(i)} says "${m[0]}", which is how the news talks. If the story needs the fact, a person in it says it. If not, cut the line.`] : []; }));
  add('hint', 'Figures are in digits', L.flatMap((b, i) => { const m = unquoted(b.say).match(SPELLED); return m ? [`${n(i)} spells out a number ("${m[0]}"). Write it in digits, such as "$45 billion" or "6 months".`] : []; }));
  add('hint', 'American units', (() => { const sheet = s.facts.map((f) => f.claim).join(' '); const usd = /US\$|U\.?S\.? dollars?|\bUSD\b/i.test(sheet), tons = /\btons?\b/i.test(sheet); return L.flatMap((b, i) => [...(usd && FOREIGN.some(([, inLine]) => inLine.test(unquoted(b.say))) ? [`${n(i)} says a foreign currency, and the fact sheet has a US-dollar figure. Say that one if it is the same thing.`] : []), ...(tons && /\bounces?\b/i.test(unquoted(b.say)) ? [`${n(i)} says ounces, and the fact sheet has it in tons.`] : [])]); })());
  add('hint', 'No vocabulary lesson', L.flatMap((b, i) => (LESSON.test(b.say) ? [`${n(i)} looks like it defines a term.`] : [])));
  add('hint', 'No stock phrases', L.flatMap((b, i) => STOCK.filter(([re]) => re.test(b.say)).map(([, name]) => `${n(i)} has ${name}.`)), 'No stock phrases found.');
  add('hint', 'Somebody is talking to somebody', /\b(you|your|you're|you've|you'd|i|i'm|i've|we)\b/i.test(all) ? [] : ['Neither "you" nor "I" appears.']);
  return out;
}

/** A script is ready to film when no accuracy check fails. Hints never block. */
export const readyToFilm = (cs: Check[]) => cs.every((c) => c.ok || c.level === 'hint');
export const failing = (cs: Check[]) => cs.filter((c) => !c.ok && c.level === 'fail');

/** The script as it would be filmed with another opening: line 1 swapped, then that opening's own changes to later lines. */
export function withOpening(beats: Line[], o: Opening): Line[] {
  const out = beats.map((b) => ({...b}));
  out[0] = {...out[0], say: o.say, text: o.text, facts: o.facts, kind: 'fact', mark: '', options: undefined};
  for (const p of o.patches) {
    let b: Line | undefined = p.line > 1 ? out[p.line - 1] : undefined;
    // Lines move when one is added or cut by hand, so a cut finds its words wherever they now are.
    if (p.cut && !(b && b.say.includes(p.cut))) b = out.slice(1).find((x) => x.say.includes(p.cut!));
    if (!b) throw new Error(p.cut ? `No later line has "${p.cut}" to cut.` : `It changes line ${p.line}, which does not exist.`);
    if (p.cut) b.say = b.say.replace(p.cut, '').replace(/\s+/g, ' ').replace(/\s+([.,?!])/g, '$1').trim();
    if (p.say) { b.say = p.say; b.facts = p.facts ?? b.facts; }
  }
  return out.filter((b) => /[a-z0-9]/i.test(b.say));
}
/** True when the words to cut are one or more whole sentences of the line, so what is left still reads. */
export function wholeSentences(say: string, cut: string): boolean {
  const at = say.indexOf(cut.trim());
  if (at < 0 || !/[.?!]["”]?$/.test(cut.trim())) return false;
  return at === 0 || /[.?!]["”]?\s+$/.test(say.slice(0, at));
}
/** A change that is only a cut needs no new filming. A reworded line has to be filmed again. */
export const needsFilming = (o: Opening) => o.patches.filter((p) => p.say).map((p) => p.line);

/** What was actually said on camera, from the cut's transcript, against the whole fact sheet. Flags to look at before publishing. */
export function checkSaid(said: string, facts: Pick<Fact, 'claim' | 'status'>[]): string[] {
  const sheet = facts.filter((f) => f.status !== 'unverified').map((f) => f.claim).join(' ');
  const allowed = new Set(numbersIn(sheet)), out: string[] = [];
  for (const v of new Set(numbersIn(said))) if (!backedBy(v, allowed, true)) out.push(`says ${show(v)}, which is on no fact`);
  for (const m of said.matchAll(new RegExp(SUPER.source, 'gi'))) if (!/\bone of\b/i.test(said.slice(Math.max(0, m.index - 12), m.index))) out.push(`says "${m[0]}"; check the sheet says it that flatly`);
  for (const w of new Set((said.match(new RegExp(INSINUATE.source, 'gi')) ?? []).map((x) => x.toLowerCase()))) out.push(`says "${w}"; check it hints at nothing the sheet does not give`);
  if (CTA.test(said)) out.push('asks the viewer to do something');
  return out;
}

/** Words a minute in your own finished cuts: kept words over kept seconds, the median of the distinct cuts. */
export function measuredPace(cuts: {words: unknown[]; durationMs: number}[], fallback = 140): number {
  const seen = new Set<string>();
  const rates = cuts
    .filter((c) => Array.isArray(c.words) && c.words.length >= 60 && c.durationMs > 15_000)
    .filter((c) => { const k = `${c.words.length}:${Math.round(c.durationMs)}`; return seen.has(k) ? false : (seen.add(k), true); }) // runs/ holds copies of the same cut
    .map((c) => (c.words.length * 60_000) / c.durationMs)
    .sort((a, b) => a - b);
  return rates.length < 3 ? fallback : Math.round(rates[Math.floor(rates.length / 2)]);
}

/* ---------- reading what the writer sends back ---------- */
export type Parsed = {plan?: Plan; otherPlans: string; beats: Line[]};
/**
 * Read the writer's plain-text reply: a PLAN block, an OTHER PLANS block and a SCRIPT block.
 * In the script, each line ends with the fact ids it rests on in square brackets. "[-]" is a reaction,
 * "[?]" the listener's question. A line starting ">" is a turn, "+" opens a question, and lines starting
 * "~" are wordings for one reaction, the first being the one used.
 */
export function parseScript(text: string, ids: Set<string>): Parsed {
  const clean = text.replace(/\r/g, '').replace(/^```\w*$/gm, '');
  const at = (name: string) => { const m = clean.match(new RegExp(`^[#* \\t]*${name}[*: \\t]*$`, 'im')); return m ? {from: m.index!, to: m.index! + m[0].length} : null; };
  const p = at('PLAN'), o = at('OTHER PLANS'), sc = at('SCRIPT');
  const planText = p ? clean.slice(p.to, o?.from ?? sc?.from ?? clean.length) : '';
  const otherPlans = o ? clean.slice(o.to, sc && sc.from > o.to ? sc.from : clean.length).trim() : '';
  const scriptText = sc ? clean.slice(sc.to) : clean;
  const field = (name: string) => (planText.match(new RegExp(`^[-* \\t]*${name}[ \\t]*:[ \\t]*(.+)$`, 'im'))?.[1] ?? '').trim().replace(/^\((.*)\)$/, '$1').trim();
  const factIn = (v: string) => (v.match(/[A-Za-z]\w*/g) ?? []).find((t) => ids.has(t)) ?? '';
  const gives = field('opening gives').toLowerCase().match(/hint|outcome|nothing/)?.[0] as Gives | undefined;
  const plan: Plan | undefined = gives ? {gives, question: field('question it leaves'), worst: factIn(field('most ridiculous fact')), lastFact: factIn(field('last line rests on')), leftOut: field('left out'), ...(field('stakes') ? {stakes: field('stakes')} : {}), ...(factIn(field('head fake')) ? {fake: factIn(field('head fake')), fakeNote: field('head fake')} : {}), ...(field('the story') ? {story: field('the story')} : {}), ...(field('measure') ? {measure: field('measure')} : {})} : undefined;

  const beats: Line[] = [];
  let inOptions = false;
  for (const raw of scriptText.split('\n')) {
    let t = raw.trim().replace(/^\d+[.)]\s*/, '');
    if (!t || /^[-=*_]{3,}$/.test(t)) continue;
    const lead = t.match(/^([>+~])\s*/);
    if (lead) t = t.slice(lead[0].length).replace(/^\d+[.)]\s*/, '');
    const tail = t.match(/\s*\[([^\]]*)\]\s*$/);
    const tags = tail ? tail[1] : '';
    if (tail) t = t.slice(0, tail.index).trim();
    t = t.replace(/^["“](.*)["”]$/, '$1').trim();
    if (!t) continue;
    if (lead?.[1] === '~') {
      const wordings = t.split(/\s+\|\s+/).map((x) => x.trim()).filter(Boolean);
      const prev = beats[beats.length - 1];
      if (inOptions && prev?.options) prev.options.push(...wordings);
      else beats.push({say: wordings[0], text: '', visual: '', facts: [], kind: 'reaction', mark: '', options: wordings});
      inOptions = true;
      continue;
    }
    inOptions = false;
    const facts = [...new Set((tags.match(/[A-Za-z]\w*/g) ?? []).filter((x) => ids.has(x)))];
    const kind: Line['kind'] = /\?/.test(tags) || (!facts.length && /\?["”]?$/.test(t)) ? 'question' : facts.length ? 'fact' : 'reaction';
    beats.push({say: t, text: '', visual: '', facts, kind, mark: lead?.[1] === '>' ? 'turn' : lead?.[1] === '+' || kind === 'question' ? 'opens' : ''});
  }
  for (const b of beats) if (b.options && b.options.length < 2) delete b.options;
  return {plan, otherPlans, beats};
}

/** One change to a script: reword a line, cut it, or add a line after another. Lines not named stay exactly as they are. */
export type EditOp = {line?: number; after?: number; cut?: boolean; say?: string; facts?: string[]; kind?: string};
export function applyEdits(beats: Line[], edits: EditOp[], ids: Set<string>): Line[] {
  const planned = beats.some((b) => b.kind !== undefined);
  const kept: (Line | null)[] = beats.map((b) => ({...b}));
  const added = new Map<number, Line[]>();
  const kindOf = (e: EditOp, facts: string[], say: string): Line['kind'] =>
    e.kind === 'fact' || e.kind === 'reaction' || e.kind === 'question' ? e.kind : /\?["”]?$/.test(say) && !facts.length ? 'question' : facts.length ? 'fact' : 'reaction';
  for (const e of edits) {
    const say = typeof e.say === 'string' ? e.say.trim() : '';
    const facts = [...new Set((Array.isArray(e.facts) ? e.facts : []).filter((f) => typeof f === 'string' && ids.has(f)))];
    if (Number.isInteger(e.line) && e.line! >= 1 && e.line! <= beats.length) {
      const old = beats[e.line! - 1];
      if (e.cut) kept[e.line! - 1] = null;
      else if (say) {
        const next: Line = {...old, say, facts: Array.isArray(e.facts) ? facts : old.facts};
        if (planned) { next.kind = kindOf(e, next.facts, say); if (next.kind === 'question' && !next.mark) next.mark = 'opens'; }
        if (say !== old.say) delete next.options;
        kept[e.line! - 1] = next;
      }
    } else if (Number.isInteger(e.after) && e.after! >= 0 && e.after! <= beats.length && say) {
      const kind = kindOf(e, facts, say);
      added.set(e.after!, [...(added.get(e.after!) ?? []), {say, text: '', visual: '', facts, ...(planned ? {kind, mark: kind === 'question' ? 'opens' as const : '' as const} : {})}]);
    } else throw new Error(`A change named line ${e.line ?? e.after}, which is not in the script.`);
  }
  const out: Line[] = [...(added.get(0) ?? [])];
  kept.forEach((b, i) => { if (b) out.push(b); out.push(...(added.get(i + 1) ?? [])); });
  return out;
}
