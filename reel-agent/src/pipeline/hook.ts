import {existsSync, readFileSync} from 'node:fs';
import type {Word} from '../types';

/** The on-screen title for a take's opening, and when it leaves. */
export type HookTitle = {text: string; endMs: number};

const tokens = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').split(/\s+/).filter(Boolean);

/**
 * The on-screen text the script wrote for the opening this take was filmed with. A script has up to three
 * openings, so the one that was said is found by its words. Nothing comes back if none of them was said,
 * so a take that opens its own way gets no title that does not belong to it.
 */
export function hookTitle(scriptFile: string | undefined, words: Word[]): HookTitle | undefined {
  if (!scriptFile || !existsSync(scriptFile)) return undefined;
  const script = JSON.parse(readFileSync(scriptFile, 'utf8'));
  const openings: {say?: string; text?: string}[] = [script.beats?.[0], ...(script.altHooks ?? [])].filter(Boolean);
  let best: {text: string; score: number; length: number} | undefined;
  for (const o of openings) {
    const said = tokens(o.say ?? '');
    const text = (o.text ?? '').trim();
    if (!said.length || !text) continue;
    const heard = new Set(words.slice(0, said.length + 6).flatMap((w) => tokens(w.text)));
    const score = said.filter((t) => heard.has(t)).length / said.length;
    if (!best || score > best.score) best = {text, score, length: said.length};
  }
  if (!best || best.score < 0.5) return undefined;
  // It stays while the opening is said: no less than a reader needs, and not so long that it sits over the story.
  const spoken = words[Math.min(best.length, words.length) - 1]?.endMs ?? 0;
  return {text: best.text, endMs: Math.min(3600, Math.max(2400, spoken))};
}
