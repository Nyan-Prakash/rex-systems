// @ts-nocheck
// Drawing kit for mid-century cartoon films: people, props and lettering built
// on the Lemo-Opuscar toon engine. Everything is a pure function of time.
import {
  PAL, shape, ink, plane, text, fit, ellipse, rect, rrect, spline, xform, move, path, starPts, sparkle, rays, arrow,
  reg, seg, clamp, lerp, eo, eio, ss, back, hash, TAU, dashed, pointAt, subpath, measure,
} from './toon.js';

export const RED = '#D8452F', REDD = '#A93220', NAVY = '#3B4766', NAVYD = '#2A3350';
export const SLAB = (px) => `${px}px Slab`;
export const JOST = (px, w = 600) => `${w} ${px}px Jost`;
export const OLEO = (px, w = 700) => `${w} ${px}px Oleo`;

/** 0 before t0, then an overshooting pop to 1. */
export const pop = (t, t0, d = 0.28) => (t < t0 ? 0 : back(seg(t, t0, t0 + d), 2.2));
/** Eased 0..1 between two times. */
export const go = (t, a, b) => eio(seg(t, a, b));
/** Time stepped to 12 fps, for poses and jitter. */
export const on2 = (t) => Math.floor(t * 12 + 1e-6) / 12;

/** Draw something scaled about a point (for pop-ins). */
export function at(ctx, x, y, s, rot, fn) {
  if (s <= 0.001) return;
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot || 0); ctx.scale(s, s); fn(); ctx.restore();
}

/** One colour plane, a floor band, and a horizon line with gaps. */
export function room(ctx, W, H, wall, floor, hy) {
  plane(ctx, rect(0, 0, W, H), wall, { grain: 0.3 });
  if (floor) {
    plane(ctx, rect(0, hy, W, H - hy), floor, { grain: 0.35 });
    ink(ctx, [[-20, hy], [W * 0.31, hy]], 5, { seed: 5, breaks: 0.1 });
    ink(ctx, [[W * 0.37, hy], [W * 0.78, hy]], 5, { seed: 6, breaks: 0.15 });
    ink(ctx, [[W * 0.83, hy], [W + 20, hy]], 5, { seed: 7 });
  }
}

/** Slab lettering with an off-register colour plate, centred, wrapped to fit. */
export function title(ctx, str, cx, y, px, maxW, o = {}) {
  const f = fit(ctx, str, 'PXpx Slab'.replace('PX', '{px}'), px, maxW, o.lines || 2, px * 0.45);
  f.lines.forEach((l, i) => text(ctx, l, cx, y + i * f.px * 1.08, {
    font: f.font, fill: o.fill || PAL.ink, plate: o.plate === undefined ? PAL.mustard : o.plate, align: o.align || 'center', seed: 20 + i, rot: o.rot || 0,
  }));
  return f;
}

/** Script kicker that writes on from the left. u = 0..1 */
export function script(ctx, str, cx, y, px, u, o = {}) {
  const font = OLEO(px), w = measure(ctx, str, font);
  if (u <= 0) return;
  ctx.save(); ctx.beginPath(); ctx.rect(cx - w / 2 - 20, y - px * 1.1, (w + 40) * clamp(u), px * 1.6); ctx.clip();
  text(ctx, str, cx, y, { font, fill: o.fill || RED, plate: o.plate === undefined ? null : o.plate, align: 'center', seed: 31 });
  ctx.restore();
}

/** Small tracked capitals. */
export function label(ctx, str, cx, y, px, o = {}) {
  text(ctx, str.toUpperCase(), cx, y, { font: JOST(px, 700), fill: o.fill || PAL.ink, align: o.align || 'center', track: px * 0.22, seed: 33 });
}

/** A paper detail card with a star bullet. Draw at scale via `at`. */
export function card(ctx, cx, cy, str, px, o = {}) {
  const font = JOST(px, 600), tw = measure(ctx, str, font), w = tw + px * 2.6, h = px * 2.1;
  shape(ctx, rrect(cx - w / 2 + 8, cy - h / 2 + 10, w, h, h * 0.3), { fill: PAL.ink, line: 0, off: [0, 0], grain: 0, alpha: 0.22 });
  shape(ctx, rrect(cx - w / 2, cy - h / 2, w, h, h * 0.3), { fill: o.fill || PAL.white, line: 4.5, seed: o.seed || 41, grain: 0.15, breaks: 0.12 });
  shape(ctx, starPts(cx - w / 2 + px * 0.95, cy, px * 0.5, 8, 0.45, o.spin || 0), { fill: o.star || RED, line: 0, grain: 0.1, seed: 42 });
  text(ctx, str, cx + px * 0.55, cy + px * 0.35, { font, fill: o.ink || PAL.ink, align: 'center' });
}

/** Rubber stamp: slab word in a double frame, slightly rotated. */
export function stamp(ctx, cx, cy, str, px, o = {}) {
  const col = o.color || RED, font = SLAB(px), w = measure(ctx, str, font) + px * 0.9, h = px * 1.55;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(o.rot ?? -0.12);
  if (o.fill) shape(ctx, rrect(-w / 2, -h / 2, w, h, px * 0.2), { fill: o.fill, line: 0, off: [0, 0], grain: 0.2 });
  ink(ctx, rrect(-w / 2, -h / 2, w, h, px * 0.2), px * 0.1, { closed: true, color: col, breaks: 0.08, seed: 51, taper: false });
  ink(ctx, rrect(-w / 2 + px * 0.16, -h / 2 + px * 0.16, w - px * 0.32, h - px * 0.32, px * 0.12), px * 0.04, { closed: true, color: col, breaks: 0.2, seed: 52, taper: false });
  text(ctx, str, 0, px * 0.36, { font, fill: col, align: 'center', seed: 53 });
  ctx.restore();
}

/** Ink disc with a paper numeral. */
export function medallion(ctx, cx, cy, r, str) {
  shape(ctx, starPts(cx, cy, r * 1.28, 16, 0.86, 0.1), { fill: PAL.mustard, line: 0, grain: 0.2, seed: 61 });
  shape(ctx, ellipse(cx, cy, r, r, 40), { fill: PAL.ink, line: 0, off: [0, 0], grain: 0.15 });
  text(ctx, str, cx, cy + r * 0.38, { font: SLAB(r * 1.15), fill: PAL.paper, plate: RED, align: 'center', seed: 62 });
}

export function envelope(ctx, cx, cy, s, rot = 0, o = {}) {
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(s, s);
  shape(ctx, rrect(-90, -62, 180, 124, 10), { fill: o.fill || RED, line: 5, seed: 71, grain: 0.35, breaks: 0.12,
    shade: [{ pts: [[-90, 20], [90, 20], [90, 70], [-90, 70]], color: REDD, alpha: 0.45 }] });
  ink(ctx, [[-86, -56], [0, 14], [86, -56]], 4, { seed: 72, breaks: 0.1 });
  shape(ctx, rrect(-34, 18, 68, 30, 4), { fill: PAL.white, line: 2.5, seed: 73, grain: 0, breaks: 0.2 });
  ink(ctx, [[-22, 28], [22, 28]], 2, { seed: 74, taper: false }); ink(ctx, [[-22, 38], [10, 38]], 2, { seed: 75, taper: false });
  ctx.restore();
}

export function coin(ctx, cx, cy, r, o = {}) {
  const sq = o.squash ?? 1;
  shape(ctx, ellipse(cx, cy, r, r * sq, 28), { fill: PAL.mustard, line: Math.max(2.5, r * 0.09), seed: o.seed || 81, grain: 0.3, breaks: 0.15 });
  if (sq > 0.6) { ink(ctx, ellipse(cx, cy, r * 0.74, r * 0.74 * sq, 24), 2, { closed: true, color: PAL.mustardD, breaks: 0.3, seed: 82 });
    text(ctx, '$', cx, cy + r * 0.36 * sq, { font: SLAB(r * 1.05), fill: PAL.mustardD, align: 'center' }); }
}

export function bill(ctx, cx, cy, s, rot = 0, seed = 91) {
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(s, s);
  shape(ctx, rrect(-80, -40, 160, 80, 6), { fill: PAL.avocado, line: 4, seed, grain: 0.35, breaks: 0.15 });
  shape(ctx, ellipse(0, 0, 24, 24, 20), { fill: PAL.avocadoL, line: 2.5, seed: seed + 1, grain: 0.1 });
  text(ctx, '$', 0, 15, { font: SLAB(40), fill: PAL.avocadoD, align: 'center' });
  ctx.restore();
}

/** A storefront. w × h, origin at the bottom centre. */
export function store(ctx, cx, by, w, h, o = {}) {
  const x = cx - w / 2, y = by - h, body = o.closed ? PAL.chrome : o.body || PAL.blue, bodyD = o.closed ? PAL.chromeD : PAL.blueD;
  shape(ctx, rect(x, y + h * 0.22, w, h * 0.78), { fill: body, line: 5, seed: 101, grain: 0.35, breaks: 0.1,
    shade: [{ pts: [[x + w * 0.72, y], [x + w, y], [x + w, by], [x + w * 0.72, by]], color: bodyD, alpha: 0.55 }] });
  // awning: scalloped stripes
  const n = 7, aw = w * 1.06 / n, ay = y + h * 0.42;
  for (let i = 0; i < n; i++) {
    const ax = cx - w * 0.53 + i * aw;
    shape(ctx, [[ax, ay], [ax + aw, ay], [ax + aw, ay + h * 0.11], ...ellipse(ax + aw / 2, ay + h * 0.11, aw / 2, h * 0.05, 8, 0, Math.PI), [ax, ay + h * 0.11]],
      { fill: o.closed ? (i % 2 ? PAL.paperD : PAL.chromeD) : i % 2 ? PAL.white : PAL.mustard, line: 3, seed: 110 + i, grain: 0.25, breaks: 0.15 });
  }
  // door and window
  shape(ctx, rect(cx - w * 0.36, by - h * 0.36, w * 0.3, h * 0.36), { fill: o.closed ? PAL.inkSoft : PAL.paperD, line: 4, seed: 120, grain: 0.3 });
  shape(ctx, rect(cx + w * 0.04, by - h * 0.36, w * 0.34, h * 0.24), { fill: o.lit ? PAL.mustardL : o.closed ? PAL.inkSoft : PAL.tealL, line: 4, seed: 121, grain: 0.25 });
  if (o.closed) {
    ink(ctx, [[cx - w * 0.4, by - h * 0.32], [cx - w * 0.02, by - h * 0.08]], 16, { color: PAL.brown, seed: 122, taper: false });
    ink(ctx, [[cx - w * 0.4, by - h * 0.08], [cx - w * 0.02, by - h * 0.3]], 16, { color: PAL.brownL, seed: 123, taper: false });
  }
  // sign: a ticket-shaped plate above the awning
  if (o.sign !== false) {
    ctx.save(); ctx.translate(cx, y + h * 0.2); ctx.rotate(o.tilt || 0);
    const sw = w * 0.96, sh = h * 0.3;
    shape(ctx, rrect(-sw / 2, -sh / 2, sw, sh, sh * 0.16), { fill: o.closed ? PAL.inkSoft : NAVY, line: 5, seed: 130, grain: 0.3, breaks: 0.1 });
    if (o.sign) { const f = fit(ctx, o.sign, '{px}px Slab', sh * 0.56, sw * 0.86, 1, 10);
      text(ctx, o.sign, 0, f.px * 0.36, { font: f.font, fill: o.closed ? PAL.chrome : PAL.mustard, align: 'center', seed: 131 }); }
    ctx.restore();
  }
}

/** Tiny store for grids. */
export function miniStore(ctx, cx, by, s, seed) {
  shape(ctx, rect(cx - 34 * s, by - 52 * s, 68 * s, 52 * s), { fill: PAL.blue, line: 3, seed, grain: 0.25, breaks: 0.15 });
  shape(ctx, rect(cx - 40 * s, by - 66 * s, 80 * s, 18 * s), { fill: PAL.mustard, line: 3, seed: seed + 1, grain: 0.2, breaks: 0.15 });
  shape(ctx, rect(cx - 10 * s, by - 28 * s, 20 * s, 28 * s), { fill: PAL.paperD, line: 2.5, seed: seed + 2, grain: 0.1 });
}

export function airplane(ctx, cx, cy, s, ang) {
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang); ctx.scale(s, s);
  shape(ctx, [[-20, 6], [18, -4], [-34, -82], [-60, -80]], { fill: PAL.chromeD, line: 4, seed: 141, grain: 0.2 });
  shape(ctx, spline([[-110, -4], [-60, -26], [50, -26], [108, -6], [112, 6], [50, 24], [-70, 22]], true, 8), { fill: PAL.white, line: 5, seed: 142, grain: 0.2, breaks: 0.1 });
  shape(ctx, [[-100, -10], [-128, -62], [-104, -64], [-66, -22]], { fill: RED, line: 4, seed: 143, grain: 0.2 });
  shape(ctx, [[-10, 6], [26, 10], [-30, 92], [-58, 90]], { fill: PAL.chrome, line: 4, seed: 144, grain: 0.2 });
  for (let i = 0; i < 4; i++) shape(ctx, ellipse(-28 + i * 26, -8, 7, 7, 10), { fill: PAL.tealL, line: 2, seed: 145 + i, grain: 0 });
  ctx.restore();
}

/** Map pin. Tip at (x, y). */
export function pin(ctx, x, y, s, fill = RED) {
  shape(ctx, [[x, y], ...ellipse(x, y - 86 * s, 44 * s, 44 * s, 24, Math.PI * 0.8, Math.PI * 2.2)], { fill, line: 4.5, seed: 151, grain: 0.25, breaks: 0.08 });
  shape(ctx, ellipse(x, y - 88 * s, 16 * s, 16 * s, 14), { fill: PAL.white, line: 3, seed: 152, grain: 0 });
}

// A loose outline of the contiguous United States, in 0..1 units.
const US = [[0.05, 0.12], [0.3, 0.08], [0.52, 0.1], [0.62, 0.16], [0.72, 0.13], [0.78, 0.22], [0.93, 0.1], [0.97, 0.2], [0.88, 0.36], [0.86, 0.5], [0.8, 0.62], [0.84, 0.86], [0.79, 0.9], [0.72, 0.7], [0.6, 0.72], [0.5, 0.92], [0.42, 0.74], [0.3, 0.68], [0.16, 0.62], [0.06, 0.44], [0.03, 0.26]];
export const PLACES = { bend: [0.115, 0.25], losGatos: [0.075, 0.47], dallas: [0.5, 0.72] };
export function usMap(ctx, x, y, w, h, fill) {
  const P = spline(US.map(([u, v]) => [x + u * w, y + v * h]), true, 5);
  shape(ctx, move(P, 12, 14), { fill: PAL.ink, line: 0, off: [0, 0], grain: 0, alpha: 0.18 });
  shape(ctx, P, { fill, line: 5.5, seed: 161, grain: 0.4, breaks: 0.18 });
  return (name) => [x + PLACES[name][0] * w, y + PLACES[name][1] * h];
}

export function screen(ctx, cx, cy, w, h, o = {}) {
  shape(ctx, rrect(cx - w / 2, cy - h / 2, w, h, h * 0.1), { fill: PAL.ink, line: 0, off: [0, 0], grain: 0.15 });
  shape(ctx, rrect(cx - w / 2 + h * 0.07, cy - h / 2 + h * 0.07, w - h * 0.14, h - h * 0.14, h * 0.06), { fill: o.fill || PAL.paper, line: 0, grain: 0.2, seed: 171 });
  shape(ctx, [[cx - w * 0.16, cy + h / 2], [cx + w * 0.16, cy + h / 2], [cx + w * 0.22, cy + h * 0.72], [cx - w * 0.22, cy + h * 0.72]], { fill: PAL.inkSoft, line: 4, seed: 172, grain: 0.2 });
  if (o.play) { const r = h * 0.2 * o.play; shape(ctx, [[cx - r * 0.7, cy - r], [cx + r, cy], [cx - r * 0.7, cy + r]], { fill: RED, line: 4.5, seed: 173, grain: 0.2, breaks: 0.05 }); }
}

function arm(ctx, sh, a1, a2, col, seed, len = 1, hand = true) {
  const el = [sh[0] + Math.cos(a1) * 100 * len, sh[1] + Math.sin(a1) * 100 * len], ha = [el[0] + Math.cos(a2) * 92 * len, el[1] + Math.sin(a2) * 92 * len];
  const P = spline([sh, [(sh[0] + el[0]) / 2, (sh[1] + el[1]) / 2], el, [(el[0] + ha[0]) / 2, (el[1] + ha[1]) / 2], ha], false, 6);
  ink(ctx, P, 27, { seed, taper: false, wob: 0.08 });
  const o = reg(seed, 1); ink(ctx, move(P, o[0] * 0.5, o[1] * 0.5), 18, { seed: seed + 1, taper: false, wob: 0.05, color: col });
  if (hand) shape(ctx, ellipse(ha[0] + Math.cos(a2) * 12, ha[1] + Math.sin(a2) * 12, 17, 15, 16), { fill: PAL.skin, line: 4, seed: seed + 2, grain: 0.1, breaks: 0.1 });
  return ha;
}

/**
 * A geometric mid-century person, front view. Feet at (x, y); about 570 units tall at s = 1.
 * The body is a held drawing: only arms, eyes and mouth change.
 * o: top, pants, hair, hairStyle ('cap' | 'side' | 'bald'), tie, glasses, face, armL/armR {a1, a2}, blink, shake
 */
export function person(ctx, x, y, s, o = {}, t = 0) {
  const face = o.face || 'neutral', top = o.top || PAL.teal, pants = o.pants || NAVY;
  ctx.save(); ctx.translate(x + (o.shake ? (hash(Math.floor(t * 12), 3) - 0.5) * o.shake : 0), y); ctx.scale(s, s);
  if (o.shadow !== false) { ctx.save(); ctx.globalAlpha = 0.16; ctx.fillStyle = PAL.ink; ctx.beginPath(); ctx.ellipse(6, 4, 96, 11, 0, 0, TAU); ctx.fill(); ctx.restore(); }
  const aL = o.armL || { a1: 1.85, a2: 1.68 }, aR = o.armR || { a1: 1.3, a2: 1.48 };
  if (!o.armsFront) arm(ctx, [-50, -384], aL.a1, aL.a2, top, 201);
  [[[-46, -286], [-3, -286], [-9, -24], [-36, -24]], [[3, -286], [46, -286], [36, -24], [9, -24]]].forEach((L, i) => {
    shape(ctx, L, { fill: pants, line: 4, seed: 210 + i, grain: 0.3, breaks: 0.15 });
    const fx = (L[2][0] + L[3][0]) / 2; shape(ctx, ellipse(fx + (i ? 6 : -6), -8, 22, 10, 16), { fill: PAL.ink, line: 0, off: [0, 0], grain: 0 });
  });
  const torso = spline([[-58, -382], [-42, -402], [42, -402], [58, -382], [50, -310], [50, -280], [-50, -280], [-50, -310]], true, 6);
  shape(ctx, torso, { fill: top, line: 4.4, seed: 220, grain: 0.35, breaks: 0.18 });
  if (o.tie) {
    shape(ctx, [[-22, -402], [0, -372], [22, -402], [34, -402], [4, -330], [-4, -330], [-34, -402]], { fill: PAL.white, line: 3, seed: 221, grain: 0.1, breaks: 0.2 });
    shape(ctx, [[-8, -392], [8, -392], [12, -320], [0, -300], [-12, -320]], { fill: o.tie, line: 3, seed: 222, grain: 0.2 });
  }
  shape(ctx, rect(-17, -430, 34, 34), { fill: PAL.skinD, line: 0, seed: 223, grain: 0 });
  // head: one egg, hair as a flat cap, nose as part of the line
  shape(ctx, ellipse(0, -486, 60, 70, 40), { fill: PAL.skin, line: 4.2, seed: 230, grain: 0.15, breaks: 0.2 });
  const hs = o.hairStyle || 'cap', hair = o.hair || PAL.hair;
  if (hs === 'cap') shape(ctx, spline([[-62, -494], [-56, -548], [-10, -572], [46, -556], [64, -500], [40, -524], [-4, -530], [-40, -518]], true, 6), { fill: hair, line: 0, seed: 231, grain: 0.3 });
  if (hs === 'side') { shape(ctx, spline([[-64, -470], [-66, -520], [-46, -548], [-40, -500], [-50, -462]], true, 5), { fill: hair, line: 0, seed: 232, grain: 0.3 });
    shape(ctx, spline([[64, -470], [66, -520], [46, -548], [40, -500], [50, -462]], true, 5), { fill: hair, line: 0, seed: 233, grain: 0.3 }); }
  const blink = o.blink || 0, squeeze = face === 'hold' || face === 'happy' || face === 'laugh';
  [-23, 23].forEach((ex, i) => {
    if (squeeze || blink > 0.5) ink(ctx, face === 'hold' ? [[ex - 11, -490], [ex, -497], [ex + 11, -490]] : [[ex - 10, -488], [ex, -498], [ex + 10, -488]], 4.4, { seed: 240 + i, taper: false });
    else { shape(ctx, ellipse(ex, -492, face === 'wow' ? 8 : 6, face === 'wow' ? 11 : 9, 14), { fill: PAL.ink, line: 0, off: [0, 0], grain: 0 });
      shape(ctx, ellipse(ex + 1.5, -496, 2.2, 2.6, 8), { fill: PAL.white, line: 0, off: [0, 0], grain: 0 }); }
    const by = face === 'sad' ? -512 + (i ? 5 : -5) * -1 : face === 'smug' ? -516 + (i ? -6 : 2) : face === 'hold' ? -520 : -514;
    ink(ctx, [[ex - 11, by + (face === 'sad' ? (i ? -5 : 5) : 0)], [ex + 11, by + (face === 'sad' ? (i ? 5 : -5) : 0)]], 3.6, { seed: 244 + i });
  });
  if (o.glasses) { [-23, 23].forEach((ex, i) => ink(ctx, ellipse(ex, -492, 19, 18, 22), 3.6, { closed: true, seed: 250 + i, breaks: 0.05, taper: false })); ink(ctx, [[-5, -494], [5, -494]], 3.4, { seed: 252, taper: false }); }
  ink(ctx, spline([[2, -486], [-8, -458], [6, -454]], false, 4), 3.6, { seed: 253 });
  const my = -434;
  if (face === 'happy') shape(ctx, spline([[-20, my - 6], [18, my - 8], [6, my + 14], [-12, my + 12]], true, 6), { fill: PAL.coralD, line: 3.4, seed: 254, grain: 0, breaks: 0 });
  else if (face === 'laugh') shape(ctx, spline([[-26, my - 10], [26, my - 10], [14, my + 24], [-14, my + 24]], true, 6), { fill: PAL.coralD, line: 3.6, seed: 255, grain: 0, breaks: 0 });
  else if (face === 'hold') { const w = Math.sin(on2(t) * 40) * 2; ink(ctx, spline([[-20, my + w], [-10, my - 5 - w], [0, my + 4 + w], [10, my - 5 - w], [20, my + w]], false, 5), 4.4, { seed: 256, taper: false }); }
  else if (face === 'smug') ink(ctx, spline([[-14, my], [2, my + 5], [20, my - 9]], false, 5), 3.8, { seed: 257 });
  else if (face === 'sad') ink(ctx, spline([[-14, my + 6], [0, my - 3], [14, my + 6]], false, 5), 3.8, { seed: 258 });
  else if (face === 'wow') shape(ctx, ellipse(0, my + 2, 8, 11, 16), { fill: PAL.coralD, line: 3.2, seed: 259, grain: 0, breaks: 0 });
  else ink(ctx, spline([[-13, my - 2], [0, my + 4], [12, my - 3]], false, 5), 3.6, { seed: 260 });
  const puff = face === 'hold' ? 1.9 : 1;
  [[-40, -462], [40, -462]].forEach(([cx2, cy2], i) => shape(ctx, ellipse(cx2 * (face === 'hold' ? 1.08 : 1), cy2, 12 * puff, 8.5 * puff, 14), { fill: face === 'hold' ? PAL.coralL : PAL.pink, line: 0, grain: 0, seed: 261 + i, alpha: 0.9 }));
  if (o.armsFront) arm(ctx, [-50, -384], aL.a1, aL.a2, top, 201);
  const hand = arm(ctx, [50, -384], aR.a1, aR.a2, top, 205);
  ctx.restore();
  return [x + hand[0] * s, y + hand[1] * s];
}

// ---------- more props (added for the gold-mine film; all reusable) ----------

/** A gold bar seen three-quarter on. Centre (cx, cy), about 150 wide at s = 1. o.ghost: only a dashed outline, the bar that is not there. */
export function goldBar(ctx, cx, cy, s = 1, o = {}) {
  const P = (pts) => pts.map(([x, y]) => [cx + x * s, cy + y * s]);
  const front = P([[-75, 30], [75, 30], [58, -14], [-58, -14]]), top = P([[-58, -14], [58, -14], [44, -34], [-44, -34]]);
  if (o.ghost) { dashed(ctx, [...front, front[0]], 4, 14, 12, 0, o.color || PAL.ink); dashed(ctx, [top[3], top[2], top[1]], 4, 14, 12, 0, o.color || PAL.ink); return; }
  shape(ctx, front, { fill: PAL.mustard, line: 4, seed: o.seed || 271, grain: 0.3, breaks: 0.1 });
  shape(ctx, top, { fill: PAL.mustardL, line: 4, seed: (o.seed || 271) + 1, grain: 0.2, breaks: 0.1 });
  ink(ctx, P([[-40, 12], [-10, 12]]), 4 * s, { color: PAL.mustardD, seed: 273, taper: false });
}

/** A lump of rock. o.gold 0..1 speckles it with gold. */
export function rock(ctx, cx, cy, s = 1, o = {}) {
  const seed = o.seed || 281;
  const P = spline([[-70, 20], [-62, -22], [-24, -48], [22, -42], [64, -12], [72, 22], [20, 34], [-40, 34]].map(([x, y]) => [cx + x * s, cy + y * s]), true, 6);
  shape(ctx, P, { fill: o.fill || PAL.chromeD, line: 4.5, seed, grain: 0.5, breaks: 0.12,
    shade: [{ pts: [[cx - 80 * s, cy + 4 * s], [cx + 80 * s, cy - 6 * s], [cx + 80 * s, cy + 40 * s], [cx - 80 * s, cy + 40 * s]], color: PAL.inkSoft, alpha: 0.3 }] });
  ink(ctx, [[cx - 30 * s, cy - 20 * s], [cx - 6 * s, cy - 4 * s], [cx - 14 * s, cy + 12 * s]], 2.6, { seed: seed + 1 });
  const n = Math.round(9 * (o.gold || 0));
  for (let i = 0; i < n; i++) {
    const x = cx + (hash(i, seed) - 0.5) * 104 * s, y = cy + (hash(i, seed + 3) - 0.55) * 54 * s;
    shape(ctx, starPts(x, y, (7 + hash(i, seed + 5) * 6) * s, 4, 0.5, i), { fill: PAL.mustard, line: 0, grain: 0, seed: seed + 10 + i });
  }
}

/** A palm tree, trunk foot at (x, y), about 420 tall at s = 1. */
export function palm(ctx, x, y, s = 1, o = {}) {
  const seed = o.seed || 291, lean = (o.lean ?? 0.12) * 300 * s, top = [x + lean, y - 360 * s];
  const trunk = spline([[x - 16 * s, y], [x - 8 * s + lean * 0.4, y - 190 * s], [top[0] - 9 * s, top[1]], [top[0] + 9 * s, top[1]], [x + 10 * s + lean * 0.4, y - 190 * s], [x + 18 * s, y]], true, 5);
  shape(ctx, trunk, { fill: PAL.brownL, line: 4, seed, grain: 0.4, breaks: 0.15 });
  [[-1, -0.25], [-0.8, 0.35], [1, -0.2], [0.85, 0.4], [0.1, -0.7]].forEach(([dx, dy], i) => {
    const tip = [top[0] + dx * 190 * s, top[1] + dy * 150 * s - 20 * s], mid = [top[0] + dx * 100 * s, top[1] + dy * 60 * s - 60 * s];
    const leaf = spline([top, [mid[0], mid[1] - 22 * s], tip, [mid[0], mid[1] + 30 * s]], true, 6);
    shape(ctx, leaf, { fill: i % 2 ? PAL.avocadoD : o.leaf || PAL.tealD, line: 3.5, seed: seed + 2 + i, grain: 0.35, breaks: 0.15 });
  });
  shape(ctx, ellipse(top[0] - 8 * s, top[1] + 10 * s, 13 * s, 13 * s, 12), { fill: PAL.brown, line: 2.5, seed: seed + 9, grain: 0.1 });
}

/** A helicopter facing right. Centre of the cabin at (cx, cy), about 380 long at s = 1. */
export function helicopter(ctx, cx, cy, s = 1, t = 0, o = {}) {
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(o.tilt || 0); ctx.scale(s, s);
  shape(ctx, [[-70, -18], [-250, -34], [-250, -14], [-70, 22]], { fill: o.tail || PAL.white, line: 4, seed: 301, grain: 0.2, breaks: 0.1 });
  shape(ctx, [[-262, -78], [-238, -78], [-226, -14], [-250, -14]], { fill: RED, line: 4, seed: 302, grain: 0.2 });
  shape(ctx, spline([[-90, -10], [-70, -62], [20, -78], [96, -52], [122, 0], [96, 54], [-40, 60], [-84, 30]], true, 8), { fill: o.body || RED, line: 5, seed: 303, grain: 0.3, breaks: 0.1 });
  shape(ctx, spline([[22, -58], [84, -42], [104, -4], [34, -4]], true, 6), { fill: PAL.tealL, line: 3.5, seed: 304, grain: 0.15 });
  shape(ctx, rect(-36, -40, 44, 58), { fill: o.doorOpen ? PAL.ink : PAL.white, line: 3.5, seed: 305, grain: 0.1 });
  ink(ctx, [[-60, 60], [-70, 92]], 5, { seed: 306, taper: false }); ink(ctx, [[60, 56], [70, 92]], 5, { seed: 307, taper: false });
  ink(ctx, [[-110, 94], [118, 94]], 7, { seed: 308, taper: false });
  ink(ctx, [[10, -78], [10, -104]], 7, { seed: 309, taper: false });
  // the rotor, on twos: a long blade one drawing, a short one the next
  const k = Math.floor(t * 12) % 2 ? 1 : 0.35;
  ink(ctx, [[10 - 250 * k, -106], [10 + 250 * k, -106]], 8, { seed: 310 });
  shape(ctx, ellipse(-250, -46, k ? 10 : 30, 30, 14), { fill: null, line: 3.5, seed: 311 });
  ctx.restore();
}

/** A drilling rig: a lattice tower with its foot at (x, y), about 520 tall at s = 1. o.depth: how far the drill is in the ground, in px. */
export function rig(ctx, x, y, s = 1, o = {}, t = 0) {
  const h = 520 * s, w = 150 * s, depth = o.depth || 0;
  if (depth > 0) {
    const j = depth > 6 ? (hash(Math.floor(t * 12), 5) - 0.5) * 6 : 0;
    ink(ctx, [[x + j, y - 20 * s], [x + j, y + depth]], 14 * s, { color: PAL.inkSoft, seed: 321, taper: false, wob: 0.1 });
    shape(ctx, [[x - 20 * s + j, y + depth], [x + 20 * s + j, y + depth], [x + j, y + depth + 44 * s]], { fill: PAL.chrome, line: 3.5, seed: 322, grain: 0.2 });
  }
  shape(ctx, rect(x - w * 0.8, y - 34 * s, w * 1.6, 34 * s), { fill: PAL.brown, line: 4.5, seed: 323, grain: 0.4, breaks: 0.1 });
  const L = [x - w / 2, y - 34 * s], R = [x + w / 2, y - 34 * s], TL = [x - 22 * s, y - h], TR = [x + 22 * s, y - h];
  ink(ctx, [L, TL], 9 * s, { seed: 324, taper: false }); ink(ctx, [R, TR], 9 * s, { seed: 325, taper: false });
  for (let i = 0; i < 5; i++) {
    const u0 = i / 5, u1 = (i + 1) / 5, a = [lerp(L[0], TL[0], u0), lerp(L[1], TL[1], u0)], b = [lerp(R[0], TR[0], u1), lerp(R[1], TR[1], u1)], c = [lerp(R[0], TR[0], u0), lerp(R[1], TR[1], u0)];
    ink(ctx, [a, b], 5 * s, { seed: 326 + i, color: o.color || RED, taper: false }); ink(ctx, [a, c], 5 * s, { seed: 332 + i, taper: false });
  }
  shape(ctx, rect(x - 34 * s, y - h - 30 * s, 68 * s, 30 * s), { fill: PAL.mustard, line: 4, seed: 340, grain: 0.3 });
  shape(ctx, rect(x - w * 1.15, y - 130 * s, w * 0.6, 96 * s), { fill: PAL.blue, line: 4, seed: 341, grain: 0.3, breaks: 0.12 });
}

/** A sheet of paper with a slab title and ruled lines. Centre (cx, cy), w wide. */
export function doc(ctx, cx, cy, w, str, o = {}) {
  const h = w * 1.3;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(o.rot || 0);
  shape(ctx, rect(-w / 2 + 12, -h / 2 + 14, w, h), { fill: PAL.ink, line: 0, off: [0, 0], grain: 0, alpha: 0.2 });
  shape(ctx, rect(-w / 2, -h / 2, w, h), { fill: o.fill || PAL.white, line: 4.5, seed: o.seed || 351, grain: 0.2, breaks: 0.12 });
  if (str) { const f = fit(ctx, str, '{px}px Slab', w * 0.19, w * 0.8, 1, 12); text(ctx, str, 0, -h * 0.3, { font: f.font, fill: o.ink || PAL.ink, align: 'center', seed: 352 }); }
  const n = o.lines ?? 5;
  for (let i = 0; i < n; i++) ink(ctx, [[-w * 0.36, -h * 0.16 + i * h * 0.115], [w * (i % 3 === 2 ? 0.1 : 0.36), -h * 0.16 + i * h * 0.115]], 4, { seed: 353 + i, taper: false, color: PAL.inkSoft, breaks: 0.1 });
  ctx.restore();
}

/** A wall clock. o.turn: the minute hand's turn, in turns. */
export function clock(ctx, cx, cy, r, o = {}) {
  shape(ctx, ellipse(cx, cy, r, r, 40), { fill: o.fill || PAL.white, line: Math.max(4, r * 0.09), seed: 361, grain: 0.15, breaks: 0.06 });
  for (let i = 0; i < 12; i++) { const a = i * TAU / 12; ink(ctx, [[cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78], [cx + Math.cos(a) * r * 0.9, cy + Math.sin(a) * r * 0.9]], i % 3 ? 3 : 6, { seed: 362 + i, taper: false }); }
  const m = (o.turn || 0) * TAU - Math.PI / 2, hh = m / 12 - Math.PI / 2 + 1;
  ink(ctx, [[cx, cy], [cx + Math.cos(hh) * r * 0.45, cy + Math.sin(hh) * r * 0.45]], r * 0.09, { seed: 375, taper: false });
  ink(ctx, [[cx, cy], [cx + Math.cos(m) * r * 0.7, cy + Math.sin(m) * r * 0.7]], r * 0.06, { seed: 376, color: RED, taper: false });
  shape(ctx, ellipse(cx, cy, r * 0.07, r * 0.07, 10), { fill: PAL.ink, line: 0, off: [0, 0], grain: 0 });
}

/** A magnifying glass. Lens centre (cx, cy), radius r; the handle goes down-right. */
export function magnifier(ctx, cx, cy, r, o = {}) {
  const a = o.ang ?? 0.8;
  ink(ctx, [[cx + Math.cos(a) * r, cy + Math.sin(a) * r], [cx + Math.cos(a) * r * 2.3, cy + Math.sin(a) * r * 2.3]], r * 0.3, { seed: 381, taper: false, color: PAL.brown });
  shape(ctx, ellipse(cx, cy, r, r, 36), { fill: o.glass === null ? null : o.glass || PAL.tealL, line: r * 0.16, seed: 382, grain: 0.1, breaks: 0.04, alpha: o.alpha ?? 0.9 });
  ink(ctx, ellipse(cx, cy, r * 0.66, r * 0.66, 20, Math.PI * 1.05, Math.PI * 1.45), r * 0.07, { color: PAL.white, seed: 383 });
}

/** A speech bubble holding one or two short lines, its tail pointing at (tx, ty). */
export function bubble(ctx, cx, cy, str, px, tx, ty, o = {}) {
  const f = fit(ctx, str, '600 {px}px Jost', px, o.maxW || 420, 2, px * 0.6);
  const w = Math.max(...f.lines.map((l) => measure(ctx, l, f.font))) + f.px * 1.6, h = f.lines.length * f.px * 1.2 + f.px * 1.1;
  const side = tx < cx ? -1 : 1;
  shape(ctx, [[cx + side * w * 0.12, cy + h * 0.3], [tx, ty], [cx + side * w * 0.34, cy + h * 0.3]], { fill: o.fill || PAL.white, line: 4.5, seed: 391, grain: 0.1, breaks: 0.05 });
  shape(ctx, rrect(cx - w / 2, cy - h / 2, w, h, h * 0.36), { fill: o.fill || PAL.white, line: 4.5, seed: 392, grain: 0.12, breaks: 0.08 });
  shape(ctx, [[cx + side * w * 0.14, cy + h * 0.36], [cx + side * w * 0.23, cy + h * 0.52], [cx + side * w * 0.32, cy + h * 0.36]], { fill: o.fill || PAL.white, line: 0, off: [0, 0], grain: 0 });
  f.lines.forEach((l, i) => text(ctx, l, cx, cy - (f.lines.length - 1) * f.px * 0.6 + i * f.px * 1.2 + f.px * 0.34, { font: f.font, fill: o.ink || PAL.ink, align: 'center', seed: 393 + i }));
}

/** A chart: axes in a w × h box whose bottom-left is (x, y), and a line through pts (0..1 units) drawn up to u. */
export function chart(ctx, x, y, w, h, pts, u = 1, o = {}) {
  ink(ctx, [[x, y - h], [x, y], [x + w, y]], 7, { seed: 401, taper: false });
  for (let i = 1; i < 4; i++) ink(ctx, [[x, y - h * i / 4], [x + w, y - h * i / 4]], 2, { seed: 402 + i, color: o.grid || PAL.inkSoft, breaks: 0.3, alpha: 0.4, taper: false });
  const P = pts.map(([a, b]) => [x + a * w, y - b * h]);
  if (u > 0.01) {
    ink(ctx, P, 12, { seed: 406, color: o.color || RED, upto: Math.min(1, u), taper: false, wob: 0.15 });
    const tip = pointAt(P, Math.min(1, u));
    if (o.head !== false) shape(ctx, xform([[0, 0], [-40, -24], [-28, 0], [-40, 24]], tip.x + Math.cos(tip.a) * 12, tip.y + Math.sin(tip.a) * 12, tip.a), { fill: o.color || RED, line: 3.5, seed: 407, grain: 0.15, breaks: 0 });
  }
}

/** A hard hat for a person drawn at feet (x, y) and scale s. */
export function hardHat(ctx, x, y, s, fill = PAL.mustard) {
  shape(ctx, [...ellipse(x, y - 528 * s, 66 * s, 54 * s, 20, Math.PI, TAU), [x + 66 * s, y - 528 * s], [x - 66 * s, y - 528 * s]], { fill, line: 4 * Math.max(0.7, s), seed: 411, grain: 0.25, breaks: 0.1 });
  shape(ctx, rrect(x - 82 * s, y - 534 * s, 164 * s, 16 * s, 7 * s), { fill, line: 3.5 * Math.max(0.7, s), seed: 412, grain: 0.2, breaks: 0.1 });
}

/** A loose blob of land in a w × h box at (x, y), for a map of nowhere in particular. Returns a function from 0..1 units to px. */
export function land(ctx, x, y, w, h, fill, o = {}) {
  const B = o.outline || [[0.06, 0.3], [0.24, 0.1], [0.5, 0.16], [0.7, 0.06], [0.94, 0.24], [0.9, 0.52], [0.98, 0.78], [0.7, 0.92], [0.46, 0.8], [0.2, 0.9], [0.04, 0.62]];
  const P = spline(B.map(([u, v]) => [x + u * w, y + v * h]), true, 6);
  shape(ctx, move(P, 12, 14), { fill: PAL.ink, line: 0, off: [0, 0], grain: 0, alpha: 0.18 });
  shape(ctx, P, { fill, line: 5.5, seed: o.seed || 421, grain: 0.4, breaks: 0.18 });
  return (u, v) => [x + u * w, y + v * h];
}

/** Colour-block wipe on the front layer: covers before t0, reveals after it. */
export function wipe(ctx, t, t0, W, H, color, dir = 'up', d = 0.22) {
  if (t < t0 - d || t > t0 + d) return;
  const cover = eio(seg(t, t0 - d, t0)), reveal = eio(seg(t, t0, t0 + d));
  let r;
  if (dir === 'up') r = [0, H * (1 - cover) - H * reveal, W, H];
  else if (dir === 'left') r = [W * (1 - cover) - W * reveal, 0, W, H];
  else r = [-W * (1 - cover) + W * reveal, 0, W, H];
  shape(ctx, rect(r[0], r[1], r[2], r[3]), { fill: color, line: 0, off: [0, 0], grain: 0.3 });
}

export { PAL, shape, ink, plane, text, fit, ellipse, rect, rrect, spline, xform, move, path, starPts, sparkle, rays, reg, seg, clamp, lerp, eo, eio, ss, back, hash, TAU, dashed, pointAt, subpath, measure, arrow };
