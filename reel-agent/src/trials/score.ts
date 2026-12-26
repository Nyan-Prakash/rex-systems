import type {Checkpoint, Experiment, Reading, Variable} from './ledger.ts';

/**
 * Reading a test: the rates that can be compared between versions, which version won,
 * and what the wins add up to across tests.
 *
 * The thresholds are judgement calls, not Instagram rules. One trial reel is a small
 * sample, so a winner is only called on a wide gap; a pattern across several tests
 * (findings) is worth more than any single result.
 */
export const RULES = {
  /** A version with fewer views than this is not compared. */
  minViews: 200,
  /** How far ahead the best version must be of the next, as a share of the next one's number. */
  clearLead: 0.15,
  /** A version with under this share of the most-viewed version's views was probably held back, for example as a duplicate. */
  starved: 0.1,
  /** Trial reels the app will post in 24 hours. Instagram publishes no limit; creators report trouble above about five. */
  perDay: 4,
};

export type Metric = 'skipPct' | 'watchedPct' | 'watchSec';
export type Row = {
  id: string;
  label: string;
  hours: number | null;
  views: number | null;
  /** Share of views that left in the first seconds. Lower is better. */
  skipPct: number | null;
  watchSec: number | null;
  /** Average watch time as a share of the video's length. */
  watchedPct: number | null;
  sharesPerK: number | null;
  savesPerK: number | null;
};
export type Verdict = {
  /** waiting: no numbers. early: numbers, but not yet at a shared checkpoint. thin: too few views to compare. close: a leader, within the noise. clear: a winner. */
  state: 'waiting' | 'early' | 'thin' | 'close' | 'clear';
  checkpoint: Checkpoint | null;
  metric: Metric | null;
  winner: string | null;
  lead: number | null;
  /** The versions that were compared. */
  compared: string[];
  /** Versions that got almost no views next to the others. */
  limited: string[];
};

/** The readings to compare: the latest checkpoint every posted version has reached, else each version's newest. */
export function snapshot(exp: Experiment): {checkpoint: Checkpoint | null; readings: Map<string, Reading>} {
  const posted = exp.variants.filter((v) => v.mediaId);
  for (const cp of [72, 24] as const) {
    if (posted.length >= 2 && posted.every((v) => v.readings.some((r) => r.checkpoint === cp)))
      return {checkpoint: cp, readings: new Map(posted.map((v) => [v.id, v.readings.findLast((r) => r.checkpoint === cp)!]))};
  }
  return {checkpoint: null, readings: new Map(posted.filter((v) => v.readings.length).map((v) => [v.id, v.readings.at(-1)!]))};
}

const per = (n: number | null, views: number | null) => (n == null || !views ? null : (1000 * n) / views);

export function rows(exp: Experiment): Row[] {
  const {readings} = snapshot(exp);
  return exp.variants.map((v) => {
    const r = readings.get(v.id), m = r?.metrics;
    const watchSec = m?.ig_reels_avg_watch_time == null ? null : m.ig_reels_avg_watch_time / 1000;
    const skip = m?.reels_skip_rate ?? null;
    return {
      id: v.id,
      label: v.label,
      hours: r?.hours ?? null,
      views: m?.views ?? null,
      // Meta does not say whether the skip rate is a fraction or a percentage; nothing real skips under 1%.
      skipPct: skip == null ? null : skip <= 1 ? skip * 100 : skip,
      watchSec,
      watchedPct: watchSec == null || !v.lengthSec ? null : (100 * watchSec) / v.lengthSec,
      sharesPerK: per(m?.shares ?? null, m?.views ?? null),
      savesPerK: per(m?.saved ?? null, m?.views ?? null),
    };
  });
}

/** The number a test is judged on: the hook decides who stays past the opening, everything else how long they stay. */
const ORDER: Record<Variable, Metric[]> = {
  hook: ['skipPct', 'watchedPct', 'watchSec'],
  // The opening animation is judged like the opening line: by who stays past it.
  opening: ['skipPct', 'watchedPct', 'watchSec'],
  edit: ['watchedPct', 'watchSec', 'skipPct'],
  length: ['watchedPct', 'skipPct'],
  topic: ['watchedPct', 'watchSec', 'skipPct'],
};

export function verdict(exp: Experiment): Verdict {
  const {checkpoint} = snapshot(exp);
  const all = rows(exp).filter((r) => r.views != null);
  const base: Verdict = {state: 'waiting', checkpoint, metric: null, winner: null, lead: null, compared: [], limited: []};
  if (!all.length) return base;
  if (checkpoint == null) return {...base, state: 'early'};
  const top = Math.max(...all.map((r) => r.views!));
  const limited = all.filter((r) => r.views! < top * RULES.starved).map((r) => r.id);
  const fair = all.filter((r) => !limited.includes(r.id) && r.views! >= RULES.minViews);
  const metric = ORDER[exp.variable].find((m) => fair.every((r) => r[m] != null)) ?? null;
  if (fair.length < 2 || !metric) return {...base, state: 'thin', limited};
  const lower = metric === 'skipPct';
  const sorted = [...fair].sort((a, b) => (lower ? a[metric]! - b[metric]! : b[metric]! - a[metric]!));
  const best = sorted[0][metric]!, next = sorted[1][metric]!;
  const lead = next === 0 ? (best === 0 ? 0 : 1) : Math.abs(best - next) / next;
  return {state: lead >= RULES.clearLead ? 'clear' : 'close', checkpoint, metric, winner: sorted[0].id, lead, compared: fair.map((r) => r.id), limited};
}

export type Finding = {variable: Variable; label: string; wins: number; tests: number};

/** Across every test with a clear winner: how often each label won out of the tests it was in. */
export function findings(exps: Experiment[]): Finding[] {
  const tally = new Map<string, Finding>();
  for (const exp of exps) {
    const v = verdict(exp);
    if (v.state !== 'clear') continue;
    for (const variant of exp.variants.filter((x) => v.compared.includes(x.id))) {
      const key = `${exp.variable}\n${variant.label.toLowerCase()}`;
      const f = tally.get(key) ?? {variable: exp.variable, label: variant.label, wins: 0, tests: 0};
      f.tests++;
      if (variant.id === v.winner) f.wins++;
      tally.set(key, f);
    }
  }
  return [...tally.values()].sort((a, b) => a.variable.localeCompare(b.variable) || b.wins / b.tests - a.wins / a.tests || b.tests - a.tests);
}
