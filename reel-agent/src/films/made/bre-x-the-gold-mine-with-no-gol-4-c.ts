// @ts-nocheck
// "The gold mine with no gold": the Bre-X story, in the Mid-century Cartoon style from
// Lemo-Opuscar. Hand-staged for one take (version 4-C): every time below is a word time from
// that take's clean cut, so the picture lands on the words.
import { setClock } from '../../toon/toon.js';
import {
  PAL, RED, REDD, NAVY, NAVYD, SLAB, JOST, OLEO, pop, go, on2, at, room, title, script, label, card, stamp, coin, pin, person, wipe,
  goldBar, rock, palm, helicopter, rig, doc, clock, magnifier, bubble, chart, hardHat, land,
  shape, ink, plane, text, ellipse, rect, rrect, spline, starPts, sparkle, rays, seg, clamp, lerp, eo, eio, back, hash, TAU, dashed, pointAt, measure,
} from '../../toon/kit';

// Scene starts (seconds). One scene per sentence of the take.
const S = { hook: 0, penny: 3.67, found: 6.99, crazy: 14.64, worth: 16.11, drill: 19.01, heli: 23.59, none: 28.55, trick: 31.47, salt: 32.33, gone: 37.06, audit: 39.78, close: 44.3, end: 47 };

/** When the speaker is on screen, and how. Read by the composition. */
export const face = [
  { from: S.hook, to: S.penny, mode: 'cutout', cx: 0.5, cy: 0.6, r: 0.33, fill: PAL.mustard },
  { from: S.crazy, to: S.worth, mode: 'circle', cx: 0.5, cy: 0.58, r: 0.3, fill: PAL.paper },
  { from: S.gone, to: 39.0, mode: 'circle', cx: 0.5, cy: 0.55, r: 0.34, fill: PAL.paper },
  { from: S.close, to: S.end, mode: 'cutout', cx: 0.5, cy: 0.62, r: 0.32, fill: REDD },
];

/** Sound cues. Sparse. */
export const sfx = [
  { t: 1.81, kind: 'pop' },
  { t: S.found, kind: 'whoosh' },
  { t: 11.4, kind: 'ding' },
  { t: S.worth, kind: 'rise' },
  { t: 17.6, kind: 'coin' },
  { t: S.drill, kind: 'whoosh' },
  { t: 20.89, kind: 'tick' },
  { t: 26.95, kind: 'fall' },
  { t: 30.67, kind: 'thud' },
  { t: S.trick, kind: 'whoosh' },
  { t: 35.33, kind: 'thud' },
  { t: 38.75, kind: 'thud' },
  { t: 42.5, kind: 'slice' },
  { t: 44.97, kind: 'thud' },
];

// The cast: each a fixed look, reused whenever they return.
const GEO = { top: PAL.white, pants: PAL.kraftD, glasses: true };
const GEO2 = { top: PAL.coral, pants: NAVY, hairStyle: 'side', hair: PAL.brown };
const BOSS = { top: NAVY, pants: NAVYD, tie: RED, hairStyle: 'side', hair: PAL.chromeD };
const AUDITOR = { top: PAL.plum, pants: PAL.inkSoft, tie: PAL.mustard, glasses: true, hairStyle: 'side' };
const CHEER = { armL: { a1: 3.7, a2: 4.4 }, armR: { a1: -0.55, a2: -1.25 } };
const SHRUG = { armL: { a1: 2.2, a2: 3.9 }, armR: { a1: 0.95, a2: -0.75 } };
const FOLDED = { armL: { a1: 1.2, a2: -0.5 }, armR: { a1: 1.95, a2: 3.6 }, armsFront: true };

const sunburst = (ctx, t, cx, cy, W, H, a, b, n = 28) => {
  plane(ctx, rect(0, 0, W, H), a, { grain: 0.3 });
  rays(ctx, cx, cy, n, H * 1.3, b, { rot: t * 0.12, alpha: 0.9 });
};
/** A stamp that lands: big, then down to size. */
const slam = (ctx, t, t0, x, y, str, px, o = {}) => at(ctx, x, y, t < t0 ? 0 : lerp(2.4, 1, eo(seg(t, t0, t0 + 0.18))), 0, () => stamp(ctx, 0, 0, str, px, { fill: PAL.paper, rot: -0.07, ...o }));
/** Where a person's left hand ends up, for something to be held in it. */
const leftHand = (x, y, s, a) => [x + s * (-50 + 100 * Math.cos(a.a1) + 104 * Math.cos(a.a2)), y + s * (-384 + 100 * Math.sin(a.a1) + 104 * Math.sin(a.a2))];

/** The ground cut open: grass on top, earth with strata and stones below. */
function earth(ctx, W, H, y0, o = {}) {
  plane(ctx, rect(0, y0, W, H - y0), o.fill || PAL.brown, { grain: 0.5 });
  plane(ctx, rect(0, y0 + (H - y0) * 0.42, W, H), o.deep || '#5E3822', { grain: 0.5, alpha: 0.55 });
  for (let i = 0; i < 3; i++) {
    const y = y0 + 90 + i * 130, P = []; for (let k = 0; k <= 12; k++) P.push([k * W / 12, y + Math.sin(k * 1.3 + i * 2) * 14]);
    ink(ctx, P, 4, { seed: 500 + i, color: PAL.brownL, breaks: 0.35, alpha: 0.7, taper: false });
  }
  for (let i = 0; i < 14; i++) shape(ctx, ellipse(W * hash(i, 61), y0 + 50 + (H - y0 - 80) * hash(i, 62), 10 + 14 * hash(i, 63), 7 + 8 * hash(i, 64), 10), { fill: PAL.kraft, line: 0, grain: 0.2, seed: 510 + i, alpha: 0.6 });
  plane(ctx, rect(0, y0 - 6, W, 30), o.grass || PAL.avocado, { grain: 0.4 });
  ink(ctx, [[-20, y0 - 6], [W * 0.34, y0 - 6]], 5, { seed: 530, breaks: 0.1 });
  ink(ctx, [[W * 0.4, y0 - 6], [W * 0.8, y0 - 6]], 5, { seed: 531, breaks: 0.15 });
  ink(ctx, [[W * 0.85, y0 - 6], [W + 20, y0 - 6]], 5, { seed: 532 });
}
/** A pile of gold bars, or the outline of the pile that was never there. */
function goldPile(ctx, cx, cy, s, o = {}) {
  [[-80, 40], [80, 40], [0, 40], [-40, -22], [40, -22], [0, -84]].forEach(([dx, dy], i) => goldBar(ctx, cx + dx * s, cy + dy * s, s, { seed: 540 + i * 3, ghost: o.ghost, color: o.color }));
}

// 0.0  "How did this company fake a $6 billion gold mine?"
function hook(ctx, t, W, H) {
  sunburst(ctx, t, W / 2, H * 0.6, W, H, PAL.teal, PAL.tealL);
  plane(ctx, rect(0, H * 0.86, W, H * 0.14), PAL.tealD, { grain: 0.35 });
  script(ctx, 'How did this company', W / 2, 180, 90, seg(t, 0.1, 0.6), { fill: PAL.white });
  // FAKE lands first, then the number it faked
  slam(ctx, t, 1.36, W / 2, 320, 'FAKE?', 130, { rot: -0.08 });
  at(ctx, W / 2, 540, pop(t, 1.81), -0.02, () => text(ctx, '$6 BILLION', 0, 0, { font: SLAB(140), fill: PAL.paper, plate: PAL.ink, align: 'center', maxW: 980 }));
  at(ctx, W / 2, 690, pop(t, 2.51), 0.02, () => card(ctx, 0, 0, 'gold mine', 56, { star: PAL.mustardD }));
  // the gold either side of the speaker
  [[150, 900, 2.0], [930, 900, 2.15]].forEach(([x, y, t0], i) => at(ctx, x, y, pop(t, t0, 0.3), 0, () => {
    shape(ctx, starPts(0, -20, 140, 14, 0.78, on2(t) * 0.3 + i), { fill: PAL.mustardL, line: 0, grain: 0.2, seed: 560 + i });
    goldPile(ctx, 0, 0, 0.56);
  }));
  [[60, 1180, 40], [1020, 1140, 32], [80, 1480, 30], [1000, 1440, 44]].forEach(([x, y, r], i) => sparkle(ctx, x, y, r * (0.7 + 0.3 * Math.sin(on2(t) * 5 + i * 2)), { fill: PAL.white, rot: i }));
}

// 3.67  "It started as a tiny Calgary penny stock that no one had heard of."
function penny(ctx, t, W, H) {
  plane(ctx, rect(0, 0, W, H), PAL.paper, { grain: 0.3 });
  plane(ctx, rect(0, 0, W, 250), PAL.blueL, { grain: 0.3 });
  plane(ctx, rect(0, 1240, W, H - 1240), PAL.paperD, { grain: 0.35 });
  ink(ctx, [[-20, 1240], [W * 0.5, 1240]], 5, { seed: 601, breaks: 0.12 }); ink(ctx, [[W * 0.56, 1240], [W + 20, 1240]], 5, { seed: 602, breaks: 0.1 });
  script(ctx, 'It started as', W / 2, 175, 112, seg(t, S.penny + 0.05, S.penny + 0.5), { fill: NAVY });
  // a very small coin
  at(ctx, 190, 490, pop(t, 4.45, 0.25), 0, () => {
    shape(ctx, starPts(0, 0, 150, 12, 0.8, on2(t) * 0.3), { fill: PAL.mustardL, line: 0, grain: 0.2, seed: 604 });
    shape(ctx, ellipse(0, 0, 84, 84, 30), { fill: PAL.kraft, line: 5, seed: 603, grain: 0.3, breaks: 0.12 });
    ink(ctx, ellipse(0, 0, 64, 64, 24), 2.5, { closed: true, color: PAL.brown, breaks: 0.3, seed: 605 });
    text(ctx, '1¢', 0, 27, { font: SLAB(74), fill: PAL.brown, align: 'center' });
  });
  at(ctx, 660, 490, pop(t, 5.19), 0.02, () => card(ctx, 0, 0, 'a tiny penny stock', 56, { star: PAL.kraftD }));
  // Calgary, somewhere in Canada
  let P = null;
  at(ctx, 0, 0, t >= 4.55 ? 1 : 0, 0, () => { P = land(ctx, 70, 760, 560, 440, PAL.avocadoL); });
  if (P) { const c = P(0.42, 0.56);
    at(ctx, c[0], c[1], pop(t, 4.77), 0, () => pin(ctx, 0, 0, 1.5));
    at(ctx, c[0] + 40, c[1] + 120, pop(t, 4.98), -0.02, () => card(ctx, 0, 0, 'CALGARY', 54)); }
  // nobody had heard of it
  const unsure = t > 6.2;
  at(ctx, 870, 1420, pop(t, 5.6, 0.3), 0, () => person(ctx, 0, 0, 1.22, { top: PAL.teal, pants: PAL.brown, face: unsure ? 'sad' : 'neutral', ...(unsure ? SHRUG : {}) }, t));
  [[740, 800, 6.05, -0.2], [1010, 780, 6.25, 0.18], [880, 700, 6.45, 0.02]].forEach(([x, y, t0, r], i) =>
    at(ctx, x, y, pop(t, t0, 0.2), r, () => text(ctx, '?', 0, 0, { font: OLEO(160), fill: RED, plate: PAL.ink, align: 'center', seed: 610 + i })));
}

// 6.99  "Then its chief geologist said that they had found the biggest gold deposit ever, buried in the jungles of Indonesia."
function found(ctx, t, W, H) {
  const gy = 1000;
  plane(ctx, rect(0, 0, W, gy), PAL.tealL, { grain: 0.3 });
  shape(ctx, ellipse(900, 380, 110, 110, 40), { fill: PAL.mustardL, line: 0, grain: 0.2, seed: 701 });
  rays(ctx, 900, 380, 16, 230, PAL.mustardL, { rot: t * 0.1, alpha: 0.5, r0: 140 });
  palm(ctx, 720, gy, 0.62, { seed: 705, lean: -0.08, leaf: PAL.teal });
  palm(ctx, 95, gy, 1.0, { seed: 711 }); palm(ctx, 1000, gy, 0.86, { seed: 721, lean: -0.14 });
  earth(ctx, W, H, gy);
  at(ctx, W / 2, 150, pop(t, S.found + 0.2), 0, () => label(ctx, 'chief geologist said', 0, 0, 46));
  // the find, underground
  const g = pop(t, 11.4, 0.34);
  at(ctx, W / 2 + 90, 1262, g, 0, () => {
    shape(ctx, starPts(0, -10, 250, 18, 0.8, on2(t) * 0.25), { fill: PAL.mustardL, line: 0, grain: 0.2, seed: 730 });
    goldPile(ctx, 0, 0, 1.05);
  });
  if (g > 0.9) [[360, 1180], [900, 1130], [400, 1340], [880, 1350]].forEach(([x, y], i) => sparkle(ctx, x, y, 34 * (0.6 + 0.4 * Math.sin(on2(t) * 7 + i * 2)), { fill: PAL.white, rot: i }));
  at(ctx, W / 2 + 20, 1405, pop(t, 11.9), -0.01, () => card(ctx, 0, 0, 'biggest gold deposit ever', 44, { star: PAL.mustardD }));
  // two geologists, very pleased
  const said = t > 9.1;
  person(ctx, 300, gy, 0.92, { ...GEO, face: said ? 'happy' : 'neutral', armR: said ? { a1: 0.75, a2: 1.15 } : undefined }, t);
  hardHat(ctx, 300, gy, 0.92);
  person(ctx, 520, gy, 0.86, { ...GEO2, face: t > 9.7 ? 'laugh' : 'neutral', ...(t > 9.7 ? CHEER : {}) }, t);
  hardHat(ctx, 520, gy, 0.86, PAL.white);
  at(ctx, 470, 320, pop(t, 8.89), 0, () => bubble(ctx, 0, 0, 'We found gold!', 62, -130, 190, { maxW: 460 }));
  at(ctx, 880, gy, pop(t, 13.79), 0, () => pin(ctx, 0, 0, 1.25));
  at(ctx, 820, 790, pop(t, 13.99), 0.03, () => card(ctx, 0, 0, 'INDONESIA', 46));
}

// 14.64  "The stock went crazy." (speaker reaction — circle)
function crazy(ctx, t, W, H) {
  sunburst(ctx, t, W / 2, H * 0.42, W, H, RED, PAL.coral);
  plane(ctx, rect(0, H * 0.86, W, H * 0.14), REDD, { grain: 0.35 });
  script(ctx, 'The stock', W / 2, 180, 112, seg(t, S.crazy + 0.05, S.crazy + 0.45), { fill: PAL.paper });
  at(ctx, W / 2, 380, pop(t, 15.17), -0.02, () => text(ctx, 'WENT CRAZY', 0, 0, { font: SLAB(140), fill: PAL.mustard, plate: PAL.ink, align: 'center', maxW: 980 }));
  [[90, 760, 40], [990, 720, 34], [120, 1360, 30], [980, 1340, 44]].forEach(([x, y, r], i) => sparkle(ctx, x, y, r * (0.7 + 0.3 * Math.sin(on2(t) * 5 + i * 2)), { fill: PAL.white, rot: i }));
}

// 16.11  "The company was suddenly worth over $6 billion."
function worth(ctx, t, W, H) {
  sunburst(ctx, t, W / 2, H * 0.42, W, H, PAL.mustardL, PAL.mustard, 24);
  plane(ctx, rect(0, H * 0.86, W, H * 0.14), PAL.mustardD, { grain: 0.35 });
  script(ctx, 'The company', W / 2, 170, 104, seg(t, S.worth + 0.05, S.worth + 0.45), { fill: RED });
  shape(ctx, rrect(110, 360, 860, 470, 24), { fill: PAL.white, line: 5, seed: 801, grain: 0.15, breaks: 0.1 });
  chart(ctx, 170, 790, 740, 380, [[0, 0.06], [0.18, 0.09], [0.34, 0.07], [0.48, 0.14], [0.6, 0.28], [0.72, 0.52], [0.85, 0.8], [1, 1.03]], eo(seg(t, 16.3, 17.4)));
  // investors
  const happy = t > 16.6;
  person(ctx, 210, 1440, 0.78, { top: PAL.avocado, pants: PAL.inkSoft, tie: PAL.mustard, face: happy ? 'laugh' : 'neutral', ...(happy ? CHEER : {}), shake: happy ? 5 : 0 }, t);
  person(ctx, 870, 1440, 0.78, { top: PAL.plum, pants: NAVY, hairStyle: 'side', hair: PAL.brown, face: happy ? 'wow' : 'neutral', ...(t > 16.9 ? CHEER : {}) }, t);
  // what it was suddenly worth
  at(ctx, W / 2, 1000, pop(t, 17.5, 0.32), -0.04, () => {
    shape(ctx, starPts(0, 0, 320, 16, 0.8, on2(t) * 0.3), { fill: RED, line: 5.5, seed: 810, grain: 0.3, breaks: 0.08 });
    label(ctx, 'suddenly worth over', 0, -108, 26, { fill: PAL.paper });
    const n = 6 * eo(seg(t, 17.5, 18.5));
    text(ctx, '$' + (n >= 5.95 ? '6' : n.toFixed(1)), 0, 48, { font: SLAB(178), fill: PAL.paper, plate: PAL.ink, align: 'center' });
    text(ctx, 'BILLION', 0, 128, { font: SLAB(72), fill: PAL.mustardL, plate: PAL.ink, align: 'center' });
  });
}
function worthFront(ctx, t, W, H) {
  for (let i = 0; i < 14; i++) {
    const t0 = 17.9 + i * 0.06, u = seg(t, t0, t0 + 0.95);
    if (u <= 0 || u >= 1) continue;
    coin(ctx, W * (0.06 + 0.88 * hash(i, 9)), lerp(-60, H * 1.02, u * u), 54, { squash: 0.35 + 0.65 * Math.abs(Math.cos(on2(t) * 9 + i)), seed: 820 + i });
  }
}

// 19.01  "Then a big mining company came out to drill at the site themselves before buying it."
function drill(ctx, t, W, H) {
  const gy = 1000;
  plane(ctx, rect(0, 0, W, gy), PAL.mustardL, { grain: 0.3 });
  palm(ctx, 60, gy, 0.84, { seed: 1105 }); palm(ctx, 1030, gy, 0.74, { seed: 1115, lean: -0.12 });
  earth(ctx, W, H, gy);
  at(ctx, W / 2, 170, pop(t, S.drill + 0.4), -0.01, () => card(ctx, 0, 0, 'a big mining company', 52, { star: RED }));
  // where the gold is meant to be
  dashed(ctx, ellipse(W / 2, 1330, 260, 120, 40).concat([[W / 2 + 260, 1330]]), 6, 22, 16, 0, PAL.paper);
  [[400, 1350, 21.1, -0.15], [545, 1320, 21.35, 0.05], [690, 1355, 21.6, 0.2]].forEach(([x, y, t0, r], i) =>
    at(ctx, x, y, pop(t, t0, 0.2), r, () => text(ctx, '?', 0, 0, { font: OLEO(140), fill: PAL.paper, plate: PAL.ink, align: 'center', seed: 1120 + i })));
  const d = lerp(0, 270, eio(seg(t, 21.3, 23.0)));
  at(ctx, W / 2, gy, pop(t, 20.89, 0.35), 0, () => rig(ctx, 0, 0, 1.08, { depth: d }, t));
  person(ctx, 200, gy, 0.98, { ...BOSS, face: 'neutral', ...FOLDED }, t); hardHat(ctx, 200, gy, 0.98, PAL.white);
  person(ctx, 890, gy, 0.92, { top: PAL.teal, pants: PAL.blueD, face: t > 21.0 ? 'happy' : 'neutral', armL: t > 21.0 ? { a1: 3.5, a2: 3.3 } : undefined }, t); hardHat(ctx, 890, gy, 0.92, RED);
  at(ctx, W / 2, 330, pop(t, 22.55), 0, () => card(ctx, 0, 0, 'before buying it', 48, { star: NAVY }));
}

// 23.59  "And right before the results came out, the company's chief geologist fell out of a helicopter."
function heli(ctx, t, W, H) {
  plane(ctx, rect(0, 0, W, H), PAL.blueL, { grain: 0.3 });
  [[150, 280, 1.2], [820, 220, 0.9], [560, 560, 1.0]].forEach(([x, y, s], i) => shape(ctx, spline([[x - 130 * s, y], [x - 80 * s, y - 46 * s], [x, y - 60 * s], [x + 90 * s, y - 40 * s], [x + 140 * s, y], [x + 60 * s, y + 20 * s], [x - 70 * s, y + 20 * s]], true, 6), { fill: PAL.white, line: 0, grain: 0.15, seed: 1301 + i }));
  script(ctx, 'right before the results', W / 2, 180, 74, seg(t, S.heli + 0.3, S.heli + 1.0), { fill: PAL.ink });
  // the jungle below
  plane(ctx, rect(0, 1330, W, H - 1330), PAL.tealD, { grain: 0.4 });
  for (let i = 0; i < 7; i++) palm(ctx, 40 + i * 170 + (i % 2) * 30, 1720, 1.0 + 0.12 * (i % 3), { seed: 1320 + i * 11, lean: i % 2 ? -0.1 : 0.12, leaf: i % 2 ? PAL.teal : PAL.tealD });
  // results pending
  const fade = 1 - seg(t, 25.6, 26.2);
  if (fade > 0) at(ctx, 250, 1120, pop(t, 24.48) * fade, -0.05, () => {
    doc(ctx, 0, 0, 340, 'RESULTS', {});
    shape(ctx, starPts(96, 150, 62, 14, 0.82, 0.2), { fill: RED, line: 4, seed: 1210, grain: 0.3, breaks: 0.1 });
    text(ctx, 'soon', 96, 162, { font: OLEO(36), fill: PAL.paper, align: 'center', rot: -0.12 });
  });
  if (fade > 0) at(ctx, 830, 1100, pop(t, 24.7) * fade, 0, () => clock(ctx, 0, 0, 130, { turn: Math.floor((t - S.heli) * 6) / 14 }));
  // the helicopter, and the fall
  const hx = lerp(-260, 560, eo(seg(t, 25.3, 26.9))), hy = 430 + Math.sin(on2(t) * 5) * 10, out = t >= 26.91;
  helicopter(ctx, hx, hy, 0.9, t, { tilt: 0.04, doorOpen: out });
  if (out) {
    const u = seg(t, 26.91, 28.4), x = hx - 40 - 60 * u, y = lerp(hy + 70, 1330, u * u);
    dashed(ctx, [[x + 10, hy + 90], [x + 4, Math.max(hy + 100, y - 150)]], 6, 18, 16, 0, PAL.white);
    if (u < 1) { ctx.save(); ctx.translate(x, y); ctx.rotate(-0.5 + u * 2.4); person(ctx, 0, 110, 0.4, { ...GEO, face: 'wow', shadow: false, ...CHEER }, t); ctx.restore(); }
    at(ctx, hx + 190, hy - 150, pop(t, 27.0, 0.2), 0.15, () => text(ctx, '!', 0, 0, { font: SLAB(170), fill: RED, plate: PAL.ink, align: 'center', seed: 1310 }));
  }
  const landp = seg(t, 28.3, 28.55);
  if (landp > 0 && landp < 1) [[-70, -30], [0, -70], [70, -30], [-30, 10], [40, 0]].forEach(([dx, dy], i) => sparkle(ctx, hx - 100 + dx * (1 + landp), 1340 + dy * (1 + landp), 40 * (1 - landp), { fill: PAL.avocadoL, rot: i }));
  at(ctx, 300, 760, pop(t, 27.64), 0.01, () => card(ctx, 0, 0, 'out of a helicopter', 50, { star: PAL.tealD }));
}

// 28.55  "And the results were: the drilling found no gold."
function none(ctx, t, W, H) {
  const gy = 560;
  plane(ctx, rect(0, 0, W, gy), PAL.mustardL, { grain: 0.3 });
  earth(ctx, W, H, gy);
  at(ctx, W / 2, 180, pop(t, S.none + 0.35), 0, () => label(ctx, 'the drilling found', 0, 0, 50));
  rig(ctx, W / 2, gy, 0.6, { depth: lerp(380, 560, eio(seg(t, S.none, 30.2))) }, t);
  // the hole where the gold was meant to be
  at(ctx, W / 2 + 200, 1240, pop(t, 29.3, 0.25), 0, () => goldPile(ctx, 0, 0, 0.95, { ghost: true, color: PAL.paper }));
  at(ctx, 300, 1280, pop(t, 29.6, 0.25), 0, () => rock(ctx, 0, 0, 1.3, { seed: 1501 }));
  slam(ctx, t, 30.67, W / 2, 850, 'NO GOLD', 170, { rot: -0.08 });
}

// 31.47  "The trick was simple." (a quick bold title between the fall and the reveal)
function trick(ctx, t, W, H) {
  sunburst(ctx, t, W / 2, H * 0.55, W, H, RED, PAL.coral);
  plane(ctx, rect(0, H * 0.86, W, H * 0.14), REDD, { grain: 0.35 });
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W * clamp(seg(t, S.trick + 0.05, S.trick + 0.45) * 1.1), 420); ctx.clip();
  text(ctx, 'The trick', W / 2, 300, { font: OLEO(170), fill: PAL.paper, plate: PAL.ink, align: 'center', seed: 901 });
  ctx.restore();
  at(ctx, W / 2, 560, pop(t, 31.91), -0.02, () => text(ctx, 'WAS SIMPLE.', 0, 0, { font: SLAB(140), fill: PAL.mustard, plate: PAL.ink, align: 'center', maxW: 980 }));
  [[90, 820, 40], [990, 780, 34], [90, 1360, 30], [990, 1340, 44]].forEach(([x, y, r], i) => sparkle(ctx, x, y, r * (0.7 + 0.3 * Math.sin(on2(t) * 5 + i * 2)), { fill: PAL.white, rot: i }));
}

// 32.33  "The geologist has been sprinkling gold dust into the rock samples before anyone tested them."
function salt(ctx, t, W, H) {
  room(ctx, W, H, PAL.blueL, PAL.blue, 1210);
  at(ctx, W / 2, 170, pop(t, S.salt + 0.2), -0.01, () => card(ctx, 0, 0, 'the geologist', 52, { star: NAVY }));
  // the bench and the samples
  shape(ctx, rect(170, 1166, 26, 250), { fill: PAL.brownL, line: 4, seed: 1001, grain: 0.3 });
  shape(ctx, rect(604, 1166, 26, 250), { fill: PAL.brownL, line: 4, seed: 1002, grain: 0.3 });
  shape(ctx, rrect(120, 1120, 560, 48, 12), { fill: PAL.brown, line: 5, seed: 1003, grain: 0.4, breaks: 0.1 });
  [240, 400, 560].forEach((x, i) => rock(ctx, x, 1084, 1.0, { seed: 1010 + i * 20, gold: seg(t, 33.6 + i * 0.25, 35.1 + i * 0.2) }));
  at(ctx, 400, 1300, pop(t, 34.81), 0, () => label(ctx, 'rock samples', 0, 0, 40, { fill: PAL.paper }));
  // the geologist, shaker in hand
  const shaking = t > 33.2 && t < 35.3, armL = { a1: 3.42 + (shaking ? Math.sin(on2(t) * 26) * 0.05 : 0), a2: 3.25 };
  const reach = go(t, 32.7, 33.2), a = { a1: lerp(1.85, armL.a1, reach), a2: lerp(1.68, armL.a2, reach) };
  person(ctx, 850, 1420, 1.3, { ...GEO, face: t > 32.9 ? 'smug' : 'neutral', armL: a, armsFront: true, blink: t > 34.1 && t < 34.22 ? 1 : 0 }, t);
  hardHat(ctx, 850, 1420, 1.3);
  const h = leftHand(850, 1420, 1.3, a);
  if (reach > 0.4) {
    ctx.save(); ctx.translate(h[0] - 14, h[1] - 6); ctx.rotate(-2.2 + (shaking ? Math.sin(on2(t) * 26) * 0.12 : 0.5 * (1 - reach)));
    shape(ctx, rrect(-26, -52, 52, 84, 12), { fill: PAL.chrome, line: 4, seed: 1040, grain: 0.2 });
    shape(ctx, rrect(-28, -70, 56, 24, 8), { fill: PAL.mustard, line: 4, seed: 1041, grain: 0.2 });
    ctx.restore();
  }
  if (shaking) for (let i = 0; i < 26; i++) {
    const u = (t * 1.5 + i * 0.137) % 1, x = h[0] - 60 + (hash(i, 71) - 0.62) * 420 * u, y = lerp(h[1] + 30, 1066, Math.pow(u, 1.5));
    shape(ctx, starPts(x, y, 6 + 6 * hash(i, 72), 4, 0.5, i + t * 3), { fill: PAL.mustard, line: 0, grain: 0, seed: 1050 + i });
  }
  at(ctx, 300, 640, pop(t, 33.55), -0.03, () => card(ctx, 0, 0, 'gold dust', 56, { star: PAL.mustardD }));
  slam(ctx, t, 35.33, 330, 860, 'BEFORE TESTING', 58, { rot: -0.06 });
}

// 37.06  "And just like that, $6 billion gone." (speaker reaction — circle)
function gone(ctx, t, W, H) {
  sunburst(ctx, t, W / 2, H * 0.52, W, H, PAL.mustard, PAL.mustardL, 22);
  plane(ctx, rect(0, H * 0.86, W, H * 0.14), PAL.mustardD, { grain: 0.35 });
  at(ctx, W / 2, 240, pop(t, 37.85), -0.02, () => text(ctx, '$6 BILLION', 0, 0, { font: SLAB(118), fill: PAL.ink, plate: PAL.white, align: 'center', maxW: 980 }));
  at(ctx, W / 2, 480, t < 38.75 ? 0 : lerp(2.3, 1, eo(seg(t, 38.75, 38.95))), -0.03, () => text(ctx, 'GONE', 0, 0, { font: SLAB(200), fill: RED, plate: PAL.ink, align: 'center', maxW: 960 }));
  // the gold poofing away either side of the speaker
  [[150, 900], [930, 900]].forEach(([x, y], i) => {
    const poof = seg(t, 38.0 + i * 0.2, 38.9 + i * 0.2);
    if (poof <= 0) goldPile(ctx, x, y, 0.5);
    else if (poof < 1) [0, 1, 2, 3].forEach((k) => sparkle(ctx, x + (k - 1.5) * 70, y - 120 * poof - k * 18, 36 * (1 - poof), { fill: PAL.white, rot: k + i }));
  });
}

// 39.78  "An outside audit said this whole deposit never existed... the biggest fraud in mining history."
function audit(ctx, t, W, H) {
  if (t < S.close) {
    room(ctx, W, H, PAL.paper, PAL.kraft, 1210);
    at(ctx, W / 2, 170, pop(t, 40.29), -0.01, () => card(ctx, 0, 0, 'an outside audit', 54, { star: PAL.plum }));
    // the map of the deposit, on the wall
    const fake = t >= 42.37;
    shape(ctx, rect(548, 440, 440, 560), { fill: PAL.kraftD, line: 5, seed: 1601, grain: 0.35, breaks: 0.1 });
    shape(ctx, rect(576, 468, 384, 504), { fill: PAL.white, line: 3.5, seed: 1602, grain: 0.15 });
    label(ctx, 'the deposit', 768, 530, 34);
    plane(ctx, rect(590, 670, 356, 288), PAL.brownL, { grain: 0.4 });
    plane(ctx, rect(590, 660, 356, 18), PAL.avocado, { grain: 0.3 });
    goldPile(ctx, 768, 840, 0.78, { ghost: fake });
    if (!fake) [[640, 750], [900, 770]].forEach(([x, y], i) => sparkle(ctx, x, y, 26 * (0.6 + 0.4 * Math.sin(on2(t) * 7 + i * 2)), { fill: PAL.white, rot: i }));
    const x1 = seg(t, 42.37, 42.6), x2 = seg(t, 42.6, 42.85);
    if (x1 > 0) ink(ctx, [[590, 490], [946, 950]], 26, { color: RED, seed: 1610, upto: x1, taper: false });
    if (x2 > 0) ink(ctx, [[946, 490], [590, 950]], 26, { color: RED, seed: 1611, upto: x2, taper: false });
    // the auditor takes a close look
    const look = go(t, 40.5, 41.1), armR = { a1: lerp(1.3, 0.2, look), a2: lerp(1.48, -0.75, look) };
    const hand = person(ctx, 260, 1420, 1.32, { ...AUDITOR, face: fake ? 'wow' : t > 41.1 ? 'sad' : 'neutral', armR }, t);
    if (look > 0.5) magnifier(ctx, hand[0] + 46, hand[1] - 96, 84, { ang: 2.2 });
    slam(ctx, t, 42.5, 700, 1150, 'NEVER EXISTED', 62, { rot: -0.05 });
  } else {
    // close on the speaker: the verdict
    sunburst(ctx, t, W / 2, H * 0.63, W, H, RED, PAL.coral);
    plane(ctx, rect(0, H * 0.86, W, H * 0.14), REDD, { grain: 0.35 });
    at(ctx, W / 2, 180, pop(t, S.close + 0.15), 0, () => label(ctx, 'this is called', 0, 0, 50, { fill: PAL.paper }));
    ctx.save(); ctx.beginPath(); ctx.rect(0, 220, W * clamp(seg(t, 44.53, 44.95) * 1.1), 180); ctx.clip();
    text(ctx, 'the biggest', W / 2, 360, { font: OLEO(150), fill: PAL.paper, plate: PAL.ink, align: 'center', seed: 1701 });
    ctx.restore();
    at(ctx, W / 2, 620, t < 44.97 ? 0 : lerp(2.2, 1, eo(seg(t, 44.97, 45.17))), -0.03, () => text(ctx, 'FRAUD', 0, 0, { font: SLAB(240), fill: PAL.mustard, plate: PAL.ink, align: 'center', maxW: 960 }));
    at(ctx, W / 2, 760, pop(t, 45.81), 0, () => label(ctx, 'in mining history', 0, 0, 52, { fill: PAL.paper }));
  }
}

const SCENES = [[S.hook, hook], [S.penny, penny], [S.found, found], [S.crazy, crazy], [S.worth, worth], [S.drill, drill], [S.heli, heli], [S.none, none], [S.trick, trick], [S.salt, salt], [S.gone, gone], [S.audit, audit]];
// Colour-block wipes between scenes, in the colour of the arriving scene.
const WIPES = [[S.penny, PAL.blue, 'up'], [S.found, PAL.teal, 'left'], [S.crazy, RED, 'up'], [S.worth, PAL.mustard, 'up'], [S.drill, PAL.mustard, 'right'], [S.heli, PAL.blue, 'left'], [S.none, PAL.brown, 'up'], [S.trick, RED, 'right'], [S.salt, PAL.blue, 'left'], [S.gone, PAL.mustard, 'up'], [S.audit, PAL.paper, 'up']];

/** Behind the speaker. */
export function drawBack(ctx, t, W, H) {
  setClock(t);
  let fn = hook; for (const [t0, f] of SCENES) if (t >= t0) fn = f;
  fn(ctx, t, W, H);
}
/** In front of the speaker. */
export function drawFront(ctx, t, W, H) {
  setClock(t);
  if (t >= S.worth && t < S.drill) worthFront(ctx, t, W, H);
  for (const [t0, color, dir] of WIPES) wipe(ctx, t, t0, W, H, color, dir);
  wipe(ctx, t, S.close, W, H, REDD, 'up');
}
