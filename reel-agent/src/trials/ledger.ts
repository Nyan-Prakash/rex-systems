import {existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import type {Insights} from '../publish/instagram.ts';

/**
 * The record of every test: two to four versions of a video, posted as trial reels
 * (shown only to people who do not follow the account), and the numbers read back
 * for each. Instagram's API does not say which posts are trials, so this file is
 * the only place that knows. One JSON file per test, in trials/.
 */
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const dir = process.env.REX_TRIALS_DIR || path.join(root, 'trials');
mkdirSync(dir, {recursive: true});

/** The one thing that differs between the versions of a test. */
export const VARIABLES = ['hook', 'opening', 'edit', 'length', 'topic'] as const;
export type Variable = (typeof VARIABLES)[number];
/** Numbers are read this many hours after posting, so versions are compared at the same age. */
export const CHECKPOINTS = [24, 72] as const;
export type Checkpoint = (typeof CHECKPOINTS)[number];

export type Reading = {at: number; hours: number; checkpoint: Checkpoint | null; metrics: Insights};
export type Variant = {
  id: string;
  /** What this version is, in words that can be compared across tests: "question", "cartoon". */
  label: string;
  /** The video in runs/. */
  run: string;
  lengthSec: number | null;
  mediaId?: string;
  permalink?: string | null;
  postedAt?: number;
  readings: Reading[];
  /** When the creator said they shared this one with followers in the Instagram app. */
  graduatedAt?: number;
  readError?: string;
};
export type Experiment = {id: string; name: string; variable: Variable; caption: string; /** The creator's own first comment, posted under each version. */ comment?: string; createdAt: number; variants: Variant[]; /** Made by the app from a take of this script, and posted by it. */ auto?: boolean; script?: string; /** The version the app posted to followers as an ordinary reel, once the test was read at 72 hours. */ winnerPost?: {variant: string; at: number}};

const file = (id: string) => path.join(dir, `${id}.json`);
export const validId = (id: string) => /^[a-z0-9][a-z0-9-]*$/.test(id);
export const load = (id: string): Experiment | null => (validId(id) && existsSync(file(id)) ? JSON.parse(readFileSync(file(id), 'utf8')) : null);
export const save = (exp: Experiment) => writeFileSync(file(exp.id), JSON.stringify(exp, null, 2));
export const remove = (id: string) => rmSync(file(id), {force: true});
export const list = (): Experiment[] =>
  readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => load(f.slice(0, -5))!)
    .filter(Boolean)
    .sort((a, b) => b.createdAt - a.createdAt);

/** Videos that already belong to a test. A video is tested once: a trial reel has to be new to Instagram. */
export const inUse = () => new Set(list().flatMap((e) => e.variants.map((v) => v.run)));

export function create(input: {name?: string; variable?: string; caption?: string; comment?: string; auto?: boolean; script?: string; variants?: {run?: string; label?: string; lengthSec?: number | null}[]}): Experiment {
  const name = (input.name ?? '').trim();
  const variants = (input.variants ?? []).map((v) => ({run: (v.run ?? '').trim(), label: (v.label ?? '').trim(), lengthSec: v.lengthSec ?? null}));
  if (!name) throw new Error('Give the test a name.');
  if (!VARIABLES.includes(input.variable as Variable)) throw new Error('Say what differs between the versions.');
  if (variants.length < 2 || variants.length > 4) throw new Error('A test needs two to four versions.');
  if (variants.some((v) => !v.run || !v.label)) throw new Error('Every version needs a video and a label.');
  const distinct = (xs: string[]) => new Set(xs.map((x) => x.toLowerCase())).size === xs.length;
  if (!distinct(variants.map((v) => v.run))) throw new Error('Each version must be a different video.');
  if (!distinct(variants.map((v) => v.label))) throw new Error('Each version needs its own label, or the results cannot be told apart.');
  const used = inUse();
  const taken = variants.find((v) => used.has(v.run));
  if (taken) throw new Error(`"${taken.run}" is already in another test.`);
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'test';
  let id = slug;
  for (let n = 2; existsSync(file(id)); n++) id = `${slug}-${n}`;
  const exp: Experiment = {id, name, variable: input.variable as Variable, caption: (input.caption ?? '').trim(), ...((input.comment ?? '').trim() ? {comment: input.comment!.trim()} : {}), createdAt: Date.now(), ...(input.auto ? {auto: true, script: input.script} : {}), variants: variants.map((v, i) => ({id: 'abcd'[i], ...v, readings: []}))};
  save(exp);
  return exp;
}

/** Change one version of a test on disk. Reads the file afresh, so a slow request cannot undo a newer change. */
export function patch(id: string, variantId: string, change: (v: Variant) => void): Experiment | null {
  const exp = load(id);
  const v = exp?.variants.find((x) => x.id === variantId);
  if (!exp || !v) return null;
  change(v);
  save(exp);
  return exp;
}

/**
 * The checkpoints a version is due a reading for. The 24-hour reading is skipped once the
 * post is two days old: taken that late it would not be a 24-hour number.
 */
export function due(v: Variant, now: number): Checkpoint[] {
  if (!v.mediaId || !v.postedAt) return [];
  const hours = (now - v.postedAt) / 3_600_000;
  const has = (cp: Checkpoint) => v.readings.some((r) => r.checkpoint === cp);
  const out: Checkpoint[] = [];
  if (hours >= 24 && hours < 48 && !has(24)) out.push(24);
  if (hours >= 72 && !has(72)) out.push(72);
  return out;
}
