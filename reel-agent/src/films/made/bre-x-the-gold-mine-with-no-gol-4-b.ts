// @ts-nocheck
// "The gold mine with no gold": the Bre-X story, Mid-century Cartoon style from Lemo-Opuscar.
// Hand-staged for one take (version 4-B): every time below is a word time from that take's
// clean cut, so the picture lands on the words.
import { setClock } from '../../toon/toon.js';
import {
  PAL, RED, REDD, NAVY, NAVYD, SLAB, JOST, OLEO, pop, go, on2, at, room, title, script, label, card, stamp, coin, pin, person, wipe,
  goldBar, rock, palm, helicopter, rig, doc, clock, magnifier, bubble, chart, hardHat, land,
  shape, ink, plane, text, ellipse, rect, rrect, spline, starPts, sparkle, rays, seg, clamp, lerp, eo, eio, back, hash, TAU, dashed, pointAt, measure,
} from '../../toon/kit';

// Scene starts (seconds).
const S = { hook: 0, penny: 3.97, found: 7.66, deposit: 11.35, boom: 15.41, drill: 19.78, buying: 23.32, heli: 26.39, none: 29.32, trick: 32.47, salt: 33.98, gone: 37.83, audit: 40.58, outro: 44.05, end: 47.7 };

/** When the speaker is on screen, and how. Read by the composition. */
export const face = [
  { from: S.hook, to: S.penny, mode: 'cutout', cx: 0.5, cy: 0.6, r: 0.33, fill: PAL.mustard },
  { from: S.trick, to: S.salt, mode: 'circle', cx: 0.5, cy: 0.6, r: 0.3, fill: PAL.paper },
  { from: S.outro, to: S.end, mode: 'cutout', cx: 0.5, cy: 0.63, r: 0.32, fill: PAL.mustard },
];

/** Sound cues. */
export const sfx = [
  { t: 1.56, kind: 'ding' },
  { t: 3.1, kind: 'thud' },
  { t: 3.97, kind: 'whoosh' },
  { t: 7.66, kind: 'whoosh' },
  { t: 12.0, kind: 'rise' },
  { t: 15.41, kind: 'whoosh' },
  { t: 15.94, kind: 'rise' },
  { t: 19.1, kind: 'coin' },
  { t: 21.0, kind: 'whoosh' },
  { t: 27.68, kind: 'fall' },
  { t: 31.44, kind: 'thud' },
  { t: 32.47, kind: 'whoosh' },
  { t: 33.98, kind: 'tick' },
  { t: 36.92, kind: 'thud' },
  { t: 39.91, kind: 'slice' },
  { t: 43.15, kind: 'slice' },
  { t: 45.95, kind: 'thud' },
];

// The cast.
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

// 0.39  "71 ounces of gold and this company found none of it."
function hook(ctx, t, W, H) {
  sunburst(ctx, t, W / 2, H * 0.6, W, H, PAL.teal, PAL.tealL);
  plane(ctx, rect(0, H * 0.86, W, H * 0.14), PAL.tealD, { grain: 0.35 });
  script(ctx, '71 ounces of gold', W / 2, 185, 96, seg(t, 0.4, 1.6), { fill: PAL.white });
  const gone = t >= 3.08;
  // the gold either side of the speaker, until there is none
  [[150, 820, 1.56], [930, 820, 1.7]].forEach(([x, y, t0], i) => at(ctx, x, y, pop(t, t0, 0.3), 0, () => {
    if (!gone) shape(ctx, starPts(0, -20, 150, 14, 0.78, on2(t) * 0.3 + i), { fill: PAL.mustardL, line: 0, grain: 0.2, seed: 560 + i });
    goldPile(ctx, 0, 0, 0.62, { ghost: gone, color: PAL.paper });
  }));
  at(ctx, W / 2, 690, pop(t, 2.1), 0, () => label(ctx, 'and this company', 0, 0, 46, { fill: PAL.paper }));
  if (gone) [[150, 780], [930, 780]].forEach(([x, y], i) => [0, 1, 2].forEach((k) => sparkle(ctx, x + (k - 1) * 90, y - 60 - 160 * seg(t, 3.08, 3.7) - k * 20, 34 * (1 - seg(t, 3.08, 3.75)), { fill: PAL.white, rot: k + i })));
  slam(ctx, t, 3.1, W / 2, 400, 'NO GOLD', 150, { rot: -0.08 });
  if (!gone) [[60, 1180, 40], [1020, 1140, 32]].forEach(([x, y, r], i) => sparkle(ctx, x, y, r * (0.7 + 0.3 * Math.sin(on2(t) * 5 + i * 2)), { fill: PAL.white, rot: i }));
}

// 3.97  "It started as a tiny Calgary penny stock that no one had heard of."
function penny(ctx, t, W, H) {
  plane(ctx, rect(0, 0, W, H), PAL.paper, { grain: 0.3 });
  plane(ctx, rect(0, 0, W, 250), PAL.blueL, { grain: 0.3 });
  plane(ctx, rect(0, 1240, W, H - 1240), PAL.paperD, { grain: 0.35 });
  ink(ctx, [[-20, 1240], [W * 0.5, 1240]], 5, { seed: 601, breaks: 0.12 }); ink(ctx, [[W * 0.56, 1240], [W + 20, 1240]], 5, { seed: 602, breaks: 0.1 });
  script(ctx, 'It started as', W / 2, 175, 112, seg(t, 4.02, 4.5), { fill: NAVY });
  // a very small coin
  at(ctx, 190, 480, pop(t, 5.1, 0.25), 0, () => {
    shape(ctx, starPts(0, 0, 150, 12, 0.8, on2(t) * 0.3), { fill: PAL.mustardL, line: 0, grain: 0.2, seed: 604 });
    shape(ctx, ellipse(0, 0, 84, 84, 30), { fill: PAL.kraft, line: 5, seed: 603, grain: 0.3, breaks: 0.12 });
    ink(ctx, ellipse(0, 0, 64, 64, 24), 2.5, { closed: true, color: PAL.brown, breaks: 0.3, seed: 605 });
    text(ctx, '1¢', 0, 27, { font: SLAB(74), fill: PAL.brown, align: 'center' });
  });
  at(ctx, 640, 480, pop(t, 5.85), 0.02, () => card(ctx, 0, 0, 'a tiny penny stock', 60, { star: PAL.kraftD }));
  // somewhere in Canada
  let P = null;
  at(ctx, 0, 0, t >= 5.43 ? 1 : 0, 0, () => { P = land(ctx, 50, 720, 580, 460, PAL.avocadoL); });
  if (P) { const c = P(0.42, 0.56);
    at(ctx, c[0], c[1], pop(t, 5.6), 0, () => pin(ctx, 0, 0, 1.5));
    at(ctx, c[0] + 40, c[1] + 120, pop(t, 5.75), -0.02, () => card(ctx, 0, 0, 'CALGARY', 56)); }
  // nobody had heard of it
  const unsure = t > 6.9;
  at(ctx, 850, 1420, pop(t, 6.4, 0.3), 0, () => person(ctx, 0, 0, 1.22, { top: PAL.teal, pants: PAL.brown, face: unsure ? 'sad' : 'neutral', ...(unsure ? SHRUG : {}) }, t));
  [[720, 790, 6.7, -0.2], [1000, 770, 6.95, 0.18], [860, 690, 7.2, 0.02]].forEach(([x, y, t0, r], i) =>
    at(ctx, x, y, pop(t, t0, 0.2), r, () => text(ctx, '?', 0, 0, { font: OLEO(170), fill: RED, plate: PAL.ink, align: 'center', seed: 610 + i })));
}

// 7.66  "Then its chief geologist said that they have found..."
function found(ctx, t, W, H) {
  const gy = 1000;
  plane(ctx, rect(0, 0, W, gy), PAL.tealL, { grain: 0.3 });
  shape(ctx, ellipse(900, 380, 110, 110, 40), { fill: PAL.mustardL, line: 0, grain: 0.2, seed: 701 });
  rays(ctx, 900, 380, 16, 230, PAL.mustardL, { rot: t * 0.1, alpha: 0.5, r0: 140 });
  palm(ctx, 720, gy, 0.62, { seed: 705, lean: -0.08, leaf: PAL.teal });
  palm(ctx, 95, gy, 1.0, { seed: 711 }); palm(ctx, 1000, gy, 0.86, { seed: 721, lean: -0.14 });
  earth(ctx, W, H, gy);
  at(ctx, W / 2, 150, pop(t, 7.86), 0, () => label(ctx, 'then its chief geologist said', 0, 0, 44));
  // the chief geologist, very pleased
  const said = t > 9.63;
  person(ctx, 360, gy, 1.02, { ...GEO, face: said ? 'laugh' : 'neutral', ...(said ? CHEER : {}) }, t);
  hardHat(ctx, 360, gy, 1.02);
  at(ctx, 580, 360, pop(t, 9.9), -0.02, () => bubble(ctx, 0, 0, 'We found gold!', 62, -160, 220, { maxW: 460 }));
}

// 11.35  "the biggest gold deposit ever, buried in the jungles of Indonesia."
function deposit(ctx, t, W, H) {
  const gy = 1000;
  plane(ctx, rect(0, 0, W, gy), PAL.teal, { grain: 0.3 });
  palm(ctx, 110, gy, 0.9, { seed: 751 }); palm(ctx, 980, gy, 0.8, { seed: 761, lean: -0.14, leaf: PAL.teal });
  earth(ctx, W, H, gy);
  at(ctx, W / 2, 150, pop(t, 11.4), 0, () => card(ctx, 0, 0, 'biggest gold deposit ever', 44, { star: PAL.mustardD }));
  // the find, buried underground
  const g = pop(t, 12.0, 0.34);
  at(ctx, W / 2 - 40, 1270, g, 0, () => {
    shape(ctx, starPts(0, -10, 250, 18, 0.8, on2(t) * 0.25), { fill: PAL.mustardL, line: 0, grain: 0.2, seed: 730 });
    goldPile(ctx, 0, 0, 1.1);
  });
  if (g > 0.9) [[320, 1200], [760, 1180], [360, 1360], [740, 1360]].forEach(([x, y], i) => sparkle(ctx, x, y, 34 * (0.6 + 0.4 * Math.sin(on2(t) * 7 + i * 2)), { fill: PAL.white, rot: i }));
  at(ctx, 880, gy, pop(t, 14.58), 0, () => pin(ctx, 0, 0, 1.25));
  at(ctx, 840, 790, pop(t, 14.75), 0.03, () => card(ctx, 0, 0, 'INDONESIA', 46));
}

// 15.41  "The stock went crazy. The company was suddenly worth over six billion dollars."
function boom(ctx, t, W, H) {
  sunburst(ctx, t, W / 2, H * 0.42, W, H, PAL.mustardL, PAL.mustard, 24);
  plane(ctx, rect(0, H * 0.86, W, H * 0.14), PAL.mustardD, { grain: 0.35 });
  script(ctx, 'The stock', W / 2, 170, 112, seg(t, 15.46, 15.9), { fill: RED });
  at(ctx, W / 2, 330, pop(t, 15.94), -0.02, () => text(ctx, 'WENT CRAZY', 0, 0, { font: SLAB(122), fill: PAL.ink, plate: PAL.white, align: 'center', maxW: 980 }));
  shape(ctx, rrect(110, 430, 860, 540, 24), { fill: PAL.white, line: 5, seed: 801, grain: 0.15, breaks: 0.1 });
  chart(ctx, 170, 920, 740, 430, [[0, 0.06], [0.18, 0.09], [0.34, 0.07], [0.48, 0.14], [0.6, 0.28], [0.72, 0.52], [0.85, 0.8], [1, 1.03]], eo(seg(t, 15.85, 17.4)));
  // investors
  const happy = t > 16.5;
  person(ctx, 210, 1440, 0.78, { top: PAL.avocado, pants: PAL.inkSoft, tie: PAL.mustard, face: happy ? 'laugh' : 'neutral', ...(happy ? CHEER : {}), shake: happy ? 5 : 0 }, t);
  person(ctx, 870, 1440, 0.78, { top: PAL.plum, pants: NAVY, hairStyle: 'side', hair: PAL.brown, face: happy ? 'wow' : 'neutral', ...(t > 16.8 ? CHEER : {}) }, t);
  // what it was suddenly worth
  at(ctx, W / 2, 700, pop(t, 17.65, 0.32), -0.04, () => {
    shape(ctx, starPts(0, 0, 350, 16, 0.8, on2(t) * 0.3), { fill: RED, line: 5.5, seed: 810, grain: 0.3, breaks: 0.08 });
    label(ctx, 'worth over', 0, -118, 28, { fill: PAL.paper });
    const n = 6 * eo(seg(t, 18.27, 19.03));
    text(ctx, '$' + (n >= 5.95 ? '6' : n.toFixed(1)), 0, 52, { font: SLAB(190), fill: PAL.paper, plate: PAL.ink, align: 'center' });
    text(ctx, 'BILLION', 0, 138, { font: SLAB(76), fill: PAL.mustardL, plate: PAL.ink, align: 'center' });
  });
}
function boomFront(ctx, t, W, H) {
  for (let i = 0; i < 14; i++) {
    const t0 = 18.9 + i * 0.06, u = seg(t, t0, t0 + 0.9);
    if (u <= 0 || u >= 1) continue;
    coin(ctx, W * (0.06 + 0.88 * hash(i, 9)), lerp(-60, H * 1.02, u * u), 54, { squash: 0.35 + 0.65 * Math.abs(Math.cos(on2(t) * 9 + i)), seed: 820 + i });
  }
}

// 19.78  "then a big mining company came out to drill at the site themselves."
function drill(ctx, t, W, H) {
  const gy = 1000;
  plane(ctx, rect(0, 0, W, gy), PAL.mustardL, { grain: 0.3 });
  palm(ctx, 60, gy, 0.84, { seed: 1105 }); palm(ctx, 1030, gy, 0.74, { seed: 1115, lean: -0.12 });
  earth(ctx, W, H, gy);
  at(ctx, W / 2, 170, pop(t, 20.37), -0.01, () => card(ctx, 0, 0, 'a big mining company', 52, { star: RED }));
  const d = lerp(0, 300, eio(seg(t, 21.61, 23.2)));
  at(ctx, W / 2, gy, pop(t, 21.0, 0.35), 0, () => rig(ctx, 0, 0, 1.08, { depth: d }, t));
  person(ctx, 200, gy, 0.98, { ...BOSS, face: 'neutral', ...FOLDED }, t); hardHat(ctx, 200, gy, 0.98, PAL.white);
  person(ctx, 890, gy, 0.92, { top: PAL.teal, pants: PAL.blueD, face: t > 21.0 ? 'happy' : 'neutral', armL: t > 21.0 ? { a1: 3.5, a2: 3.3 } : undefined }, t); hardHat(ctx, 890, gy, 0.92, RED);
  at(ctx, 310, 1360, pop(t, 22.07), 0.01, () => card(ctx, 0, 0, 'drill the site', 48, { star: PAL.mustardD }));
}

// 23.32  "before buying it, and right before the results came out..."
function buying(ctx, t, W, H) {
  plane(ctx, rect(0, 0, W, H), PAL.coralL, { grain: 0.3 });
  rays(ctx, W / 2, H * 0.46, 22, H * 1.2, PAL.pink, { rot: 0.3 + t * 0.05, alpha: 0.8 });
  plane(ctx, rect(0, H * 0.86, W, H * 0.14), PAL.coral, { grain: 0.35 });
  at(ctx, W / 2, 175, pop(t, 23.4), 0, () => card(ctx, 0, 0, 'before buying it', 54, { star: PAL.plum }));
  at(ctx, 400, 880, pop(t, 25.2, 0.32), 0, () => {
    doc(ctx, 0, 0, 440, 'RESULTS', { rot: -0.05 });
    shape(ctx, starPts(120, 190, 78, 14, 0.82, 0.2), { fill: RED, line: 4, seed: 1210, grain: 0.3, breaks: 0.1 });
    text(ctx, 'soon', 120, 204, { font: OLEO(44), fill: PAL.paper, align: 'center', rot: -0.12 });
  });
  at(ctx, 830, 760, pop(t, 23.6, 0.3), 0, () => clock(ctx, 0, 0, 150, { turn: Math.floor((t - S.buying) * 6) / 14 }));
  at(ctx, W / 2, 1300, pop(t, 25.57), 0.01, () => card(ctx, 0, 0, 'the results came out', 50, { star: RED }));
}

// 26.39  "...the company's chief geologist fell out of a helicopter."
function heli(ctx, t, W, H) {
  plane(ctx, rect(0, 0, W, H), PAL.blueL, { grain: 0.3 });
  [[150, 300, 1.2], [800, 220, 0.9], [620, 760, 1.0]].forEach(([x, y, s], i) => shape(ctx, spline([[x - 130 * s, y], [x - 80 * s, y - 46 * s], [x, y - 60 * s], [x + 90 * s, y - 40 * s], [x + 140 * s, y], [x + 60 * s, y + 20 * s], [x - 70 * s, y + 20 * s]], true, 6), { fill: PAL.white, line: 0, grain: 0.15, seed: 1301 + i }));
  at(ctx, W / 2, 150, pop(t, 26.6), 0, () => label(ctx, 'chief geologist', 0, 0, 46, { fill: NAVY }));
  const hx = lerp(300, 560, eo(seg(t, 26.39, 27.6))), hy = 440 + Math.sin(on2(t) * 5) * 10, out = t >= 27.68;
  helicopter(ctx, hx, hy, 0.9, t, { tilt: 0.04, doorOpen: out });
  if (out) {
    const u = seg(t, 27.68, 29.1), x = hx - 40 - 60 * u, y = lerp(hy + 70, 1330, u * u);
    dashed(ctx, [[x + 10, hy + 90], [x + 4, Math.max(hy + 100, y - 150)]], 6, 18, 16, 0, PAL.white);
    if (u < 1) { ctx.save(); ctx.translate(x, y); ctx.rotate(-0.5 + u * 2.4); person(ctx, 0, 110, 0.4, { ...GEO, face: 'wow', shadow: false, ...CHEER }, t); ctx.restore(); }
    at(ctx, hx + 190, hy - 150, pop(t, 27.8, 0.2), 0.15, () => text(ctx, '!', 0, 0, { font: SLAB(170), fill: RED, plate: PAL.ink, align: 'center', seed: 1310 }));
  }
  // the jungle below
  plane(ctx, rect(0, 1330, W, H - 1330), PAL.tealD, { grain: 0.4 });
  for (let i = 0; i < 7; i++) palm(ctx, 40 + i * 170 + (i % 2) * 30, 1720, 1.0 + 0.12 * (i % 3), { seed: 1320 + i * 11, lean: i % 2 ? -0.1 : 0.12, leaf: i % 2 ? PAL.teal : PAL.tealD });
  at(ctx, 660, 1150, pop(t, 28.6), 0.01, () => card(ctx, 0, 0, 'fell out of a helicopter', 46, { star: PAL.tealD }));
}

// 29.32  "and the results were: the drilling found no gold."
function none(ctx, t, W, H) {
  const gy = 560;
  plane(ctx, rect(0, 0, W, gy), PAL.mustardL, { grain: 0.3 });
  earth(ctx, W, H, gy);
  at(ctx, W / 2, 180, pop(t, 30.82), 0, () => label(ctx, 'the drilling found', 0, 0, 50));
  rig(ctx, W / 2, gy, 0.6, { depth: lerp(380, 620, eio(seg(t, 29.32, 31.0))) }, t);
  // the hole where the gold was meant to be
  at(ctx, W / 2 + 200, 1240, pop(t, 30.3, 0.25), 0, () => goldPile(ctx, 0, 0, 0.95, { ghost: true, color: PAL.paper }));
  at(ctx, 300, 1280, pop(t, 30.5, 0.25), 0, () => rock(ctx, 0, 0, 1.3, { seed: 1501 }));
  slam(ctx, t, 31.44, W / 2, 850, 'NO GOLD', 170, { rot: -0.08 });
}

// 32.47  "The trick was simple." (said as a turn to camera)
function trick(ctx, t, W, H) {
  sunburst(ctx, t, W / 2, H * 0.6, W, H, RED, PAL.coral);
  plane(ctx, rect(0, H * 0.86, W, H * 0.14), REDD, { grain: 0.35 });
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W * clamp(seg(t, 32.52, 33.0) * 1.1), 400); ctx.clip();
  text(ctx, 'The trick', W / 2, 270, { font: OLEO(180), fill: PAL.paper, plate: PAL.ink, align: 'center', seed: 901 });
  ctx.restore();
  at(ctx, W / 2, 520, pop(t, 32.82), -0.02, () => text(ctx, 'WAS SIMPLE.', 0, 0, { font: SLAB(140), fill: PAL.mustard, plate: PAL.ink, align: 'center', maxW: 980 }));
  [[90, 700, 40], [990, 660, 34]].forEach(([x, y, r], i) => sparkle(ctx, x, y, r * (0.7 + 0.3 * Math.sin(on2(t) * 5 + i * 2)), { fill: PAL.white, rot: i }));
}

// 33.98  "sprinkling gold dust into the rock samples before anyone tested them."
function salt(ctx, t, W, H) {
  room(ctx, W, H, PAL.blueL, PAL.blue, 1210);
  at(ctx, W / 2, 170, pop(t, 35.58), -0.01, () => card(ctx, 0, 0, 'the rock samples', 52, { star: NAVY }));
  // the bench and the samples
  shape(ctx, rect(170, 1166, 26, 250), { fill: PAL.brownL, line: 4, seed: 1001, grain: 0.3 });
  shape(ctx, rect(604, 1166, 26, 250), { fill: PAL.brownL, line: 4, seed: 1002, grain: 0.3 });
  shape(ctx, rrect(120, 1120, 560, 48, 12), { fill: PAL.brown, line: 5, seed: 1003, grain: 0.4, breaks: 0.1 });
  [240, 400, 560].forEach((x, i) => rock(ctx, x, 1084, 1.0, { seed: 1010 + i * 20, gold: seg(t, 34.4 + i * 0.25, 36.0 + i * 0.2) }));
  // the geologist, shaker in hand
  const shaking = t > 34.0 && t < 36.6, armL = { a1: 3.42 + (shaking ? Math.sin(on2(t) * 26) * 0.05 : 0), a2: 3.25 };
  const reach = go(t, 33.98, 34.4), a = { a1: lerp(1.85, armL.a1, reach), a2: lerp(1.68, armL.a2, reach) };
  person(ctx, 850, 1420, 1.3, { ...GEO, face: t > 34.4 ? 'smug' : 'neutral', armL: a, armsFront: true, blink: t > 35.2 && t < 35.32 ? 1 : 0 }, t);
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
  at(ctx, 300, 640, pop(t, 34.32), -0.03, () => card(ctx, 0, 0, 'gold dust', 56, { star: PAL.mustardD }));
  slam(ctx, t, 36.92, 330, 850, 'BEFORE TESTING', 60, { rot: -0.06 });
}

// 37.83  "and just like that, six billion dollars, gone."
function gone(ctx, t, W, H) {
  plane(ctx, rect(0, 0, W, H), NAVYD, { grain: 0.35 });
  rays(ctx, W / 2, H * 0.42, 22, H * 1.2, NAVY, { rot: 0.2 + t * 0.05, alpha: 0.6 });
  plane(ctx, rect(0, H * 0.86, W, H * 0.14), PAL.ink, { grain: 0.35 });
  at(ctx, W / 2, 180, pop(t, 38.0), 0, () => label(ctx, 'and just like that', 0, 0, 46, { fill: PAL.paper }));
  // the fortune, then struck out
  const poof = t >= 39.91;
  at(ctx, W / 2, 620, pop(t, 38.92, 0.3), -0.02, () => {
    shape(ctx, starPts(0, 0, 360, 16, 0.8, on2(t) * 0.3), { fill: poof ? PAL.inkSoft : RED, line: 5.5, seed: 1810, grain: 0.3, breaks: 0.08 });
    text(ctx, '$6', 0, 10, { font: SLAB(210), fill: poof ? PAL.chrome : PAL.paper, plate: PAL.ink, align: 'center' });
    text(ctx, 'BILLION', 0, 150, { font: SLAB(76), fill: poof ? PAL.chrome : PAL.mustardL, plate: PAL.ink, align: 'center' });
  });
  if (poof) {
    const x1 = seg(t, 39.91, 40.15);
    ink(ctx, [[W / 2 - 330, 470], [W / 2 + 330, 770]], 26, { color: RED, seed: 1820, upto: x1, taper: false });
    for (let i = 0; i < 10; i++) { const u = seg(t, 40.0 + i * 0.03, 40.0 + i * 0.03 + 0.8); if (u <= 0 || u >= 1) continue;
      coin(ctx, W / 2 + (hash(i, 31) - 0.5) * 760, lerp(620, H * 1.05, u * u), 48, { squash: 0.5, seed: 1830 + i }); }
  }
  slam(ctx, t, 39.95, W / 2, 1150, 'GONE', 180, { rot: -0.07 });
}

// 40.58  "and an outside audit said this whole deposit never existed."
function audit(ctx, t, W, H) {
  room(ctx, W, H, PAL.paper, PAL.kraft, 1210);
  at(ctx, W / 2, 170, pop(t, 41.07), -0.01, () => card(ctx, 0, 0, 'an outside audit', 54, { star: PAL.plum }));
  // the map of the deposit, on the wall
  const fake = t >= 42.81;
  shape(ctx, rect(548, 470, 440, 560), { fill: PAL.kraftD, line: 5, seed: 1601, grain: 0.35, breaks: 0.1 });
  shape(ctx, rect(576, 498, 384, 504), { fill: PAL.white, line: 3.5, seed: 1602, grain: 0.15 });
  label(ctx, 'the deposit', 768, 560, 34);
  plane(ctx, rect(590, 700, 356, 288), PAL.brownL, { grain: 0.4 });
  plane(ctx, rect(590, 690, 356, 18), PAL.avocado, { grain: 0.3 });
  goldPile(ctx, 768, 870, 0.78, { ghost: fake });
  if (!fake) [[640, 780], [900, 800]].forEach(([x, y], i) => sparkle(ctx, x, y, 26 * (0.6 + 0.4 * Math.sin(on2(t) * 7 + i * 2)), { fill: PAL.white, rot: i }));
  const x1 = seg(t, 42.81, 43.0), x2 = seg(t, 43.0, 43.2);
  if (x1 > 0) ink(ctx, [[590, 520], [946, 980]], 26, { color: RED, seed: 1610, upto: x1, taper: false });
  if (x2 > 0) ink(ctx, [[946, 520], [590, 980]], 26, { color: RED, seed: 1611, upto: x2, taper: false });
  // the auditor takes a close look
  const look = go(t, 41.4, 42.0), armR = { a1: lerp(1.3, 0.2, look), a2: lerp(1.48, -0.75, look) };
  const hand = person(ctx, 260, 1420, 1.32, { ...AUDITOR, face: fake ? 'wow' : t > 41.6 ? 'sad' : 'neutral', armR }, t);
  if (look > 0.5) magnifier(ctx, hand[0] + 46, hand[1] - 96, 84, { ang: 2.2 });
  slam(ctx, t, 43.2, 690, 1150, 'NEVER EXISTED', 66, { rot: -0.05 });
}

// 44.05  "...and this is called the biggest fraud in mining history."
function outro(ctx, t, W, H) {
  sunburst(ctx, t, W / 2, H * 0.63, W, H, RED, PAL.coral);
  plane(ctx, rect(0, H * 0.86, W, H * 0.14), REDD, { grain: 0.35 });
  at(ctx, W / 2, 160, pop(t, 44.57), 0, () => label(ctx, 'this is called', 0, 0, 50, { fill: PAL.paper }));
  ctx.save(); ctx.beginPath(); ctx.rect(0, 180, W * clamp(seg(t, 45.28, 45.8) * 1.1), 220); ctx.clip();
  text(ctx, 'the biggest', W / 2, 340, { font: OLEO(170), fill: PAL.paper, plate: PAL.ink, align: 'center', seed: 1701 });
  ctx.restore();
  at(ctx, W / 2, 630, t < 45.95 ? 0 : lerp(2.2, 1, eo(seg(t, 45.95, 46.15))), -0.03, () => text(ctx, 'FRAUD', 0, 0, { font: SLAB(250), fill: PAL.mustard, plate: PAL.ink, align: 'center', maxW: 960 }));
  at(ctx, W / 2, 745, pop(t, 46.54), 0, () => label(ctx, 'in mining history', 0, 0, 54, { fill: PAL.paper }));
  [[80, 900, 40], [1000, 860, 34], [90, 1400, 30], [1000, 1380, 40]].forEach(([x, y, r], i) => sparkle(ctx, x, y, r * (0.7 + 0.3 * Math.sin(on2(t) * 5 + i * 2)), { fill: PAL.white, rot: i }));
}

const SCENES = [[S.hook, hook], [S.penny, penny], [S.found, found], [S.deposit, deposit], [S.boom, boom], [S.drill, drill], [S.buying, buying], [S.heli, heli], [S.none, none], [S.trick, trick], [S.salt, salt], [S.gone, gone], [S.audit, audit], [S.outro, outro]];
// Colour-block wipes between scenes, in the colour of the scene that is arriving.
const WIPES = [[S.penny, PAL.blueL, 'up'], [S.found, PAL.tealL, 'left'], [S.deposit, PAL.teal, 'right'], [S.boom, PAL.mustard, 'up'], [S.drill, PAL.mustardL, 'left'], [S.buying, PAL.coral, 'right'], [S.heli, PAL.blueL, 'left'], [S.none, PAL.mustardL, 'up'], [S.trick, RED, 'right'], [S.salt, PAL.blue, 'left'], [S.gone, NAVY, 'up'], [S.audit, PAL.paper, 'up'], [S.outro, RED, 'right']];

/** Behind the speaker. */
export function drawBack(ctx, t, W, H) {
  setClock(t);
  let fn = hook; for (const [t0, f] of SCENES) if (t >= t0) fn = f;
  fn(ctx, t, W, H);
}
/** In front of the speaker. */
export function drawFront(ctx, t, W, H) {
  setClock(t);
  if (t >= S.boom && t < S.drill) boomFront(ctx, t, W, H);
  for (const [t0, color, dir] of WIPES) wipe(ctx, t, t0, W, H, color, dir);
}
