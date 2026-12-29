/** How loud the music is over a video, against its usual level: points in time order, in seconds and dB, joined by straight lines. */
export type Shape = {t: number; db: number}[];

/** The level the music is taken down to when it drops out, in dB. */
const OUT = -40;
/** How far the music climbs from the first section of the story to the last, in dB, and how far under its usual level it starts. */
const CLIMB = 3, START = -2;
/** How far it lifts again into the ending, in dB, and how much further its last note rings once the speaker has stopped. */
const LIFT = 4, RING = 2;
/** The level it holds under the hook, in dB, and how long a hook is taken to be when the video does not say, in seconds. */
const HOOK = 3, HOOK_SEC = 3;

/** The level of a shape at a time. */
export function levelAt(shape: Shape, t: number): number {
  if (!shape.length) return 0;
  if (t <= shape[0].t) return shape[0].db;
  for (let i = 1; i < shape.length; i++) {
    const a = shape[i - 1], b = shape[i];
    if (t <= b.t) return b.t === a.t ? b.db : a.db + ((b.db - a.db) * (t - a.t)) / (b.t - a.t);
  }
  return shape[shape.length - 1].db;
}

/**
 * The shape of a video's music, from the shape of its story. It is up for the hook, where it has most to do, then
 * settles a little low and climbs a step at each new section, so the video builds. Just before the line the story
 * turns on it drops out, the line is said over nothing, and it comes back after. Into the last line it lifts once
 * more, and further for its last note once the speaker has stopped.
 * @param sections where each section of the story starts, in seconds, the first at 0
 * @param turn the line the story turns on
 * @param lastFrom where the last line starts
 * @param hookTo where the hook ends
 * @param speechEnd where the last word ends
 */
export function musicShape(o: {durationSec: number; sections: number[]; turn?: {from: number; to: number}; lastFrom?: number; hookTo?: number; speechEnd?: number}): Shape {
  const dur = o.durationSec;
  const starts = [...new Set([0, ...o.sections.filter((s) => s > 0.5 && s < dur - 1)])].sort((a, b) => a - b);
  const level = (i: number) => (starts.length > 1 ? START + (CLIMB * i) / (starts.length - 1) : 0);
  let shape: Shape = [{t: 0, db: level(0)}];
  const to = (t: number, db: number, over: number) => {
    const from = Math.max(shape[shape.length - 1].t, t - over);
    shape.push({t: from, db: shape[shape.length - 1].db}, {t: Math.max(from, t), db});
  };
  // Each step is finished as its section starts, so the new section opens at its own level.
  starts.slice(1).forEach((s, i) => to(s, level(i + 1), 0.6));
  const lift = Math.min(Math.max(o.lastFrom ?? dur - 4, dur - 5), dur - 1.5);
  if (lift >= shape[shape.length - 1].t) to(lift + 1.2, level(starts.length - 1) + LIFT, 1.2);
  const end = shape[shape.length - 1];
  if (o.speechEnd != null && o.speechEnd >= end.t && o.speechEnd < dur - 0.3) shape.push({t: o.speechEnd, db: end.db}, {t: o.speechEnd + 0.3, db: end.db + RING});

  // The hook: up from the first moment, then down to where the story's own levels are.
  const hookTo = Math.min(Math.max(o.hookTo ?? HOOK_SEC, 1.5), 5, dur / 4), settled = hookTo + 0.8;
  shape = [{t: 0, db: HOOK}, {t: hookTo, db: HOOK}, {t: settled, db: levelAt(shape, settled)}, ...shape.filter((p) => p.t > settled)];

  // The turn: out over a second, nothing under the line (3.5 seconds of it at most), back in half a second.
  const turn = o.turn;
  if (turn && turn.from >= settled + 1.5 && turn.from < lift - 2) {
    const gone = turn.from - 0.1, back = Math.min(turn.to, turn.from + 3.5), a = gone - 1.1, d = back + 0.5;
    const after = levelAt(shape, d);
    shape = [...shape.filter((p) => p.t < a), {t: a, db: levelAt(shape, a)}, {t: gone, db: OUT}, {t: back, db: OUT}, {t: d, db: after}, ...shape.filter((p) => p.t > d)];
  }
  return shape.filter((p, i) => i === 0 || p.t !== shape[i - 1].t || p.db !== shape[i - 1].db);
}

/** A shape as the gain ffmpeg's volume filter multiplies by, written in its time `t`. */
export function gainExpr(shape: Shape): string {
  const n = (x: number) => (Math.round(x * 1000) / 1000).toString();
  let db = n(shape[shape.length - 1].db);
  for (let i = shape.length - 1; i >= 1; i--) {
    const a = shape[i - 1], b = shape[i];
    if (b.t <= a.t) continue;
    db = `if(lt(t,${n(b.t)}),${n(a.db)}+${n((b.db - a.db) / (b.t - a.t))}*(t-${n(a.t)}),${db})`;
  }
  return `pow(10,(${db})/20)`;
}
