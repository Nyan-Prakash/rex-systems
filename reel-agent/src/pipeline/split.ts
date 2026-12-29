import type {Word} from '../types';

/**
 * One take holds several openings said one after another, then the rest of the script once.
 * This finds where each opening was said, so the take can be cut into one version per opening:
 * that opening, then everything after the last of them.
 */
export type Span = {startMs: number; endMs: number};
/** `own` marks an opening that was said but never written: the creator made it up while filming. Its index comes after the written ones. */
export type Found = Span & {index: number; score: number; own?: true};
export type SplitPlan = {found: Found[]; bodyStartMs: number};

const NUMBERS: Record<string, string> = {one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10'};
const tokens = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9'\s]/g, ' ')
    .split(/\s+/)
    .map((t) => t.replace(/'/g, ''))
    .filter(Boolean)
    .map((t) => NUMBERS[t] ?? t);

/** Longest run of words two lines share in order, which survives a dropped or misheard word. */
function lcs(a: string[], b: string[]): number {
  let prev = new Array(b.length + 1).fill(0);
  for (const x of a) {
    const row = [0];
    for (let j = 1; j <= b.length; j++) row.push(x === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], row[j - 1]));
    prev = row;
  }
  return prev[b.length];
}

/** How alike a stretch of the take has to be to a written opening to count as it. */
export const MATCH = 0.6;

/** Every place a line was said, as word ranges, best first within each spot. */
function matches(said: string[], line: string[]): {from: number; to: number; score: number}[] {
  const out: {from: number; to: number; score: number}[] = [];
  const min = Math.max(2, Math.floor(line.length * 0.7)), max = Math.ceil(line.length * 1.4);
  for (let from = 0; from < said.length; from++) {
    let best: {from: number; to: number; score: number} | null = null;
    for (let len = min; len <= max && from + len <= said.length; len++) {
      const window = said.slice(from, from + len);
      // The stretch has to start and end on words of the line, or it would swallow its neighbours.
      if (!line.includes(window[0]) || !line.includes(window[len - 1])) continue;
      const score = lcs(window, line) / Math.max(len, line.length);
      if (score >= MATCH && (!best || score > best.score)) best = {from, to: from + len, score};
    }
    if (!best) continue;
    const last = out[out.length - 1];
    if (last && best.from < last.to) {
      if (best.score > last.score) out[out.length - 1] = best;
    } else out.push(best);
  }
  return out;
}

/** The fewest words a stretch needs to be an opening of the creator's own, rather than a stumble or an aside. */
const OWN_MIN = 4;
/** The most versions one take is cut into: a test holds four. */
export const MAX_VERSIONS = 4;

/**
 * `bodyLine` is the first line after the opening, as written. When it can be heard soon after the last
 * written opening, whatever was said in between is an opening too.
 */
export function planSplit(words: Word[], hooks: string[], bodyLine?: string): SplitPlan {
  const said = words.map((w) => tokens(w.text).join('')).map((t) => NUMBERS[t] ?? t);
  const lines = hooks.map(tokens);
  const all = lines.map((l) => matches(said, l));
  // An opening said twice was a retake: the last one counts.
  const picks = all
    .map((ms, index) => ({index, m: ms.at(-1)}))
    .filter((p): p is {index: number; m: {from: number; to: number; score: number}} => !!p.m)
    .sort((a, b) => b.m.score - a.m.score);
  // Two openings cannot be the same stretch of speech: the better match keeps it.
  const kept: typeof picks = [];
  for (const p of picks) if (!kept.some((k) => p.m.from < k.m.to && k.m.from < p.m.to)) kept.push(p);
  kept.sort((a, b) => a.index - b.index);
  const found: Found[] = kept.map(({index, m}) => ({index, score: Math.round(m.score * 100) / 100, startMs: words[m.from].startMs, endMs: words[m.to - 1].endMs}));
  if (!kept.length) return {found, bodyStartMs: 0};

  // Openings of the creator's own: what was said before, between and (if the body can be heard) after the written ones.
  const spans = kept.map((k) => k.m).sort((a, b) => a.from - b.from);
  const last = spans[spans.length - 1].to;
  const body = tokens(bodyLine ?? '');
  // A short line turns up by chance, and an opening is never long: only trust a body found close by.
  const anchor = body.length >= 5 ? matches(said, body).find((m) => m.from >= last && m.from - last <= 30) : undefined;
  const gaps = [...spans.map((s, i) => ({from: i ? spans[i - 1].to : 0, to: s.from})), ...(anchor ? [{from: last, to: anchor.from}] : [])];
  const retakes = all.flat();
  let n = 0;
  for (const g of gaps) {
    if (found.length >= MAX_VERSIONS) break;
    const stretch = said.slice(g.from, g.to);
    // A written opening the creator carried on with, past its last written word and without ending the sentence, is still
    // that opening: "…doubled in the same year, but they actually just bought a bunch of bricks." It is not a second one.
    const before = kept.find((k) => k.m.to === g.from);
    if (before && stretch.length && !/[.!?]["')\]]*$/.test(words[g.from - 1].text) && !retakes.some((m) => m.from < g.to && g.from < m.to)) {
      found.find((f) => f.index === before.index)!.endMs = words[g.to - 1].endMs;
      continue;
    }
    if (stretch.length < OWN_MIN) continue;
    // An earlier try at a written opening, whole or cut short, is not a new one.
    if (retakes.some((m) => m.from < g.to && g.from < m.to) || lines.some((l) => lcs(stretch, l) / stretch.length >= MATCH)) continue;
    found.push({index: hooks.length + n++, score: 0, own: true, startMs: words[g.from].startMs, endMs: words[g.to - 1].endMs});
  }
  return {found, bodyStartMs: Math.max(0, ...found.map((f) => f.endMs))};
}
