// @ts-nocheck
// "The gold mine with no gold": the Bre-X story, in the Mid-century Cartoon style from
// Lemo-Opuscar. Hand-staged for one take (version 4-a): every time below is a word time from
// that take's clean cut, so the picture lands on the words.
import { setClock } from '../../toon/toon.js';
import {
  PAL, RED, REDD, NAVY, NAVYD, SLAB, JOST, OLEO, pop, go, on2, at, room, title, script, label, card, stamp, coin, pin, person, wipe,
  goldBar, rock, palm, helicopter, rig, doc, clock, magnifier, bubble, chart, hardHat, land,
  shape, ink, plane, text, ellipse, rect, rrect, spline, starPts, sparkle, rays, seg, clamp, lerp, eo, eio, back, hash, TAU, dashed, pointAt, measure,
} from '../../toon/kit';

// Scene starts (seconds), one per spoken line; `hook` is the silent open on the speaker.
const S = { hook: 0, penny: 3.05, found: 7.85, crazy: 15.57, worth: 17.04, drill: 19.95, heli: 24.52, none: 29.48, salt: 32.63, gone: 37.96, audit: 40.68, fraud: 44.14, end: 47.83 };

/** When the speaker is on screen, and how. Read by the composition. */
export const face = [
  { from: S.hook, to: S.penny, mode: 'cutout', cx: 0.5, cy: 0.6, r: 0.33, fill: PAL.mustard },
  { from: S.crazy, to: S.worth, mode: 'circle', cx: 0.5, cy: 0.55, r: 0.32, fill: PAL.paper },
  { from: S.fraud, to: S.end, mode: 'cutout', cx: 0.5, cy: 0.62, r: 0.33, fill: REDD },
];

/** Sound cues: a whoosh on the wipes, one sound for each thing that lands. */
export const sfx = [
  { t: S.penny, kind: 'whoosh' }, { t: 6.04, kind: 'coin' },
  { t: S.found, kind: 'whoosh' }, { t: 9.25, kind: 'pop' }, { t: 12.12, kind: 'coin' }, { t: 14.73, kind: 'ding' },
  { t: S.crazy, kind: 'whoosh' }, { t: 16.11, kind: 'rise' },
  { t: 18.44, kind: 'coin' },
  { t: S.drill, kind: 'whoosh' }, { t: 21.79, kind: 'tick' }, { t: 23.48, kind: 'tick' },
  { t: 27.84, kind: 'fall' }, { t: 28.7, kind: 'thud' },
  { t: S.none, kind: 'whoosh' }, { t: 31.65, kind: 'thud' },
  { t: S.salt, kind: 'whoosh' }, { t: 34.15, kind: 'pop' }, { t: 36.3, kind: 'thud' },
  { t: S.gone, kind: 'whoosh' }, { t: 40.01, kind: 'fall' },
  { t: S.audit, kind: 'whoosh' }, { t: 42.9, kind: 'slice' }, { t: 43.1, kind: 'thud' },
  { t: S.fraud, kind: 'whoosh' }, { t: 46.04, kind: 'thud' },
];

// The cast: each a fixed look, reused whenever they return.
const GEO = { top: PAL.white, pants: PAL.kraftD, glasses: true };
const GEO2 = { top: PAL.coral, pants: NAVY, hairStyle: 'side', hair: PAL.brown };
const BOSS = { top: NAVY, pants: NAVYD, tie: RED, hairStyle: 'side', hair: PAL.chromeD };
const AUDITOR = { top: PAL.plum, pants: PAL.inkSoft, tie: PAL.mustard, glasses: true, hairStyle: 'side' };
const INV1 = { top: PAL.avocado, pants: PAL.inkSoft, tie: PAL.mustard };
const INV2 = { top: PAL.teal, pants: NAVY, hairStyle: 'side', hair: PAL.brown };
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
/** A flat office tower, foot centred at (cx, by). */
function building(ctx, cx, by, w, h, o = {}) {
  const x = cx - w / 2, y = by - h;
  shape(ctx, rect(x, y, w, h), { fill: o.body || PAL.blue, line: 5, seed: 901, grain: 0.3, breaks: 0.1,
    shade: [{ pts: [[x + w * 0.68, y], [x + w, y], [x + w, by], [x + w * 0.68, by]], color: PAL.blueD, alpha: 0.5 }] });
  const rows = Math.floor((h - 90) / 72), cw = (w - 44) / 3;
  for (let r = 0; r < rows; r++) for (let c = 0; c < 3; c++)
    shape(ctx, rect(x + 22 + c * cw, y + 26 + r * 72, cw - 16, 46), { fill: (r + c) % 2 ? PAL.mustardL : PAL.tealL, line: 3, seed: 910 + r * 3 + c, grain: 0.15 });
  shape(ctx, rect(cx - 34, by - 74, 68, 74), { fill: PAL.paperD, line: 4, seed: 948, grain: 0.2 });
}
/** A bold up-arrow, for a stock going crazy. */
function upArrow(ctx, x, y, s, col) {
  ink(ctx, [[x, y + 130 * s], [x, y - 70 * s]], 16 * s, { color: col, seed: 960, taper: false });
  shape(ctx, [[x - 62 * s, y - 36 * s], [x, y - 120 * s], [x + 62 * s, y - 36 * s]], { fill: col, line: 4, seed: 961, grain: 0.2, breaks: 0.08 });
}

// 0.0  Silent open on the speaker: the gold-mine story about to be told.
function hook(ctx, t, W, H) {
  sunburst(ctx, t, W / 2, H * 0.6, W, H, PAL.teal, PAL.tealL);
  plane(ctx, rect(0, H * 0.86, W, H * 0.14), PAL.tealD, { grain: 0.35 });
  // gold either side of where the badge will sit
  [[150, 470], [930, 470]].forEach(([x, y], i) => at(ctx, x, y, 1, 0, () => {
    shape(ctx, starPts(0, -10, 170, 14, 0.78, on2(t) * 0.3 + i), { fill: PAL.mustardL, line: 0, grain: 0.2, seed: 560 + i });
    goldPile(ctx, 0, 0, 0.62);
  }));
  [[70, 1180, 42], [1010, 1150, 34], [90, 1470, 30], [1000, 1430, 44]].forEach(([x, y, r], i) => sparkle(ctx, x, y, r * (0.7 + 0.3 * Math.sin(on2(t) * 5 + i * 2)), { fill: PAL.white, rot: i }));
}

// 3.05  "It started as a tiny Calgary penny stock that no one had heard of."
function penny(ctx, t, W, H) {
  plane(ctx, rect(0, 0, W, H), PAL.paper, { grain: 0.3 });
  plane(ctx, rect(0, 0, W, 250), PAL.blueL, { grain: 0.3 });
  plane(ctx, rect(0, 1240, W, H - 1240), PAL.paperD, { grain: 0.35 });
  ink(ctx, [[-20, 1240], [W * 0.5, 1240]], 5, { seed: 601, breaks: 0.12 }); ink(ctx, [[W * 0.56, 1240], [W + 20, 1240]], 5, { seed: 602, breaks: 0.1 });
  if (t < 6.5) script(ctx, 'It started as', W / 2, 185, 108, seg(t, S.penny + 0.1, 4.9), { fill: NAVY });
  // a very small coin, named on "penny"
  at(ctx, 200, 520, pop(t, 6.04, 0.25), 0, () => {
    shape(ctx, starPts(0, 0, 150, 12, 0.8, on2(t) * 0.3), { fill: PAL.mustardL, line: 0, grain: 0.2, seed: 604 });
    shape(ctx, ellipse(0, 0, 84, 84, 30), { fill: PAL.kraft, line: 5, seed: 603, grain: 0.3, breaks: 0.12 });
    ink(ctx, ellipse(0, 0, 64, 64, 24), 2.5, { closed: true, color: PAL.brown, breaks: 0.3, seed: 605 });
    text(ctx, '1¢', 0, 27, { font: SLAB(74), fill: PAL.brown, align: 'center' });
  });
  at(ctx, 660, 560, pop(t, 5.26), 0.02, () => card(ctx, 0, 0, 'a tiny penny stock', 56, { star: PAL.kraftD }));
  // somewhere in Canada
  let P = null;
  at(ctx, 0, 0, t >= 5.62 ? 1 : 0, 0, () => { P = land(ctx, 60, 760, 560, 430, PAL.avocadoL); });
  if (P) { const c = P(0.42, 0.56);
    at(ctx, c[0], c[1], pop(t, 5.62), 0, () => pin(ctx, 0, 0, 1.45));
    at(ctx, c[0] + 36, c[1] + 120, pop(t, 5.85), -0.02, () => card(ctx, 0, 0, 'CALGARY', 54)); }
  // no one had heard of it
  const unsure = t > 7.0;
  at(ctx, 860, 1420, pop(t, 6.66, 0.3), 0, () => person(ctx, 0, 0, 1.22, { top: PAL.plum, pants: PAL.brown, face: unsure ? 'sad' : 'neutral', ...(unsure ? SHRUG : {}) }, t));
  [[730, 800, 6.82, -0.2], [1000, 780, 7.1, 0.18], [870, 700, 7.3, 0.02]].forEach(([x, y, t0, r], i) =>
    at(ctx, x, y, pop(t, t0, 0.2), r, () => text(ctx, '?', 0, 0, { font: OLEO(160), fill: RED, plate: PAL.ink, align: 'center', seed: 610 + i })));
}

// 7.85  "Then its chief geologist said that they had found the biggest gold deposit ever buried in the jungles of Indonesia."
function found(ctx, t, W, H) {
  const gy = 1000;
  plane(ctx, rect(0, 0, W, gy), PAL.tealL, { grain: 0.3 });
  shape(ctx, ellipse(900, 380, 110, 110, 40), { fill: PAL.mustardL, line: 0, grain: 0.2, seed: 701 });
  rays(ctx, 900, 380, 16, 230, PAL.mustardL, { rot: t * 0.1, alpha: 0.5, r0: 140 });
  palm(ctx, 720, gy, 0.62, { seed: 705, lean: -0.08, leaf: PAL.teal });
  palm(ctx, 95, gy, 1.0, { seed: 711 }); palm(ctx, 1000, gy, 0.86, { seed: 721, lean: -0.14 });
  earth(ctx, W, H, gy);
  if (t < 10.4) script(ctx, 'Then', W / 2, 160, 100, seg(t, S.found + 0.05, 8.4), { fill: PAL.tealD });
  // the two geologists, very pleased
  const said = t > 10.91;
  person(ctx, 300, gy, 0.92, { ...GEO, face: said ? 'happy' : 'neutral', armR: said ? { a1: 0.75, a2: 1.15 } : undefined }, t);
  hardHat(ctx, 300, gy, 0.92);
  person(ctx, 520, gy, 0.86, { ...GEO2, face: t > 11.3 ? 'laugh' : 'neutral', ...(t > 11.3 ? CHEER : {}) }, t);
  hardHat(ctx, 520, gy, 0.86, PAL.white);
  if (t < 12.6) at(ctx, 470, 330, pop(t, 9.25), -0.02, () => card(ctx, 0, 0, 'chief geologist', 52, { star: NAVY }));
  if (t < 13.3) at(ctx, 470, 560, pop(t, 10.91), 0, () => bubble(ctx, 0, 0, 'We found gold!', 60, -120, 190, { maxW: 440 }));
  // the find, underground
  const g = pop(t, 12.12, 0.34);
  at(ctx, W / 2 + 90, 1262, g, 0, () => {
    shape(ctx, starPts(0, -10, 250, 18, 0.8, on2(t) * 0.25), { fill: PAL.mustardL, line: 0, grain: 0.2, seed: 730 });
    goldPile(ctx, 0, 0, 1.05);
  });
  if (g > 0.9) [[360, 1180], [900, 1130], [400, 1340], [880, 1350]].forEach(([x, y], i) => sparkle(ctx, x, y, 34 * (0.6 + 0.4 * Math.sin(on2(t) * 7 + i * 2)), { fill: PAL.white, rot: i }));
  at(ctx, W / 2 + 20, 1405, pop(t, 11.55), -0.01, () => card(ctx, 0, 0, 'biggest gold deposit ever', 44, { star: PAL.mustardD }));
  at(ctx, 880, gy, pop(t, 14.31), 0, () => pin(ctx, 0, 0, 1.25));
  at(ctx, 820, 790, pop(t, 14.73), 0.03, () => card(ctx, 0, 0, 'INDONESIA', 46));
}

// 15.57  "The stock went crazy." (circle on the speaker)
function crazy(ctx, t, W, H) {
  sunburst(ctx, t, W / 2, H * 0.52, W, H, PAL.mustardL, PAL.mustard, 24);
  plane(ctx, rect(0, H * 0.86, W, H * 0.14), PAL.mustardD, { grain: 0.35 });
  script(ctx, 'The stock', W / 2, 180, 106, seg(t, S.crazy + 0.05, 16.05), { fill: RED });
  at(ctx, W / 2, 500, pop(t, 16.11, 0.22), -0.02, () => text(ctx, 'WENT CRAZY', 0, 0, { font: SLAB(118), fill: PAL.ink, plate: PAL.white, align: 'center', maxW: 980 }));
  // arrows shooting up either side of the badge
  [[120, 1000, 0], [960, 1000, 1]].forEach(([x, y, i]) => at(ctx, x, y, pop(t, 16.11, 0.26), 0, () => upArrow(ctx, 0, -40 * seg(t, 16.1, 16.9), 1.1, RED)));
  [[80, 820, 40], [1000, 800, 34], [90, 1420, 30], [1000, 1400, 44]].forEach(([x, y, r], i) => sparkle(ctx, x, y, r * (0.7 + 0.3 * Math.sin(on2(t) * 5 + i * 2)), { fill: PAL.white, rot: i }));
}

// 17.04  "The company was suddenly worth over six billion dollars."
function worth(ctx, t, W, H) {
  sunburst(ctx, t, W / 2, H * 0.4, W, H, PAL.mustardL, PAL.mustard, 24);
  plane(ctx, rect(0, H * 0.86, W, H * 0.14), PAL.mustardD, { grain: 0.35 });
  if (t < 18.0) script(ctx, 'The company', W / 2, 165, 100, seg(t, S.worth + 0.05, 17.5), { fill: RED });
  building(ctx, W / 2, 1440, 230, 400, { body: PAL.blue });
  // investors, delighted
  const happy = t > 17.5;
  person(ctx, 215, 1440, 0.78, { ...INV1, face: happy ? 'laugh' : 'neutral', ...(happy ? CHEER : {}), shake: happy ? 5 : 0 }, t);
  person(ctx, 865, 1440, 0.78, { ...INV2, face: happy ? 'wow' : 'neutral', ...(t > 17.8 ? CHEER : {}) }, t);
  // what it was suddenly worth
  at(ctx, W / 2, 660, pop(t, 17.84, 0.32), -0.04, () => {
    shape(ctx, starPts(0, 0, 350, 16, 0.8, on2(t) * 0.3), { fill: RED, line: 5.5, seed: 810, grain: 0.3, breaks: 0.08 });
    label(ctx, 'suddenly worth over', 0, -118, 28, { fill: PAL.paper });
    const n = 6 * eo(seg(t, 18.44, 19.2));
    text(ctx, '$' + (n >= 5.95 ? '6' : n.toFixed(1)), 0, 52, { font: SLAB(190), fill: PAL.paper, plate: PAL.ink, align: 'center' });
    text(ctx, 'BILLION', 0, 138, { font: SLAB(76), fill: PAL.mustardL, plate: PAL.ink, align: 'center' });
  });
}
function worthFront(ctx, t, W, H) {
  for (let i = 0; i < 14; i++) {
    const t0 = 18.5 + i * 0.07, u = seg(t, t0, t0 + 0.95);
    if (u <= 0 || u >= 1) continue;
    coin(ctx, W * (0.06 + 0.88 * hash(i, 9)), lerp(-60, H * 1.02, u * u), 54, { squash: 0.35 + 0.65 * Math.abs(Math.cos(on2(t) * 9 + i)), seed: 820 + i });
  }
}

// 19.95  "then a big mining company came out to drill at the site themselves before buying in."
function drill(ctx, t, W, H) {
  const gy = 1000;
  plane(ctx, rect(0, 0, W, gy), PAL.mustardL, { grain: 0.3 });
  palm(ctx, 60, gy, 0.84, { seed: 1105 }); palm(ctx, 1030, gy, 0.74, { seed: 1115, lean: -0.12 });
  earth(ctx, W, H, gy);
  at(ctx, W / 2, 170, pop(t, 20.39), -0.01, () => card(ctx, 0, 0, 'a big mining company', 50, { star: RED }));
  // where the gold is meant to be
  const d = lerp(0, 270, eio(seg(t, 21.9, 23.6)));
  dashed(ctx, ellipse(W / 2, 1330, 260, 120, 40).concat([[W / 2 + 260, 1330]]), 6, 22, 16, 0, PAL.paper);
  [[400, 1350, 22.25, -0.15], [545, 1320, 22.5, 0.05], [690, 1355, 22.75, 0.2]].forEach(([x, y, t0, r], i) =>
    at(ctx, x, y, pop(t, t0, 0.2), r, () => text(ctx, '?', 0, 0, { font: OLEO(130), fill: PAL.paper, plate: PAL.ink, align: 'center', seed: 1120 + i })));
  at(ctx, W / 2, gy, pop(t, 21.79, 0.35), 0, () => rig(ctx, 0, 0, 1.08, { depth: d }, t));
  person(ctx, 200, gy, 0.98, { ...BOSS, face: 'neutral', ...FOLDED }, t); hardHat(ctx, 200, gy, 0.98, PAL.white);
  person(ctx, 890, gy, 0.92, { top: PAL.teal, pants: PAL.blueD, face: t > 21.79 ? 'happy' : 'neutral', armL: t > 21.79 ? { a1: 3.5, a2: 3.3 } : undefined }, t); hardHat(ctx, 890, gy, 0.92, RED);
  ctx.save(); ctx.beginPath(); ctx.rect(0, 240, W * clamp(seg(t, 23.48, 24.1) * 1.1), 150); ctx.clip();
  text(ctx, 'before buying in', W / 2, 340, { font: OLEO(84), fill: RED, plate: PAL.white, align: 'center', seed: 1130, maxW: 940 });
  ctx.restore();
}

// 24.52  "And right before the results came out, the company's chief geologist fell out of a helicopter."
function heli(ctx, t, W, H) {
  plane(ctx, rect(0, 0, W, H), PAL.blueL, { grain: 0.3 });
  [[150, 300, 1.2], [820, 220, 0.9], [560, 820, 1.0]].forEach(([x, y, s], i) => shape(ctx, spline([[x - 130 * s, y], [x - 80 * s, y - 46 * s], [x, y - 60 * s], [x + 90 * s, y - 40 * s], [x + 140 * s, y], [x + 60 * s, y + 20 * s], [x - 70 * s, y + 20 * s]], true, 6), { fill: PAL.white, line: 0, grain: 0.15, seed: 1301 + i }));
  if (t < 25.0) script(ctx, 'right before', W / 2, 175, 98, seg(t, S.heli + 0.1, 25.0), { fill: REDD });
  // the results, about to come out
  if (t < 27.1) {
    at(ctx, 250, 760, pop(t, 25.4, 0.3), -0.04, () => {
      doc(ctx, 0, 0, 300, 'RESULTS', { rot: -0.05 });
      shape(ctx, starPts(96, 150, 58, 14, 0.82, 0.2), { fill: RED, line: 4, seed: 1210, grain: 0.3, breaks: 0.1 });
      text(ctx, 'soon', 96, 162, { font: OLEO(36), fill: PAL.paper, align: 'center', rot: -0.12 });
    });
    at(ctx, 840, 740, pop(t, 25.72, 0.3), 0, () => clock(ctx, 0, 0, 140, { turn: Math.floor((t - S.heli) * 6) / 12 }));
  }
  // the chief geologist falls out of a helicopter
  const hx = lerp(-220, 560, eo(seg(t, 26.4, 27.8))), hy = 470 + Math.sin(on2(t) * 5) * 10, out = t >= 27.84;
  helicopter(ctx, hx, hy, 0.95, t, { tilt: 0.04, doorOpen: out });
  if (out) {
    const u = seg(t, 27.84, 28.9), x = hx - 40 - 60 * u, y = lerp(hy + 70, 1330, u * u);
    dashed(ctx, [[x + 10, hy + 90], [x + 4, Math.max(hy + 100, y - 150)]], 6, 18, 16, 0, PAL.white);
    if (u < 1) { ctx.save(); ctx.translate(x, y); ctx.rotate(-0.5 + u * 2.4); person(ctx, 0, 110, 0.42, { ...GEO, face: 'wow', shadow: false, ...CHEER }, t); ctx.restore(); }
    at(ctx, hx + 200, hy - 150, pop(t, 27.96, 0.2), 0.15, () => text(ctx, '!', 0, 0, { font: SLAB(170), fill: RED, plate: PAL.ink, align: 'center', seed: 1310 }));
  }
  // the jungle below
  plane(ctx, rect(0, 1330, W, H - 1330), PAL.tealD, { grain: 0.4 });
  for (let i = 0; i < 7; i++) palm(ctx, 40 + i * 170 + (i % 2) * 30, 1720, 1.0 + 0.12 * (i % 3), { seed: 1320 + i * 11, lean: i % 2 ? -0.1 : 0.12, leaf: i % 2 ? PAL.teal : PAL.tealD });
  const landing = seg(t, 28.85, 29.4);
  if (landing > 0 && landing < 1) [[-70, -30], [0, -70], [70, -30], [-30, 10], [40, 0]].forEach(([dx, dy], i) => sparkle(ctx, hx - 100 + dx * (1 + landing), 1340 + dy * (1 + landing), 40 * (1 - landing), { fill: PAL.avocadoL, rot: i }));
  at(ctx, 300, 1140, pop(t, 28.56), 0.01, () => card(ctx, 0, 0, 'out of a helicopter', 46, { star: RED }));
}

// 29.48  "And the results were — the drilling found no gold."
function none(ctx, t, W, H) {
  const gy = 560;
  plane(ctx, rect(0, 0, W, gy), PAL.mustardL, { grain: 0.3 });
  earth(ctx, W, H, gy);
  at(ctx, W / 2, 180, pop(t, 29.92), 0, () => label(ctx, 'the drilling found', 0, 0, 50));
  rig(ctx, W / 2, gy, 0.6, { depth: lerp(380, 560, eio(seg(t, S.none, 31.3))) }, t);
  // the hole where the gold was meant to be
  at(ctx, W / 2 + 200, 1240, pop(t, 30.99, 0.25), 0, () => goldPile(ctx, 0, 0, 0.95, { ghost: true, color: PAL.paper }));
  at(ctx, 300, 1280, pop(t, 31.0, 0.25), 0, () => rock(ctx, 0, 0, 1.3, { seed: 1501 }));
  slam(ctx, t, 31.65, W / 2, 870, 'NO GOLD', 170, { rot: -0.08 });
  at(ctx, W / 2, 1400, pop(t, 32.05), 0.01, () => card(ctx, 0, 0, 'no gold', 48, { star: RED }));
}

// 32.63  "The trick was simple. The geologist has been sprinkling gold dust into the rock samples before anyone tested them."
function salt(ctx, t, W, H) {
  room(ctx, W, H, PAL.blueL, PAL.blue, 1210);
  // the trick, named, then cleared
  const tk = t < 32.63 ? 0 : t < 33.55 ? lerp(2.4, 1, eo(seg(t, 32.71, 32.95))) * (1 - seg(t, 33.3, 33.55)) : 0;
  if (tk > 0.01) at(ctx, W / 2, 300, tk, -0.03, () => text(ctx, 'THE TRICK WAS SIMPLE', 0, 0, { font: SLAB(88), fill: PAL.mustard, plate: PAL.ink, align: 'center', maxW: 980 }));
  at(ctx, W / 2, 170, pop(t, 33.47), -0.01, () => card(ctx, 0, 0, 'the geologist', 52, { star: NAVY }));
  // the bench and the samples
  shape(ctx, rect(170, 1166, 26, 250), { fill: PAL.brownL, line: 4, seed: 1001, grain: 0.3 });
  shape(ctx, rect(604, 1166, 26, 250), { fill: PAL.brownL, line: 4, seed: 1002, grain: 0.3 });
  shape(ctx, rrect(120, 1120, 560, 48, 12), { fill: PAL.brown, line: 5, seed: 1003, grain: 0.4, breaks: 0.1 });
  [240, 400, 560].forEach((x, i) => rock(ctx, x, 1084, 1.0, { seed: 1010 + i * 20, gold: seg(t, 34.5 + i * 0.25, 35.9 + i * 0.2) }));
  at(ctx, 400, 1300, pop(t, 35.75), 0, () => label(ctx, 'rock samples', 0, 0, 40, { fill: PAL.paper }));
  // the geologist, shaker in hand
  const shaking = t > 34.0 && t < 36.1, armL = { a1: 3.42 + (shaking ? Math.sin(on2(t) * 26) * 0.05 : 0), a2: 3.25 };
  const reach = go(t, 33.5, 34.0), a = { a1: lerp(1.85, armL.a1, reach), a2: lerp(1.68, armL.a2, reach) };
  person(ctx, 850, 1420, 1.3, { ...GEO, face: t > 34.2 ? 'smug' : 'neutral', armL: a, armsFront: true, blink: t > 35.3 && t < 35.42 ? 1 : 0 }, t);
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
  at(ctx, 300, 640, pop(t, 34.47), -0.03, () => card(ctx, 0, 0, 'gold dust', 56, { star: PAL.mustardD }));
  slam(ctx, t, 36.27, 330, 850, 'BEFORE TESTING', 60, { rot: -0.06 });
}

// 37.96  "And just like that, six billion dollars gone."
function gone(ctx, t, W, H) {
  sunburst(ctx, t, W / 2, H * 0.55, W, H, PAL.coral, RED, 26);
  plane(ctx, rect(0, H * 0.86, W, H * 0.14), REDD, { grain: 0.35 });
  if (t < 39.0) script(ctx, 'just like that', W / 2, 185, 100, seg(t, 38.08, 38.6), { fill: PAL.paper });
  // the six billion, then gone
  const fade = 1 - seg(t, 40.01, 40.4);
  at(ctx, W / 2, 560, pop(t, 39.02, 0.3) * (0.7 + 0.3 * fade), -0.02, () => {
    text(ctx, '$6', 0, -10, { font: SLAB(200), fill: PAL.mustardL, plate: PAL.ink, align: 'center' });
    text(ctx, 'BILLION', 0, 100, { font: SLAB(80), fill: PAL.paper, plate: PAL.ink, align: 'center' });
  });
  if (t > 40.01 && fade < 1) [[-180, -40], [0, -120], [180, -40], [-90, 60], [110, 40]].forEach(([dx, dy], i) => sparkle(ctx, W / 2 + dx, 560 + dy, 46 * (1 - fade * 0.8), { fill: PAL.white, rot: i }));
  slam(ctx, t, 40.01, W / 2, 820, 'GONE', 150, { rot: -0.06 });
  // the two investors, now crushed
  const sad = t > 39.63;
  person(ctx, 215, 1440, 0.78, { ...INV1, face: sad ? 'sad' : 'neutral', ...(sad ? SHRUG : {}) }, t);
  person(ctx, 865, 1440, 0.78, { ...INV2, face: sad ? 'sad' : 'neutral', ...(sad ? SHRUG : {}) }, t);
}
function goneFront(ctx, t, W, H) {
  for (let i = 0; i < 12; i++) {
    const t0 = 40.1 + i * 0.05, u = seg(t, t0, t0 + 0.8);
    if (u <= 0 || u >= 1) continue;
    coin(ctx, W * (0.1 + 0.8 * hash(i, 17)), lerp(560, H * 1.05, u * u), 48, { squash: 0.4 + 0.6 * Math.abs(Math.cos(on2(t) * 9 + i)), seed: 840 + i });
  }
}

// 40.68  "An outside audit said this whole deposit never existed..."
function audit(ctx, t, W, H) {
  room(ctx, W, H, PAL.paper, PAL.kraft, 1210);
  at(ctx, W / 2, 170, pop(t, 40.79), -0.01, () => card(ctx, 0, 0, 'an outside audit', 54, { star: PAL.plum }));
  // the map of the deposit, on the wall
  const fake = t >= 42.9;
  shape(ctx, rect(548, 470, 440, 560), { fill: PAL.kraftD, line: 5, seed: 1601, grain: 0.35, breaks: 0.1 });
  shape(ctx, rect(576, 498, 384, 504), { fill: PAL.white, line: 3.5, seed: 1602, grain: 0.15 });
  label(ctx, 'the deposit', 768, 560, 34);
  plane(ctx, rect(590, 700, 356, 288), PAL.brownL, { grain: 0.4 });
  plane(ctx, rect(590, 690, 356, 18), PAL.avocado, { grain: 0.3 });
  goldPile(ctx, 768, 870, 0.78, { ghost: fake });
  if (!fake) [[640, 780], [900, 800]].forEach(([x, y], i) => sparkle(ctx, x, y, 26 * (0.6 + 0.4 * Math.sin(on2(t) * 7 + i * 2)), { fill: PAL.white, rot: i }));
  const x1 = seg(t, 42.9, 43.1), x2 = seg(t, 43.1, 43.3);
  if (x1 > 0) ink(ctx, [[590, 520], [946, 980]], 26, { color: RED, seed: 1610, upto: x1, taper: false });
  if (x2 > 0) ink(ctx, [[946, 520], [590, 980]], 26, { color: RED, seed: 1611, upto: x2, taper: false });
  // the auditor takes a close look
  const look = go(t, 41.15, 41.8), armR = { a1: lerp(1.3, 0.2, look), a2: lerp(1.48, -0.75, look) };
  const hand = person(ctx, 260, 1420, 1.32, { ...AUDITOR, face: fake ? 'wow' : t > 42.0 ? 'sad' : 'neutral', armR }, t);
  if (look > 0.5) magnifier(ctx, hand[0] + 46, hand[1] - 96, 84, { ang: 2.2 });
  slam(ctx, t, 43.0, 690, 1150, 'NEVER EXISTED', 66, { rot: -0.05 });
}

// 44.14  "...and that this is called the biggest fraud in mining history." (close on the speaker)
function fraud(ctx, t, W, H) {
  sunburst(ctx, t, W / 2, H * 0.63, W, H, RED, PAL.coral);
  plane(ctx, rect(0, H * 0.86, W, H * 0.14), REDD, { grain: 0.35 });
  at(ctx, W / 2, 170, pop(t, 44.67), 0, () => label(ctx, 'this is called', 0, 0, 50, { fill: PAL.paper }));
  // the biggest, then cleared for FRAUD
  const big = t < 45.28 ? 0 : pop(t, 45.28, 0.3) * (1 - seg(t, 46.0, 46.2));
  if (big > 0.01) at(ctx, W / 2, 470, big, -0.03, () => text(ctx, 'the biggest', 0, 0, { font: OLEO(150), fill: PAL.paper, plate: PAL.ink, align: 'center', maxW: 940 }));
  at(ctx, W / 2, 640, t < 46.04 ? 0 : lerp(2.2, 1, eo(seg(t, 46.04, 46.24))), -0.03, () => text(ctx, 'FRAUD', 0, 0, { font: SLAB(240), fill: PAL.mustard, plate: PAL.ink, align: 'center', maxW: 960 }));
  at(ctx, W / 2, 780, pop(t, 46.63), 0, () => label(ctx, 'in mining history', 0, 0, 52, { fill: PAL.paper }));
  // ghost gold either side of the badge
  [[140, 1150], [940, 1150]].forEach(([x, y], i) => at(ctx, x, y, pop(t, 44.3 + i * 0.1, 0.3), 0, () => goldPile(ctx, 0, 0, 0.5, { ghost: true, color: PAL.paper })));
  [[80, 900, 40], [1000, 880, 34], [90, 1410, 30], [1000, 1390, 40]].forEach(([x, y, r], i) => sparkle(ctx, x, y, r * (0.7 + 0.3 * Math.sin(on2(t) * 5 + i * 2)), { fill: PAL.white, rot: i }));
}

const SCENES = [[S.hook, hook], [S.penny, penny], [S.found, found], [S.crazy, crazy], [S.worth, worth], [S.drill, drill], [S.heli, heli], [S.none, none], [S.salt, salt], [S.gone, gone], [S.audit, audit], [S.fraud, fraud]];
// Colour-block wipes between scenes; the straight cut into the helicopter is left as a hard cut.
const WIPES = [[S.penny, PAL.blueL, 'up'], [S.found, PAL.teal, 'left'], [S.crazy, PAL.mustard, 'up'], [S.worth, PAL.mustard, 'right'], [S.drill, PAL.mustardL, 'up'], [S.none, PAL.brown, 'left'], [S.salt, PAL.blue, 'up'], [S.gone, RED, 'right'], [S.audit, PAL.paper, 'up'], [S.fraud, RED, 'right']];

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
  if (t >= S.gone && t < S.audit) goneFront(ctx, t, W, H);
  for (const [t0, color, dir] of WIPES) wipe(ctx, t, t0, W, H, color, dir);
}
