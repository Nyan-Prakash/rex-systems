import type {Layout} from './types';

/** The layouts that show the speaker cut out of the background. The others never need a cutout. */
export const CUTOUT_LAYOUTS: readonly Layout[] = ['cutout_over', 'corner'];
export const showsCutout = (layout: Layout) => CUTOUT_LAYOUTS.includes(layout);

/** A stretch of the cut take that is cut out, in frames of the take. */
export type CutoutClip = {src: string; from: number; frames: number};

/** Frames kept either side of a stretch, so a scene change that lands a frame early or late still has its cutout. */
const PAD = 2;

/**
 * The stretches of the take that need a cutout: one per run of scenes that show it.
 * Scenes that follow each other are one stretch, so nothing is cut out twice.
 */
export function cutoutClips(scenes: {startMs: number; endMs: number; layout: Layout}[], fps: number, totalFrames: number): CutoutClip[] {
  return cutoutSpans(scenes.filter((s) => showsCutout(s.layout)), fps, totalFrames);
}

/** The same, for any stretches of time: a film's cutout face cues, say. */
export function cutoutSpans(wanted: {startMs: number; endMs: number}[], fps: number, totalFrames: number): CutoutClip[] {
  const toFrame = (ms: number) => Math.round((ms / 1000) * fps);
  const spans: {from: number; to: number}[] = [];
  for (const s of [...wanted].sort((a, b) => a.startMs - b.startMs)) {
    const from = Math.max(0, toFrame(s.startMs) - PAD);
    const to = Math.min(totalFrames, Math.max(toFrame(s.endMs), toFrame(s.startMs) + 1) + PAD);
    if (to <= from) continue;
    const last = spans[spans.length - 1];
    if (last && from <= last.to) last.to = Math.max(last.to, to);
    else spans.push({from, to});
  }
  return spans.map(({from, to}) => ({src: `cutouts/${from}-${to - from}.webm`, from, frames: to - from}));
}
