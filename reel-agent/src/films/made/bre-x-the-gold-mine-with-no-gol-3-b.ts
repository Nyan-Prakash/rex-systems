// @ts-nocheck
// "The gold mine with no gold": the Bre-X story, in the Mid-century Cartoon style from
// Lemo-Opuscar. Hand-staged for one take (version 3-b): every time below is a word time from
// that take's clean cut, so the picture lands on the words.
import { setClock } from '../../toon/toon.js';
import {
  PAL, RED, REDD, NAVY, NAVYD, SLAB, JOST, OLEO, pop, go, on2, at, room, title, script, label, card, stamp, coin, pin, person, wipe,
  goldBar, rock, palm, helicopter, rig, doc, clock, magnifier, bubble, chart, hardHat, land,
  shape, ink, plane, text, ellipse, rect, rrect, spline, starPts, sparkle, rays, seg, clamp, lerp, eo, eio, back, hash, TAU, dashed, pointAt, measure,
} from '../../toon/kit';

// Scene starts (seconds), each on the first word of its line.
const S = { hook: 0, penny: 4.88, found: 8.83, boom: 16.27, salt: 21.07, drill1: 26.64, drill2: 31.64, heli: 36.74, sus: 41.31, audit: 45.02, cashed: 57.52, end: 62.5 };

/** When the speaker is on screen, and how. Read by the composition. */
export const face = [
  { from: S.hook, to: S.penny, mode: 'cutout', cx: 0.5, cy: 0.6, r: 0.34, fill: PAL.mustard },
  { from: S.sus, to: 42.9, mode: 'circle', cx: 0.5, cy: 0.46, r: 0.3, fill: PAL.paper },
  { from: S.cashed, to: S.end, mode: 'cutout', cx: 0.5, cy: 0.63, r: 0.32, fill: PAL.mustard },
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

// 0.0  "So, 71 million ounces of gold and this company found none of it. Here's how."
function hook(ctx, t, W, H) {
  sunburst(ctx, t, W / 2, H * 0.6, W, H, PAL.teal, PAL.tealL);
  plane(ctx, rect(0, H * 0.86, W, H * 0.14), PAL.tealD, { grain: 0.35 });
  script(ctx, 'So,', W / 2, 170, 96, seg(t, 0.5, 0.95), { fill: PAL.white });
  const gone = t >= 2.9;
  at(ctx, W / 2, 340, pop(t, 0.68), -0.02, () => text(ctx, '71 MILLION', 0, 0, { font: SLAB(150), fill: PAL.paper, plate: PAL.ink, align: 'center', maxW: 980 }));
  at(ctx, W / 2, 500, pop(t, 1.26), 0.02, () => card(ctx, 0, 0, 'ounces of gold', 60, { star: PAL.mustardD }));
  // the gold either side of the speaker, until there is none
  [[140, 900, 1.84], [940, 900, 2.0]].forEach(([x, y, t0], i) => at(ctx, x, y, pop(t, t0, 0.3), 0, () => {
    if (!gone) shape(ctx, starPts(0, -20, 150, 14, 0.78, on2(t) * 0.3 + i), { fill: PAL.mustardL, line: 0, grain: 0.2, seed: 560 + i });
    goldPile(ctx, 0, 0, 0.62, { ghost: gone, color: PAL.paper });
  }));
  at(ctx, W / 2, 620, pop(t, 2.3) * (1 - seg(t, 3.0, 3.3)), 0, () => label(ctx, 'this company', 0, 0, 46, { fill: PAL.paper }));
  if (gone) [[140, 860], [940, 860]].forEach(([x, y], i) => [0, 1, 2].forEach((k) => sparkle(ctx, x + (k - 1) * 90, y - 60 - 160 * seg(t, 2.9, 3.5) - k * 20, 34 * (1 - seg(t, 2.9, 3.55)), { fill: PAL.white, rot: k + i })));
  slam(ctx, t, 3.24, W / 2, 700, 'FOUND NONE', 112, { rot: -0.08 });
  if (!gone) [[60, 1180, 40], [1020, 1140, 32], [80, 1480, 30], [1000, 1440, 44]].forEach(([x, y, r], i) => sparkle(ctx, x, y, r * (0.7 + 0.3 * Math.sin(on2(t) * 5 + i * 2)), { fill: PAL.white, rot: i }));
}

// 4.88  "It started as a tiny Calgary penny stock that no one had ever heard of."
function penny(ctx, t, W, H) {
  plane(ctx, rect(0, 0, W, H), PAL.paper, { grain: 0.3 });
  plane(ctx, rect(0, 0, W, 250), PAL.blueL, { grain: 0.3 });
  plane(ctx, rect(0, 1240, W, H - 1240), PAL.paperD, { grain: 0.35 });
  ink(ctx, [[-20, 1240], [W * 0.5, 1240]], 5, { seed: 601, breaks: 0.12 }); ink(ctx, [[W * 0.56, 1240], [W + 20, 1240]], 5, { seed: 602, breaks: 0.1 });
  script(ctx, 'It started as', W / 2, 175, 110, seg(t, 4.93, 5.4), { fill: NAVY });
  // a very small coin, and an arrow so nobody misses it
  at(ctx, 190, 490, pop(t, 5.75, 0.25), 0, () => {
    shape(ctx, starPts(0, 0, 150, 12, 0.8, on2(t) * 0.3), { fill: PAL.mustardL, line: 0, grain: 0.2, seed: 604 });
    shape(ctx, ellipse(0, 0, 84, 84, 30), { fill: PAL.kraft, line: 5, seed: 603, grain: 0.3, breaks: 0.12 });
    ink(ctx, ellipse(0, 0, 64, 64, 24), 2.5, { closed: true, color: PAL.brown, breaks: 0.3, seed: 605 });
    text(ctx, '1¢', 0, 27, { font: SLAB(74), fill: PAL.brown, align: 'center' });
  });
  at(ctx, 650, 490, pop(t, 5.9), 0.02, () => card(ctx, 0, 0, 'a tiny penny stock', 58, { star: PAL.kraftD }));
  // somewhere in Canada
  let P = null;
  at(ctx, 0, 0, t >= 6.1 ? 1 : 0, 0, () => { P = land(ctx, 60, 720, 560, 450, PAL.avocadoL); });
  if (P) { const c = P(0.42, 0.56);
    at(ctx, c[0], c[1], pop(t, 6.2), 0, () => pin(ctx, 0, 0, 1.5));
    at(ctx, c[0] + 40, c[1] + 120, pop(t, 6.4), -0.02, () => card(ctx, 0, 0, 'CALGARY', 56)); }
  // nobody had heard of it
  const unsure = t > 7.65;
  at(ctx, 860, 1420, pop(t, 7.0, 0.3), 0, () => person(ctx, 0, 0, 1.22, { top: PAL.teal, pants: PAL.brown, face: unsure ? 'sad' : 'neutral', ...(unsure ? SHRUG : {}) }, t));
  [[730, 800, 7.65, -0.2], [1010, 780, 7.95, 0.18], [870, 700, 8.25, 0.02]].forEach(([x, y, t0, r], i) =>
    at(ctx, x, y, pop(t, t0, 0.2), r, () => text(ctx, '?', 0, 0, { font: OLEO(170), fill: RED, plate: PAL.ink, align: 'center', seed: 610 + i })));
}

// 8.83  "then its geologists said that they had found the largest gold deposit in the entire world inside a jungle in Indonesia."
function found(ctx, t, W, H) {
  const gy = 1000;
  plane(ctx, rect(0, 0, W, gy), PAL.tealL, { grain: 0.3 });
  shape(ctx, ellipse(900, 380, 110, 110, 40), { fill: PAL.mustardL, line: 0, grain: 0.2, seed: 701 });
  rays(ctx, 900, 380, 16, 230, PAL.mustardL, { rot: t * 0.1, alpha: 0.5, r0: 140 });
  palm(ctx, 720, gy, 0.62, { seed: 705, lean: -0.08, leaf: PAL.teal });
  palm(ctx, 95, gy, 1.0, { seed: 711 }); palm(ctx, 1000, gy, 0.86, { seed: 721, lean: -0.14 });
  earth(ctx, W, H, gy);
  at(ctx, W / 2, 150, pop(t, 9.0), 0, () => label(ctx, 'then its geologists said', 0, 0, 46));
  // the find, underground
  const g = pop(t, 11.6, 0.34);
  at(ctx, W / 2 + 90, 1262, g, 0, () => {
    shape(ctx, starPts(0, -10, 250, 18, 0.8, on2(t) * 0.25), { fill: PAL.mustardL, line: 0, grain: 0.2, seed: 730 });
    goldPile(ctx, 0, 0, 1.05);
  });
  if (g > 0.9) [[360, 1180], [900, 1130], [400, 1340], [880, 1350]].forEach(([x, y], i) => sparkle(ctx, x, y, 34 * (0.6 + 0.4 * Math.sin(on2(t) * 7 + i * 2)), { fill: PAL.white, rot: i }));
  at(ctx, W / 2 + 20, 1418, pop(t, 12.1), -0.01, () => card(ctx, 0, 0, 'largest gold deposit', 44, { star: PAL.mustardD }));
  // two geologists, very pleased
  const said = t > 10.5;
  person(ctx, 300, gy, 0.92, { ...GEO, face: said ? 'happy' : 'neutral', armR: said ? { a1: 0.75, a2: 1.15 } : undefined }, t);
  hardHat(ctx, 300, gy, 0.92);
  person(ctx, 520, gy, 0.86, { ...GEO2, face: t > 11.0 ? 'laugh' : 'neutral', ...(t > 11.0 ? CHEER : {}) }, t);
  hardHat(ctx, 520, gy, 0.86, PAL.white);
  at(ctx, 470, 330, pop(t, 10.6), -0.02, () => bubble(ctx, 0, 0, 'We found gold!', 62, -130, 190, { maxW: 460 }));
  at(ctx, 880, gy, pop(t, 14.9), 0, () => pin(ctx, 0, 0, 1.25));
  at(ctx, 820, 790, pop(t, 15.1), 0.03, () => card(ctx, 0, 0, 'INDONESIA', 46));
}

// 16.27  "the stock went insane. The company was suddenly worth six billion dollars and their trick was simple."
function boom(ctx, t, W, H) {
  sunburst(ctx, t, W / 2, H * 0.4, W, H, PAL.mustardL, PAL.mustard, 24);
  plane(ctx, rect(0, H * 0.86, W, H * 0.14), PAL.mustardD, { grain: 0.35 });
  script(ctx, 'the stock', W / 2, 165, 108, seg(t, 16.37, 16.8), { fill: RED });
  at(ctx, W / 2, 310, pop(t, 16.58), -0.02, () => text(ctx, 'WENT INSANE', 0, 0, { font: SLAB(118), fill: PAL.ink, plate: PAL.white, align: 'center', maxW: 980 }));
  shape(ctx, rrect(120, 440, 840, 420, 24), { fill: PAL.white, line: 5, seed: 801, grain: 0.15, breaks: 0.1 });
  chart(ctx, 170, 830, 740, 360, [[0, 0.06], [0.18, 0.09], [0.34, 0.07], [0.48, 0.14], [0.6, 0.3], [0.72, 0.55], [0.85, 0.82], [1, 1.03]], eo(seg(t, 16.45, 17.7)));
  // what it was suddenly worth
  at(ctx, W / 2, 660, pop(t, 18.59, 0.32), -0.04, () => {
    shape(ctx, starPts(0, 0, 310, 16, 0.8, on2(t) * 0.3), { fill: RED, line: 5.5, seed: 810, grain: 0.3, breaks: 0.08 });
    label(ctx, 'suddenly worth', 0, -104, 26, { fill: PAL.paper });
    const n = 6 * eo(seg(t, 18.78, 19.5));
    text(ctx, '$' + (n >= 5.95 ? '6' : n.toFixed(1)), 0, 46, { font: SLAB(172), fill: PAL.paper, plate: PAL.ink, align: 'center' });
    text(ctx, 'BILLION', 0, 128, { font: SLAB(70), fill: PAL.mustardL, plate: PAL.ink, align: 'center' });
  });
  // one investor in the corner, cheering the run-up
  const happy = t > 16.9;
  person(ctx, 960, 1480, 0.78, { top: PAL.plum, pants: NAVY, hairStyle: 'side', hair: PAL.brown, face: happy ? 'laugh' : 'neutral', ...(happy ? CHEER : {}), shake: happy ? 4 : 0 }, t);
  // the trick was simple
  at(ctx, 430, 1320, pop(t, 20.43, 0.3), -0.01, () => text(ctx, 'TRICK WAS SIMPLE', 0, 0, { font: SLAB(64), fill: PAL.ink, plate: PAL.white, align: 'center', maxW: 660 }));
}
function boomFront(ctx, t, W, H) {
  for (let i = 0; i < 14; i++) {
    const t0 = 18.9 + i * 0.07, u = seg(t, t0, t0 + 0.95);
    if (u <= 0 || u >= 1) continue;
    coin(ctx, W * (0.06 + 0.88 * hash(i, 9)), lerp(-60, H * 1.02, u * u), 54, { squash: 0.35 + 0.65 * Math.abs(Math.cos(on2(t) * 9 + i)), seed: 820 + i });
  }
}

// 21.07  "Their chief geologist was sprinkling gold dust into the rock samples before anyone tested them."
function salt(ctx, t, W, H) {
  room(ctx, W, H, PAL.blueL, PAL.blue, 1210);
  at(ctx, W / 2, 170, pop(t, 21.3), -0.01, () => card(ctx, 0, 0, 'their chief geologist', 52, { star: NAVY }));
  // the bench and the samples
  shape(ctx, rect(170, 1166, 26, 250), { fill: PAL.brownL, line: 4, seed: 1001, grain: 0.3 });
  shape(ctx, rect(604, 1166, 26, 250), { fill: PAL.brownL, line: 4, seed: 1002, grain: 0.3 });
  shape(ctx, rrect(120, 1120, 560, 48, 12), { fill: PAL.brown, line: 5, seed: 1003, grain: 0.4, breaks: 0.1 });
  [240, 400, 560].forEach((x, i) => rock(ctx, x, 1084, 1.0, { seed: 1010 + i * 20, gold: seg(t, 23.0 + i * 0.25, 24.6 + i * 0.2) }));
  at(ctx, 400, 1300, pop(t, 24.0), 0, () => label(ctx, 'rock samples', 0, 0, 40, { fill: PAL.paper }));
  // the geologist, shaker in hand
  const shaking = t > 22.4 && t < 25.3, armL = { a1: 3.42 + (shaking ? Math.sin(on2(t) * 26) * 0.05 : 0), a2: 3.25 };
  const reach = go(t, 22.0, 22.4), a = { a1: lerp(1.85, armL.a1, reach), a2: lerp(1.68, armL.a2, reach) };
  person(ctx, 850, 1420, 1.3, { ...GEO, face: t > 22.6 ? 'smug' : 'neutral', armL: a, armsFront: true, blink: t > 23.6 && t < 23.72 ? 1 : 0 }, t);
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
  at(ctx, 300, 640, pop(t, 22.9), -0.03, () => card(ctx, 0, 0, 'gold dust', 56, { star: PAL.mustardD }));
  slam(ctx, t, 25.95, 330, 850, 'BEFORE TESTING', 60, { rot: -0.06 });
}

// 26.64  "But then, but then years later, a drilling company came out and was oh my God." (a restart left in the cut)
function drill1(ctx, t, W, H) {
  const gy = 1000;
  plane(ctx, rect(0, 0, W, gy), PAL.coralL, { grain: 0.3 });
  palm(ctx, 70, gy, 0.8, { seed: 2105 }); palm(ctx, 1020, gy, 0.7, { seed: 2115, lean: -0.12 });
  earth(ctx, W, H, gy);
  at(ctx, W / 2, 160, pop(t, 27.72), 0, () => card(ctx, 0, 0, 'years later', 50, { star: PAL.plum }));
  at(ctx, 910, 360, pop(t, 27.9), 0, () => clock(ctx, 0, 0, 108, { turn: Math.floor((t - 26.64) * 6) / 14 }));
  at(ctx, W / 2, gy, pop(t, 28.7, 0.35), 0, () => rig(ctx, 0, 0, 1.0, { depth: lerp(0, 220, eio(seg(t, 29.0, 31.0))) }, t));
  person(ctx, 230, gy, 0.98, { ...GEO2, face: t > 30.5 ? 'wow' : 'neutral', armL: t > 30.5 ? { a1: 3.6, a2: 3.3 } : undefined, armsFront: true }, t); hardHat(ctx, 230, gy, 0.98, PAL.white);
  at(ctx, 360, 360, pop(t, 30.6), 0, () => bubble(ctx, 0, 0, 'Oh my God!', 56, -110, 180, { maxW: 440 }));
  at(ctx, 760, 760, pop(t, 28.9), -0.02, () => card(ctx, 0, 0, 'a drilling company', 50, { star: RED }));
}

// 31.64  "Then a big mining company came in to drill at their site and found that there was actually no gold."
function drill2(ctx, t, W, H) {
  const gy = 1000;
  plane(ctx, rect(0, 0, W, gy), PAL.mustardL, { grain: 0.3 });
  palm(ctx, 60, gy, 0.84, { seed: 1105 }); palm(ctx, 1030, gy, 0.74, { seed: 1115, lean: -0.12 });
  earth(ctx, W, H, gy);
  at(ctx, W / 2, 160, pop(t, 32.4), -0.01, () => card(ctx, 0, 0, 'a big mining company', 50, { star: RED }));
  const d = lerp(0, 300, eio(seg(t, 33.8, 35.3)));
  dashed(ctx, ellipse(W / 2, 1300, 250, 110, 40).concat([[W / 2 + 250, 1300]]), 6, 22, 16, 0, PAL.paper);
  at(ctx, W / 2, gy, pop(t, 33.3, 0.35), 0, () => rig(ctx, 0, 0, 1.15, { depth: d }, t));
  person(ctx, 180, gy, 1.0, { ...BOSS, face: t > 35.25 ? 'sad' : 'neutral', ...FOLDED }, t); hardHat(ctx, 180, gy, 1.0, PAL.white);
  person(ctx, 900, gy, 0.94, { top: PAL.teal, pants: PAL.blueD, face: t > 35.25 ? 'sad' : 'neutral' }, t); hardHat(ctx, 900, gy, 0.94, RED);
  // the gold that was meant to be there — only its outline
  at(ctx, W / 2 + 140, 1280, pop(t, 34.75, 0.25), 0, () => goldPile(ctx, 0, 0, 0.82, { ghost: true, color: PAL.ink }));
  slam(ctx, t, 35.85, W / 2, 1270, 'NO GOLD', 118, { rot: -0.08 });
}

// 36.74  "And then, coincidentally, their chief geologist fell out of the helicopter."
function heli(ctx, t, W, H) {
  plane(ctx, rect(0, 0, W, H), PAL.blueL, { grain: 0.3 });
  [[160, 320, 1.2], [820, 240, 0.9], [600, 560, 1.0]].forEach(([x, y, s], i) => shape(ctx, spline([[x - 130 * s, y], [x - 80 * s, y - 46 * s], [x, y - 60 * s], [x + 90 * s, y - 40 * s], [x + 140 * s, y], [x + 60 * s, y + 20 * s], [x - 70 * s, y + 20 * s]], true, 6), { fill: PAL.white, line: 0, grain: 0.15, seed: 1301 + i }));
  const cShow = pop(t, 37.43) * (1 - seg(t, 39.2, 39.6));
  at(ctx, W / 2, 300, cShow, -0.02, () => text(ctx, 'COINCIDENTALLY', 0, 0, { font: SLAB(92), fill: RED, plate: PAL.white, align: 'center', maxW: 1000 }));
  const hx = lerp(-200, 560, eo(seg(t, 36.74, 38.6))), hy = 520 + Math.sin(on2(t) * 5) * 10, out = t >= 39.3;
  helicopter(ctx, hx, hy, 0.95, t, { tilt: 0.04, doorOpen: out });
  if (out) {
    const u = seg(t, 39.54, 41.0), x = hx - 40 - 60 * u, y = lerp(hy + 70, 1330, u * u);
    dashed(ctx, [[x + 10, hy + 90], [x + 4, Math.max(hy + 100, y - 150)]], 6, 18, 16, 0, PAL.white);
    if (u < 1) { ctx.save(); ctx.translate(x, y); ctx.rotate(-0.5 + u * 3.0); person(ctx, 0, 110, 0.42, { ...GEO, face: 'wow', shadow: false, ...CHEER }, t); ctx.restore(); }
    at(ctx, hx + 210, hy - 150, pop(t, 39.7, 0.2), 0.15, () => text(ctx, '!', 0, 0, { font: SLAB(170), fill: RED, plate: PAL.ink, align: 'center', seed: 1310 }));
  }
  // the jungle below
  plane(ctx, rect(0, 1330, W, H - 1330), PAL.tealDD, { grain: 0.4 });
  for (let i = 0; i < 7; i++) palm(ctx, 40 + i * 170 + (i % 2) * 30, 1720, 1.0 + 0.12 * (i % 3), { seed: 1320 + i * 11, lean: i % 2 ? -0.1 : 0.12, leaf: i % 2 ? PAL.teal : PAL.tealD });
  const landing = seg(t, 40.6, 41.1);
  if (landing > 0 && landing < 1) [[-70, -30], [0, -70], [70, -30], [-30, 10], [40, 0]].forEach(([dx, dy], i) => sparkle(ctx, hx - 100 + dx * (1 + landing), 1340 + dy * (1 + landing), 40 * (1 - landing), { fill: PAL.avocadoL, rot: i }));
  at(ctx, 790, 1180, pop(t, 40.3), 0.01, () => card(ctx, 0, 0, 'the helicopter', 48, { star: PAL.tealD }));
}

// 41.31  "Extremely suspicious. The drilling found basically no gold."
function sus(ctx, t, W, H) {
  sunburst(ctx, t, W / 2, H * 0.5, W, H, RED, PAL.coral);
  plane(ctx, rect(0, H * 0.86, W, H * 0.14), REDD, { grain: 0.35 });
  at(ctx, W / 2, 300, pop(t, 41.31), -0.02, () => text(ctx, 'EXTREMELY', 0, 0, { font: OLEO(118), fill: PAL.paper, plate: PAL.ink, align: 'center', seed: 1401, maxW: 980 }));
  at(ctx, W / 2, 440, pop(t, 41.48), 0.02, () => text(ctx, 'SUSPICIOUS', 0, 0, { font: SLAB(130), fill: PAL.mustard, plate: PAL.ink, align: 'center', maxW: 980 }));
  // then the drilling result: no gold
  if (t >= 42.8) {
    at(ctx, W / 2, 1200, pop(t, 42.9, 0.35), 0, () => rig(ctx, 0, 0, 0.5, { depth: lerp(80, 160, eio(seg(t, 43.0, 44.2))) }, t));
    at(ctx, W / 2 + 150, 1200, pop(t, 43.3, 0.25), 0, () => goldPile(ctx, 0, 0, 0.72, { ghost: true, color: PAL.paper }));
    at(ctx, W / 2, 1400, pop(t, 43.63), 0.01, () => card(ctx, 0, 0, 'basically none', 46, { star: RED }));
    slam(ctx, t, 44.11, W / 2, 930, 'NO GOLD', 130, { rot: -0.08 });
  }
}

// 45.02  "An outside audit said the whole deposit never existed and called the fraud the biggest in mining history." (a restart left in the cut)
function audit(ctx, t, W, H) {
  room(ctx, W, H, PAL.paper, PAL.kraft, 1240);
  at(ctx, W / 2, 160, pop(t, 45.3) * (1 - seg(t, 53.4, 53.9)), -0.01, () => card(ctx, 0, 0, 'an outside audit', 52, { star: PAL.plum }));
  // the map of the deposit, on the wall
  const fake = t >= 47.0;
  shape(ctx, rect(560, 440, 430, 540), { fill: PAL.kraftD, line: 5, seed: 1601, grain: 0.35, breaks: 0.1 });
  shape(ctx, rect(586, 466, 378, 488), { fill: PAL.white, line: 3.5, seed: 1602, grain: 0.15 });
  if (t < 53.9) label(ctx, 'the deposit', 775, 528, 32);
  plane(ctx, rect(598, 660, 354, 278), PAL.brownL, { grain: 0.4 });
  plane(ctx, rect(598, 650, 354, 18), PAL.avocado, { grain: 0.3 });
  goldPile(ctx, 775, 830, 0.74, { ghost: fake });
  if (!fake) [[650, 750], [900, 770]].forEach(([x, y], i) => sparkle(ctx, x, y, 24 * (0.6 + 0.4 * Math.sin(on2(t) * 7 + i * 2)), { fill: PAL.white, rot: i }));
  const x1 = seg(t, 47.0, 47.3), x2 = seg(t, 47.3, 47.6);
  if (x1 > 0) ink(ctx, [[598, 490], [952, 936]], 26, { color: RED, seed: 1610, upto: x1, taper: false });
  if (x2 > 0) ink(ctx, [[952, 490], [598, 936]], 26, { color: RED, seed: 1611, upto: x2, taper: false });
  // the auditor takes a close look
  const look = go(t, 46.0, 46.6), armR = { a1: lerp(1.3, 0.2, look), a2: lerp(1.48, -0.75, look) };
  const hand = person(ctx, 250, 1430, 1.3, { ...AUDITOR, face: fake ? 'wow' : t > 46.9 ? 'sad' : 'neutral', armR }, t);
  if (look > 0.5) magnifier(ctx, hand[0] + 46, hand[1] - 96, 84, { ang: 2.2 });
  if (t < 54.3) slam(ctx, t, 47.6, 775, 760, 'NEVER EXISTED', 58, { rot: -0.05 });
  // the fraud: the biggest in mining history
  at(ctx, W / 2, 980, t < 54.79 ? 0 : lerp(2.4, 1, eo(seg(t, 54.79, 55.0))), -0.03, () => text(ctx, 'FRAUD', 0, 0, { font: SLAB(240), fill: PAL.mustard, plate: PAL.ink, align: 'center', maxW: 960 }));
  at(ctx, W / 2, 1210, pop(t, 55.61), 0, () => label(ctx, 'biggest in mining history', 0, 0, 44, { fill: PAL.ink }));
}

// 57.52  "One executive already cashed out for 84 million dollars and no one was ever charged."
function cashed(ctx, t, W, H) {
  sunburst(ctx, t, W / 2, H * 0.62, W, H, PAL.mustard, PAL.mustardL);
  plane(ctx, rect(0, H * 0.86, W, H * 0.14), PAL.mustardD, { grain: 0.35 });
  script(ctx, 'One executive', W / 2, 175, 90, seg(t, 57.6, 58.2), { fill: PAL.ink });
  at(ctx, W / 2, 320, pop(t, 58.74), 0, () => card(ctx, 0, 0, 'cashed out', 56, { star: RED }));
  at(ctx, W / 2, 470, pop(t, 59.44, 0.3), -0.02, () => text(ctx, '$84 MILLION', 0, 0, { font: SLAB(150), fill: PAL.paper, plate: PAL.ink, align: 'center', maxW: 980 }));
  // the executive, pleased with himself, off to the side
  person(ctx, 945, 1460, 0.85, { ...BOSS, face: 'smug' }, t);
  // money either side
  [[135, 900], [945, 930]].forEach(([x, y], i) => at(ctx, x, y, pop(t, 59.6 + i * 0.1, 0.3), 0, () => { for (let k = 0; k < 3; k++) coin(ctx, (k - 1) * 70, -k * 54, 50, { seed: 1800 + i * 5 + k }); }));
  slam(ctx, t, 61.13, W / 2, 700, 'NO ONE CHARGED', 66, { rot: -0.06 });
}

const SCENES = [[S.hook, hook], [S.penny, penny], [S.found, found], [S.boom, boom], [S.salt, salt], [S.drill1, drill1], [S.drill2, drill2], [S.heli, heli], [S.sus, sus], [S.audit, audit], [S.cashed, cashed]];
// Colour-block wipes between scenes, in the colour of the scene that is arriving.
const WIPES = [[S.penny, PAL.blueL, 'up'], [S.found, PAL.teal, 'left'], [S.boom, PAL.mustard, 'up'], [S.salt, PAL.blue, 'left'], [S.drill1, PAL.coral, 'right'], [S.drill2, PAL.mustard, 'up'], [S.heli, PAL.blueL, 'left'], [S.sus, RED, 'right'], [S.audit, PAL.paper, 'up'], [S.cashed, PAL.mustard, 'left']];

/** Behind the speaker. */
export function drawBack(ctx, t, W, H) {
  setClock(t);
  let fn = hook; for (const [t0, f] of SCENES) if (t >= t0) fn = f;
  fn(ctx, t, W, H);
}
/** In front of the speaker. */
export function drawFront(ctx, t, W, H) {
  setClock(t);
  if (t >= S.boom && t < S.salt) boomFront(ctx, t, W, H);
  for (const [t0, color, dir] of WIPES) wipe(ctx, t, t0, W, H, color, dir);
}

/** Sound cues: sparse. */
export const sfx = [
  { t: 1.84, kind: 'coin' },
  { t: 3.24, kind: 'thud' },
  { t: 4.88, kind: 'whoosh' },
  { t: 6.2, kind: 'pop' },
  { t: 8.83, kind: 'whoosh' },
  { t: 10.6, kind: 'ding' },
  { t: 11.6, kind: 'coin' },
  { t: 16.27, kind: 'whoosh' },
  { t: 16.5, kind: 'rise' },
  { t: 18.78, kind: 'coin', gain: 0.9 },
  { t: 21.07, kind: 'whoosh' },
  { t: 25.95, kind: 'thud' },
  { t: 26.64, kind: 'whoosh' },
  { t: 31.64, kind: 'whoosh' },
  { t: 35.85, kind: 'thud' },
  { t: 39.54, kind: 'fall' },
  { t: 41.31, kind: 'whoosh' },
  { t: 44.11, kind: 'thud' },
  { t: 45.02, kind: 'whoosh' },
  { t: 47.0, kind: 'slice' },
  { t: 54.79, kind: 'thud' },
  { t: 57.52, kind: 'whoosh' },
  { t: 59.44, kind: 'coin' },
  { t: 61.13, kind: 'thud' },
];
