import type {Insert, Opening, ReelProps, Scene} from '../types';

/**
 * The blueprint style's plan. The whole story is laid out once on one big sheet of paper: each scene's card has a
 * place on it (a stop), a ruled line joins each stop to the next, and a camera travels along the lines. At the end
 * it draws back until the whole sheet shows, with the story in a few words set large under it.
 *
 * Everything here is worked out from the timeline alone, with no browser, so the renderer and the sound cues
 * agree on where the camera is at every frame. Lengths are in pixels of a 1080 by 1920 frame; times are frames.
 */

export const W = 1080;
export const H = 1920;
/** The card's place in the frame the camera settles on. */
export const MARGIN = 60;
export const TOP = 108;
export const CARD_W = W - 2 * MARGIN;
/** The height of the small ruled label across the top of a card, and the space under it. */
export const LABEL_H = 53;
export const LABEL_GAP = 26;
/** Where the speaker's hair begins when they stand in front of a card. What is below it cannot be read. */
export const HEAD = 720;
/** How low a card may reach when the speaker is out of shot: the captions sit under it. */
export const FLOOR = 1470;
/** How far the speaker stands down the frame, as a share of its height. */
export const SPEAKER_DROP = 0.3;
/** How far apart the stops are. More than a frame, so the camera crosses bare paper on the way. */
export const GAP_X = 2000;
export const GAP_Y = 2400;
/** How wide a letter is, as a share of its size: the condensed capitals, and the plain bold. Both a little generous, so a line never overruns. */
export const POSTER_EM = 0.55;
export const SWISS_EM = 0.52;
/** How close the camera is when it first settles on a stop. It creeps closer while it stays. */
const REST = 0.93;
const CREEP = 0.045;

type Evidence = Extract<Insert, {type: 'evidence'}>;
export type Box = {x: number; y: number; w: number; h: number};

/** What is drawn at a stop, with its sizes settled. */
export type Card =
  | {type: 'evidence'; insert: Evidence; imgH: number}
  | {type: 'stat'; value: string; label: string; size: number}
  | {type: 'quote'; lines: string[]; source: string; size: number}
  | {type: 'lines'; lines: string[]; size: number}
  | {type: 'opening'; opening: Opening};

export type Stop = {
  card: Card;
  /** The scene it shows, or -1 for the opening or the title. */
  scene: number;
  /** The frames it is the camera's subject for. */
  from: number;
  to: number;
  /** The frame the camera leaves the stop before for this one, and the frame it settles here. Both 0 for the first. */
  go: number;
  at: number;
  cell: [col: number, row: number];
  /** The top left corner of the frame the camera settles on, on the sheet. */
  x: number;
  y: number;
  /** The card's own box, on the sheet. */
  box: Box;
  /** Whether the speaker stands in front of it. */
  speaker: boolean;
};

/** The thread from one stop to the next: pinned at a top corner of each, hanging slack between. It is run out a little ahead of the camera, so the camera is seen to follow it. */
export type Line = {
  d: string;
  /** Where its slack hangs to, when it is a single curve: the renderer lets it swing there and settle. */
  c?: [number, number];
  /** The pins it hangs between. */
  a: [number, number];
  b: [number, number];
  from: number;
  to: number;
  /** A figure set beside the line, where the camera passes it. */
  label?: {text: string; x: number; y: number; size: number};
};

export type Plan = {
  stops: Stop[];
  lines: Line[];
  /** The last look: the camera draws back until the whole sheet shows. */
  map?: {go: number; at: number; x: number; y: number; z: number; lines: string[]; size: number; left: number; top: number};
  /** The frame the opening's big moment lands on. The camera and the speaker both take it. */
  hit?: number;
  /** The frame an opening's number shrinks to what became of it. */
  shrink?: number;
  /**
   * A look at the whole sheet during the hook: the camera rips back from the first card, alone on the bare
   * sheet, and from there dives into the second. `at` is the frame it is furthest back.
   */
  peek?: {go: number; at: number};
  /** The way home: at the very end the camera goes from the whole sheet back to the first card, now bare, which is the frame the reel began on. */
  home?: {go: number; at: number};
  /** The thread from the last card back to the first, there from the first frame. */
  thread?: {d: string; a: [number, number]; b: [number, number]; c: [number, number]};
  /** The stretches the speaker is in shot for. */
  present: [from: number, to: number][];
  total: number;
};

export type Pose = {x: number; y: number; z: number};

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const outCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const outExpo = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const rnd = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
/** A value that moves between set frames, easing out into each. */
const key = (f: number, pts: [number, number][]) => {
  if (f <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (f <= pts[i][0]) return pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * outCubic((f - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]));
  return pts[pts.length - 1][1];
};
/** A cubic bezier easing curve, as in CSS. */
const bezier = (x1: number, y1: number, x2: number, y2: number) => (t: number) => {
  if (t <= 0 || t >= 1) return clamp01(t);
  const at = (u: number, a: number, b: number) => 3 * a * u * (1 - u) * (1 - u) + 3 * b * u * u * (1 - u) + u * u * u;
  let lo = 0, hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (at(mid, x1, x2) < t) lo = mid;
    else hi = mid;
  }
  return at((lo + hi) / 2, y1, y2);
};
/** How the camera travels: a gentle start, most of the way quickly, and a long soft stop. */
const glide = bezier(0.45, 0, 0.15, 1);

/** Text broken into lines no longer than `chars`, a word never split. */
export function wrap(text: string, chars: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const last = lines[lines.length - 1];
    if (last != null && (last + ' ' + word).length <= chars) lines[lines.length - 1] = last + ' ' + word;
    else lines.push(word);
  }
  return lines;
}

/** A few words set as a headline: its sentences if it has two or three, or up to three lines of about the same length. */
export function headlineLines(text: string): string[] {
  const clean = text.trim().replace(/\s+/g, ' ');
  const sentences = clean.match(/[^.!?]+[.!?]*/g)?.map((s) => s.trim()).filter(Boolean) ?? [clean];
  if (sentences.length > 1 && sentences.length <= 3 && sentences.every((s) => s.length <= 18)) return sentences;
  const words = clean.split(' ');
  const want = Math.min(3, words.length, Math.max(1, Math.ceil(clean.length / 11)));
  // Narrow the lines until the text needs as many of them as wanted, which leaves them about the same length.
  let best = wrap(clean, clean.length);
  for (let chars = clean.length; chars >= 4; chars--) {
    const lines = wrap(clean, chars);
    if (lines.length > want) break;
    best = lines;
  }
  return best;
}

/** The card for a scene's insert, and how tall it stands. `speaker` says the speaker is in front, so only what is above their head counts. */
export function cardFor(insert: Insert, speaker: boolean): {card: Card; h: number} | null {
  const room = (speaker ? HEAD : FLOOR) - TOP;
  if (insert.type === 'none') return null;
  if (insert.type === 'evidence') {
    const tall = CARD_W / insert.aspect;
    // Behind the speaker a print may run on a little under their hair; its marked words are brought above it.
    const most = speaker ? 600 : 1150;
    const imgH = Math.round(insert.treatment === 'scroll' ? Math.min(most, CARD_W / 1.15, tall) : Math.min(most, tall));
    return {card: {type: 'evidence', insert, imgH}, h: LABEL_H + LABEL_GAP + imgH};
  }
  if (insert.type === 'stat') {
    const size = Math.round(Math.min(340, CARD_W / (Math.max(insert.value.length, 2) * POSTER_EM)));
    return {card: {type: 'stat', value: insert.value, label: insert.label, size}, h: Math.round(size * 0.92 + 96)};
  }
  if (insert.type === 'quote') {
    const text = `\u201C${insert.text.trim()}\u201D`;
    for (let size = 84; ; size -= 4) {
      const lines = wrap(text, Math.floor(CARD_W / (size * SWISS_EM)));
      const h = LABEL_H + LABEL_GAP + Math.round(lines.length * size * 1.18);
      if (h <= room || size <= 44) return {card: {type: 'quote', lines, source: insert.source, size}, h};
    }
  }
  const lines = (insert.type === 'headline' ? headlineLines(insert.title) : insert.items.slice(0, 4)).map((l) => l.toUpperCase());
  return linesCard(lines, room);
}

function linesCard(lines: string[], room: number): {card: Card; h: number} {
  const longest = Math.max(...lines.map((l) => l.length), 3);
  const size = Math.round(Math.min(300, CARD_W / (longest * POSTER_EM), room / (lines.length * 0.92)));
  return {card: {type: 'lines', lines, size}, h: Math.round(lines.length * size * 0.92)};
}

/** How tall each opening stands. They are drawn to these heights in the renderer. */
function openingCard(opening: Opening): {card: Card; h: number} {
  const h = opening.kind === 'number' || opening.kind === 'countdown' ? 612 : opening.kind === 'versus' ? 560 : 612;
  return {card: {type: 'opening', opening}, h};
}

/** The plan for a reel: where everything is on the sheet, and when the camera is where. */
export function plan(props: Pick<ReelProps, 'scenes' | 'fps' | 'durationMs' | 'hook' | 'opening' | 'closing'>): Plan {
  const f = (ms: number) => Math.round((ms / 1000) * props.fps);
  const total = Math.max(1, f(props.durationMs));
  const scenes = props.scenes;
  const last = scenes[scenes.length - 1];

  // The closing words: the director's, or a headline the reel ends on.
  const closing = (props.closing ?? (last?.insert.type === 'headline' ? last.insert.title : '')).trim();
  const mapScene = closing && scenes.length > 1 && last.endMs - last.startMs >= 1600 ? scenes.length - 1 : -1;
  const end = mapScene >= 0 ? f(last.startMs) : total;

  // What comes first: an animated opening, or the script's title, each a stop of its own until it has been said.
  const leadEnd = props.opening?.endMs ?? props.hook?.endMs ?? 0;
  const inFront = (s?: Scene) => s?.layout === 'cutout_over';
  const made: {card: Card; h: number; scene: number; fromMs: number; speaker: boolean; move?: Scene['move']; link?: string}[] = [];
  if (props.opening) made.push({...openingCard(props.opening), scene: -1, fromMs: 0, speaker: inFront(scenes[0])});
  else if (props.hook) made.push({...linesCard(headlineLines(props.hook.text).map((l) => l.toUpperCase()), HEAD - TOP), scene: -1, fromMs: 0, speaker: inFront(scenes[0])});
  scenes.forEach((s, i) => {
    if (i === mapScene) return;
    const fromMs = Math.max(s.startMs, leadEnd);
    // A scene mostly said under the opening has no time left for a card of its own.
    if (s.endMs - fromMs < 800) return;
    const c = cardFor(s.insert, inFront(s));
    if (c) made.push({...c, scene: i, fromMs, speaker: inFront(s), move: s.move, link: s.link});
  });

  // Each stop's place on a grid: across for what comes next, down for a fall, up for a rise. A row holds a few stops,
  // then the path turns back to the start of a new row, so the whole sheet stays near the shape of the frame.
  const cols = made.length <= 4 ? 2 : 3;
  const taken = new Set<string>();
  let [col, row, lowest] = [0, 0, 0];
  const stops: Stop[] = made.map((m, k) => {
    if (k > 0) {
      const free = (c: number, r: number) => c >= 0 && c < cols && !taken.has(`${c},${r}`);
      const move = m.move ?? 'right';
      if (move === 'down' && free(col, row + 1)) row += 1;
      else if (move === 'up' && free(col, row - 1)) row -= 1;
      else if (move !== 'down' && free(col + 1, row)) col += 1;
      else [col, row] = [move === 'down' && free(col, lowest + 1) ? col : 0, lowest + 1];
    }
    taken.add(`${col},${row}`);
    lowest = Math.max(lowest, row);
    const [x, y] = [col * GAP_X, row * GAP_Y];
    const room = (m.speaker ? HEAD : FLOOR) - TOP;
    const from = k === 0 ? 0 : f(m.fromMs);
    return {card: m.card, scene: m.scene, from, to: end, go: 0, at: 0, cell: [col, row], x, y, box: {x: x + MARGIN, y: y + TOP + Math.max(0, Math.round((room - m.h) / 2)), w: CARD_W, h: m.h}, speaker: m.speaker};
  });
  stops.forEach((s, k) => {
    if (k + 1 < stops.length) s.to = stops[k + 1].from;
  });
  // The camera leaves a little before the next line is said and settles a little into it.
  stops.forEach((s, k) => {
    if (k === 0) return;
    const before = stops[k - 1];
    // A longer way, back to the start of a new row, is given longer, so it is no faster than the rest.
    const longer = Math.min(1.6, Math.max(1, Math.hypot(s.x - before.x, s.y - before.y) / 2500));
    s.go = Math.max(before.at + 2, s.from - Math.round(Math.min(14 * longer, (before.to - before.from) * 0.3)));
    s.at = Math.max(s.go + 12, s.from + Math.round(Math.min(28 * longer, (s.to - s.from) * 0.5)));
  });

  // Pins sit at the top corners of the frame the camera settles on, clear of the card.
  const pinL = (s: Stop): [number, number] => [s.x + 44, s.y + 50];
  const pinR = (s: Stop): [number, number] => [s.x + W - 44, s.y + 50];
  const hang = (a: [number, number], b: [number, number], sag: number, side = 0) => {
    const c: [number, number] = [Math.round((a[0] + b[0]) / 2 + side), Math.round((a[1] + b[1]) / 2 + sag)];
    return {d: `M ${a[0]} ${a[1]} Q ${c[0]} ${c[1]} ${b[0]} ${b[1]}`, c, a, b};
  };
  const lines: Line[] = stops.slice(1).map((b, i) => {
    const a = stops[i];
    const link = made[i + 1].link?.trim();
    const size = link ? Math.round(Math.min(300, 900 / (Math.max(link.length, 3) * POSTER_EM))) : 0;
    const timing = {from: Math.max(a.at, b.go - 16), to: b.at - 12};
    if (a.cell[1] === b.cell[1]) {
      // Across: from the near corner of one card to the near corner of the next, slack in between.
      const [p, q] = [pinR(a), pinL(b)];
      return {...timing, ...hang(p, q, 260), label: link ? {text: link, x: Math.round((p[0] + q[0]) / 2 - (link.length * size * POSTER_EM) / 2), y: p[1] + 330, size} : undefined};
    }
    // Down or up: the thread keeps to the left, clear of where the speaker stands.
    const [p, q] = [pinL(a), a.cell[0] === b.cell[0] ? pinL(b) : pinR(b)];
    if (a.cell[0] === b.cell[0]) return {...timing, ...hang(p, q, 0, -120), label: link ? {text: link, x: p[0] + 150, y: Math.round((p[1] + q[1]) / 2 + H / 2 - size / 2), size} : undefined};
    // Back to the start of a new row: down the side of the card, and along the gap between the rows.
    const gap = b.y - (GAP_Y - H) / 2;
    return {...timing, d: `M ${p[0]} ${p[1]} C ${p[0] - 80} ${gap + 260} ${q[0] + 900} ${gap + 260} ${q[0]} ${q[1]}`, a: p, b: q, label: link ? {text: link, x: Math.round((p[0] + q[0]) / 2 - (link.length * size * POSTER_EM) / 2), y: Math.round(gap - 60 - size), size} : undefined};
  });

  // The speaker is in shot for the scenes that show them cut out, which are the only ones a cutout is made for.
  const present: [number, number][] = [];
  scenes.forEach((s, i) => {
    if (!inFront(s) || i === mapScene) return;
    const [from, to] = [i === 0 ? 0 : f(s.startMs), i === scenes.length - 1 ? total : f(s.endMs)];
    const before = present[present.length - 1];
    if (before && from <= before[1]) before[1] = Math.max(before[1], to);
    else present.push([from, to]);
  });

  let map: Plan['map'];
  if (mapScene >= 0 && stops.length) {
    // The whole sheet is fitted into the upper part of the frame, and the closing words are set under it, above the captions.
    const [x0, y0] = [Math.min(...stops.map((s) => s.box.x)), Math.min(...stops.map((s) => s.y + 20))];
    const [x1, y1] = [Math.max(...stops.map((s) => s.box.x + s.box.w)), Math.max(...stops.map((s) => s.box.y + s.box.h))];
    const z = Math.min(0.34, 940 / (x1 - x0), 860 / (y1 - y0));
    const [x, y] = [(x0 + x1) / 2, (y0 + y1) / 2 + (H / 2 - 580) / z];
    const words = headlineLines(closing).map((l) => l.toUpperCase());
    map = {go: Math.max((stops[stops.length - 1].at ?? 0) + 2, end - 10), at: Math.min(total - 1, end + 22), x, y, z, lines: words, size: Math.min(230, 940 / (Math.max(...words.map((l) => l.length), 3) * POSTER_EM), 430 / (words.length * 0.92)) / z, left: x - 470 / z, top: y + 110 / z};
    if (map.at <= map.go) map = undefined;
  }

  // The hook. Its big moment, then (where there is time before the second card is due) the number shrinking to what
  // became of it, and a look at the whole sheet with everything still to come covered.
  const hit = props.opening ? Math.max(14, f(props.opening.hitMs)) : undefined;
  const second = stops[1];
  let peek: Plan['peek'];
  // The whole sheet is shown once, at the end. A look at it during the hook, before anything is on it, is left out.
  const early = false;
  if (early && map && second && stops.length > 2 && second.go - 30 >= (hit ?? 20) + 20) peek = {go: second.go - 30, at: second.go - 14};
  const o = props.opening;
  const shrinks = o?.kind === 'number' && o.after && o.after.value < o.value * 0.6;
  const shrink = shrinks && hit != null && (peek?.go ?? second?.go ?? total) - (hit + 22) >= 26 ? hit + 22 : undefined;
  // The way home needs the last look to have been held a moment first.
  const home = map && total - map.at >= 30 ? {go: total - 20, at: total - 1} : undefined;
  const thread = home && stops.length > 1 ? hang(pinL(stops[stops.length - 1]), pinL(stops[0]), 0, -120) : undefined;
  return {stops, lines, map, hit, shrink, peek, home, thread, present, total};}

/** Where the camera is at a frame: the middle of what it sees, on the sheet, and how close it is. */
export function poseAt(p: Plan, frame: number): Pose {
  const {stops} = p;
  if (!stops.length) return {x: W / 2, y: H / 2, z: 1};
  const centre = (s: Stop): [number, number] => [s.x + W / 2, s.y + H / 2];
  let [x, y] = centre(stops[0]);
  let creep = 0;
  let arc = 1;
  const leave = p.map?.go ?? p.total;
  stops.forEach((s, k) => {
    const next = stops[k + 1];
    // While it stays it creeps closer and leans towards where it goes next, so a held frame is never still.
    const held = clamp01((frame - s.at) / Math.max(1, (next?.go ?? leave) - s.at));
    const away = next ? glide(clamp01((frame - next.go) / (next.at - next.go))) : 0;
    creep += held - away;
    if (!next) return;
    const [dx, dy] = [next.x - s.x, next.y - s.y];
    const far = Math.hypot(dx, dy);
    x += dx * away + (dx / far) * 30 * held * (1 - away);
    y += dy * away + (dy / far) * 30 * held * (1 - away);
    // Between stops it draws back, crosses, and closes in again: one arc, and a deeper one the further it has to go.
    arc -= Math.min(0.3, Math.max(0.14, far * 0.00009)) * Math.sin(Math.PI * away);
  });
  let z = (REST + CREEP * creep) * arc;
  const c = p.map ? inOut(clamp01((frame - p.map.go) / (p.map.at - p.map.go))) : 0;
  x += Math.sin(frame / 37) * 9 * (1 - c);
  y += Math.cos(frame / 45) * 11 * (1 - c);
  if (p.map && c > 0) {
    // Once it has drawn back it keeps rising a little, slowly.
    const drift = clamp01((frame - p.map.at) / Math.max(1, p.total - p.map.at));
    x += (p.map.x - x) * c;
    y += (p.map.y - (30 / p.map.z) * drift - y) * c;
    z = (z + (p.map.z - z) * c) * (1 + 0.04 * drift);
  }
  const w = peekAt(p, frame);
  if (p.map && w > 0) {
    x += (p.map.x - x) * w;
    y += (p.map.y - y) * w;
    z += (p.map.z * 1.04 - z) * w;
  }
  // The first card is stamped onto the sheet, and the camera takes the blow; it takes the opening's big moment too.
  if (frame >= 5 && frame < 12) y += 14 * (1 - (frame - 5) / 7) * Math.cos((frame - 5) * 1.9);
  if (p.hit != null && frame >= p.hit && frame < p.hit + 24) {
    const jolt = Math.max(0, 1 - (frame - p.hit) / 11);
    x += (rnd(Math.round(frame)) - 0.5) * 34 * jolt;
    y += (rnd(Math.round(frame) + 50) - 0.5) * 26 * jolt;
    z *= 1 + 0.05 * outCubic(clamp01((frame - p.hit) / 3)) * (1 - clamp01((frame - p.hit - 3) / 21));
  }
  if (p.home && frame > p.home.go) {
    // Home: the first card's place, exactly as the camera had it on the first frame.
    const h = glide(clamp01((frame - p.home.go) / (p.home.at - p.home.go)));
    const [hx, hy] = centre(stops[0]);
    x += (hx - x) * h;
    y += (hy + 11 - y) * h;
    z += (REST - z) * h;
  }
  return {x, y, z};
}

/** How far the camera has drawn back for its look at the whole sheet during the hook: 0 on the card, 1 all the way back. */
export function peekAt(p: Plan, frame: number): number {
  const second = p.stops[1];
  if (!p.peek || !second || frame <= p.peek.go || frame >= second.at) return 0;
  return outExpo(clamp01((frame - p.peek.go) / (p.peek.at - p.peek.go))) * (1 - glide(clamp01((frame - second.go) / (second.at - second.go))));
}

/**
 * How the speaker stands at a frame. They stay in shot while the camera travels: they stand back a little, soften,
 * and give way to the side the sheet is going. `away` is 0 in shot and 1 out of it, by the foot of the frame.
 */
export function speakerAt(p: Plan, frame: number): {away: number; back: number; x: number; y: number; s: number; rot: number} {
  let [back, x, y, s, rot] = [0, 0, 0, 1, 0];
  p.stops.forEach((st, k) => {
    if (k === 0) return;
    const g = Math.sin(Math.PI * glide(clamp01((frame - st.go) / (st.at - st.go))));
    if (g <= back) return;
    back = g;
    const dx = st.x - p.stops[k - 1].x;
    [x, y] = dx ? [-70 * Math.sign(dx) * g, 0] : [0, 40 * g];
  });
  let here = 0;
  p.present.forEach(([from, to], i) => {
    const rise = from <= 0 ? 1 : outCubic(clamp01((frame - from - 2) / 14));
    // With a last look at the whole sheet they do not sink out of it: they slide off the way they came in.
    const leaves = i === p.present.length - 1 && !!p.map && to < p.total;
    const fall = to >= p.total ? 0 : leaves ? Math.pow(clamp01((frame - to + 8) / 18), 3) : inOut(clamp01((frame - to + 8) / 24));
    if (leaves && fall > 0 && fall < 1) {
      x += 1250 * fall;
      rot += 5 * fall;
    }
    here = Math.max(here, leaves ? Math.min(rise, fall >= 1 ? 0 : 1) : Math.min(rise, 1 - fall));
  });
  // Their own moves in the hook, on top of the camera's. They slide in from the side as the first card lands;
  if (p.present[0]?.[0] <= 0 && frame < 20) {
    x += key(frame, [[2, 1250], [13, -38], [20, 0]]);
    rot += key(frame, [[2, 6], [13, -1.5], [20, 0]]);
  }
  // they come closer while the hook is said, and closer still, with a start, on its big moment;
  const first = p.stops[1]?.go ?? p.total;
  s += 0.05 * clamp01(frame / Math.max(1, p.hit ?? 60)) * (1 - clamp01((frame - first + 20) / 20));
  if (p.hit != null && frame >= p.hit && frame < p.hit + 26) {
    const jolt = Math.max(0, 1 - (frame - p.hit) / 11);
    const punch = key(frame, [[p.hit, 0], [p.hit + 3, 1], [p.hit + 14, 0.45], [p.hit + 26, 0]]);
    s += 0.15 * punch;
    rot -= 2 * key(frame, [[p.hit, 0], [p.hit + 3, 1], [p.hit + 14, 0]]);
    x += (rnd(Math.round(frame) + 7) - 0.5) * 30 * jolt;
    y += (rnd(Math.round(frame) + 90) - 0.5) * 22 * jolt;
  }
  // and they duck out of the way while the camera looks at the whole sheet.
  const w = peekAt(p, frame);
  if (w > 0) {
    y += 560 * w;
    back = Math.max(back, w);
  }
  return {away: 1 - here, back, x, y, s, rot};
}
