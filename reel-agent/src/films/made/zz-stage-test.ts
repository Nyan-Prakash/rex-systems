// @ts-nocheck
// "71 million ounces, and none of it": the Bre-X story, in the Mid-century Cartoon style from
// Lemo-Opuscar. Hand-staged for one take: every time below is a word time from that take's
// clean cut, so the picture lands on the words.
import { setClock } from '../../toon/toon.js';
import {
  PAL, RED, REDD, NAVY, NAVYD, SLAB, JOST, OLEO, pop, go, on2, at, room, title, script, label, card, stamp, coin, pin, person, wipe,
  goldBar, rock, palm, helicopter, rig, doc, clock, magnifier, bubble, chart, hardHat, land,
  shape, ink, plane, text, ellipse, rect, rrect, spline, starPts, sparkle, rays, seg, clamp, lerp, eo, eio, back, hash, TAU, dashed, pointAt, measure,
} from '../../toon/kit';

// Scene starts (seconds) — one per line of the take.
const S = { hook: 0, penny: 4.70, nobody: 7.25, found: 9.61, insane: 15.54, worth: 16.86, trick: 19.87, salt: 21.84, drill: 26.85, wait: 33.30, heli: 37.93, coin: 39.82, none: 41.03, audit: 43.83, outro: 49.1, end: 52.3 };

/** When the speaker is on screen, and how. Read by the composition. */
export const face = [
  { from: S.hook, to: S.penny, mode: 'cutout', cx: 0.5, cy: 0.6, r: 0.34, fill: PAL.mustard },
  { from: S.trick, to: S.salt, mode: 'circle', cx: 0.5, cy: 0.6, r: 0.3, fill: PAL.paper },
  { from: S.coin, to: S.none, mode: 'circle', cx: 0.5, cy: 0.51, r: 0.37, fill: PAL.paper },
  { from: S.outro, to: S.end, mode: 'cutout', cx: 0.5, cy: 0.63, r: 0.32, fill: REDD },
];

/** Sound cues. Sparse: a whoosh on a wipe, the thing that lands on a beat, a stamp. */
export const sfx = [
  { t: 3.77, kind: 'thud' },
  { t: 4.70, kind: 'whoosh' },
  { t: 6.43, kind: 'pop' },
  { t: 9.61, kind: 'whoosh' },
  { t: 12.1, kind: 'ding' },
  { t: 15.54, kind: 'rise' },
  { t: 18.4, kind: 'coin' },
  { t: 19.87, kind: 'whoosh' },
  { t: 23.25, kind: 'tick' },
  { t: 25.5, kind: 'thud' },
  { t: 29.9, kind: 'whoosh' },
  { t: 37.1, kind: 'fall' },
  { t: 40.31, kind: 'ding' },
  { t: 42.3, kind: 'thud' },
  { t: 48.2, kind: 'slice' },
  { t: 50.61, kind: 'thud' },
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

// 0.0  "71 million ounces of gold, and this company found none of it."
function hook(ctx, t, W, H) {
  sunburst(ctx, t, W / 2, H * 0.6, W, H, PAL.teal, PAL.tealL);
  plane(ctx, rect(0, H * 0.86, W, H * 0.14), PAL.tealD, { grain: 0.35 });
  script(ctx, '71 million ounces', W / 2, 180, 96, seg(t, 0.5, 1.6), { fill: PAL.white });
  const gone = t >= 3.747;
  // the gold either side of the speaker, until there is none
  [[130, 900, 1.1], [950, 900, 1.73]].forEach(([x, y, t0], i) => at(ctx, x, y, pop(t, t0, 0.3), 0, () => {
    if (!gone) shape(ctx, starPts(0, -20, 150, 14, 0.78, on2(t) * 0.3 + i), { fill: PAL.mustardL, line: 0, grain: 0.2, seed: 560 + i });
    goldPile(ctx, 0, 0, 0.6, { ghost: gone, color: PAL.paper });
  }));
  at(ctx, W / 2, 700, pop(t, 2.75), 0, () => label(ctx, 'this company found', 0, 0, 46, { fill: PAL.paper }));
  if (gone) [[130, 840], [950, 840]].forEach(([x, y], i) => [0, 1, 2].forEach((k) => sparkle(ctx, x + (k - 1) * 90, y - 60 - 160 * seg(t, 3.747, 4.35) - k * 20, 34 * (1 - seg(t, 3.747, 4.4)), { fill: PAL.white, rot: k + i })));
  slam(ctx, t, 3.77, W / 2, 400, 'NONE', 168, { rot: -0.08 });
  if (!gone) [[60, 1180, 40], [1020, 1140, 32], [80, 1480, 30], [1000, 1440, 44]].forEach(([x, y, r], i) => sparkle(ctx, x, y, r * (0.7 + 0.3 * Math.sin(on2(t) * 5 + i * 2)), { fill: PAL.white, rot: i }));
}

// 4.70  "It started as a tiny penny stock in Calgary,"
function penny(ctx, t, W, H) {
  plane(ctx, rect(0, 0, W, H), PAL.paper, { grain: 0.3 });
  plane(ctx, rect(0, 0, W, 250), PAL.blueL, { grain: 0.3 });
  plane(ctx, rect(0, 1240, W, H - 1240), PAL.paperD, { grain: 0.35 });
  ink(ctx, [[-20, 1240], [W * 0.5, 1240]], 5, { seed: 601, breaks: 0.12 }); ink(ctx, [[W * 0.56, 1240], [W + 20, 1240]], 5, { seed: 602, breaks: 0.1 });
  script(ctx, 'It started as', W / 2, 175, 112, seg(t, S.penny + 0.05, S.penny + 0.5), { fill: NAVY });
  // a very small coin
  at(ctx, 200, 520, pop(t, 5.37, 0.25), 0, () => {
    shape(ctx, starPts(0, 0, 150, 12, 0.8, on2(t) * 0.3), { fill: PAL.mustardL, line: 0, grain: 0.2, seed: 604 });
    shape(ctx, ellipse(0, 0, 84, 84, 30), { fill: PAL.kraft, line: 5, seed: 603, grain: 0.3, breaks: 0.12 });
    ink(ctx, ellipse(0, 0, 64, 64, 24), 2.5, { closed: true, color: PAL.brown, breaks: 0.3, seed: 605 });
    text(ctx, '1¢', 0, 27, { font: SLAB(74), fill: PAL.brown, align: 'center' });
  });
  at(ctx, 660, 520, pop(t, 5.65), 0.02, () => card(ctx, 0, 0, 'a tiny penny stock', 60, { star: PAL.kraftD }));
  // somewhere in Canada
  let P = null;
  at(ctx, 0, 0, t >= 6.3 ? 1 : 0, 0, () => { P = land(ctx, 60, 760, 560, 440, PAL.avocadoL); });
  if (P) { const c = P(0.42, 0.56);
    at(ctx, c[0], c[1], pop(t, 6.43), 0, () => pin(ctx, 0, 0, 1.5));
    at(ctx, c[0] + 40, c[1] + 120, pop(t, 6.6), -0.02, () => card(ctx, 0, 0, 'CALGARY', 56)); }
}

// 7.25  "a stock that basically no one had ever heard of."
function nobody(ctx, t, W, H) {
  room(ctx, W, H, PAL.coralL, PAL.coral, 1330);
  at(ctx, W / 2, 180, pop(t, 7.67), 0, () => label(ctx, 'basically no one', 0, 0, 50, { fill: PAL.ink }));
  // one small investor, shrugging: nobody had heard of it
  const unsure = t > 8.3;
  person(ctx, W / 2, 1400, 1.22, { top: PAL.teal, pants: PAL.brown, face: unsure ? 'sad' : 'neutral', ...(unsure ? SHRUG : {}) }, t);
  [[400, 760, 8.0, -0.2], [690, 740, 8.49, 0.18], [540, 650, 8.97, 0.02]].forEach(([x, y, t0, r], i) =>
    at(ctx, x, y, pop(t, t0, 0.2), r, () => text(ctx, '?', 0, 0, { font: OLEO(170), fill: RED, plate: PAL.ink, align: 'center', seed: 610 + i })));
  at(ctx, W / 2, 1300, pop(t, 8.97), 0.01, () => card(ctx, 0, 0, 'never heard of it', 46, { star: PAL.coralD }));
}

// 9.61  "Then its geologists said they had found one of the biggest gold deposits ever buried in the jungle of Indonesia."
function found(ctx, t, W, H) {
  const gy = 1000;
  plane(ctx, rect(0, 0, W, gy), PAL.tealL, { grain: 0.3 });
  shape(ctx, ellipse(900, 400, 110, 110, 40), { fill: PAL.mustardL, line: 0, grain: 0.2, seed: 701 });
  rays(ctx, 900, 400, 16, 230, PAL.mustardL, { rot: t * 0.1, alpha: 0.5, r0: 140 });
  palm(ctx, 720, gy, 0.62, { seed: 705, lean: -0.08, leaf: PAL.teal });
  palm(ctx, 95, gy, 1.0, { seed: 711 }); palm(ctx, 1000, gy, 0.86, { seed: 721, lean: -0.14 });
  earth(ctx, W, H, gy);
  at(ctx, W / 2, 150, pop(t, S.found + 0.2), 0, () => label(ctx, 'then its geologists said', 0, 0, 46));
  // the find, underground
  const g = pop(t, 12.09, 0.34);
  at(ctx, W / 2 + 90, 1262, g, 0, () => {
    shape(ctx, starPts(0, -10, 250, 18, 0.8, on2(t) * 0.25), { fill: PAL.mustardL, line: 0, grain: 0.2, seed: 730 });
    goldPile(ctx, 0, 0, 1.05);
  });
  if (g > 0.9) [[360, 1180], [900, 1130], [400, 1340], [880, 1350]].forEach(([x, y], i) => sparkle(ctx, x, y, 34 * (0.6 + 0.4 * Math.sin(on2(t) * 7 + i * 2)), { fill: PAL.white, rot: i }));
  at(ctx, W / 2 + 20, 1418, pop(t, 11.84), -0.01, () => card(ctx, 0, 0, 'biggest gold deposit ever', 44, { star: PAL.mustardD }));
  // two geologists, very pleased
  const said = t > 11.17;
  person(ctx, 300, gy, 0.92, { ...GEO, face: said ? 'happy' : 'neutral', armR: said ? { a1: 0.75, a2: 1.15 } : undefined }, t);
  hardHat(ctx, 300, gy, 0.92);
  person(ctx, 520, gy, 0.86, { ...GEO2, face: t > 11.6 ? 'laugh' : 'neutral', ...(t > 11.6 ? CHEER : {}) }, t);
  hardHat(ctx, 520, gy, 0.86, PAL.white);
  at(ctx, 470, 330, pop(t, 11.17) * (t < 13.6 ? 1 : 1 - seg(t, 13.6, 13.9)), -0.02, () => bubble(ctx, 0, 0, 'We found gold!', 62, -130, 190, { maxW: 460 }));
  at(ctx, 880, gy, pop(t, 14.69), 0, () => pin(ctx, 0, 0, 1.25));
  at(ctx, 820, 790, pop(t, 14.85), 0.03, () => card(ctx, 0, 0, 'INDONESIA', 46));
}

// 15.54  "The stock went insane."
function insane(ctx, t, W, H) {
  sunburst(ctx, t, W / 2, H * 0.42, W, H, PAL.mustardL, PAL.mustard, 24);
  plane(ctx, rect(0, H * 0.86, W, H * 0.14), PAL.mustardD, { grain: 0.35 });
  script(ctx, 'The stock', W / 2, 220, 112, seg(t, S.insane + 0.05, S.insane + 0.4), { fill: RED });
  at(ctx, W / 2, 420, pop(t, 15.89), -0.02, () => text(ctx, 'WENT INSANE', 0, 0, { font: SLAB(130), fill: PAL.ink, plate: PAL.white, align: 'center', maxW: 980 }));
  shape(ctx, rrect(110, 560, 860, 820, 24), { fill: PAL.white, line: 5, seed: 801, grain: 0.15, breaks: 0.1 });
  chart(ctx, 170, 1320, 740, 700, [[0, 0.06], [0.18, 0.09], [0.34, 0.07], [0.48, 0.14], [0.6, 0.28], [0.72, 0.52], [0.85, 0.8], [1, 1.03]], eo(seg(t, 15.6, 16.6)));
}

// 16.86  "The company was suddenly worth over 6 billion dollars."
function worth(ctx, t, W, H) {
  sunburst(ctx, t, W / 2, H * 0.4, W, H, PAL.mustardL, PAL.mustard, 24);
  plane(ctx, rect(0, H * 0.86, W, H * 0.14), PAL.mustardD, { grain: 0.35 });
  // investors
  const happy = t > 17.0;
  person(ctx, 210, 1440, 0.78, { top: PAL.avocado, pants: PAL.inkSoft, tie: PAL.mustard, face: happy ? 'laugh' : 'neutral', ...(happy ? CHEER : {}), shake: happy ? 5 : 0 }, t);
  person(ctx, 870, 1440, 0.78, { top: PAL.plum, pants: NAVY, hairStyle: 'side', hair: PAL.brown, face: happy ? 'wow' : 'neutral', ...(t > 17.3 ? CHEER : {}) }, t);
  // what it was suddenly worth
  at(ctx, W / 2, 700, pop(t, 18.1, 0.32), -0.04, () => {
    shape(ctx, starPts(0, 0, 350, 16, 0.8, on2(t) * 0.3), { fill: RED, line: 5.5, seed: 810, grain: 0.3, breaks: 0.08 });
    label(ctx, 'suddenly worth over', 0, -118, 28, { fill: PAL.paper });
    const n = 6 * eo(seg(t, 18.39, 18.95));
    text(ctx, '$' + (n >= 5.95 ? '6' : n.toFixed(1)), 0, 52, { font: SLAB(190), fill: PAL.paper, plate: PAL.ink, align: 'center' });
    text(ctx, 'BILLION', 0, 138, { font: SLAB(76), fill: PAL.mustardL, plate: PAL.ink, align: 'center' });
  });
}
function worthFront(ctx, t, W, H) {
  for (let i = 0; i < 14; i++) {
    const t0 = 18.95 + i * 0.06, u = seg(t, t0, t0 + 0.85);
    if (u <= 0 || u >= 1) continue;
    coin(ctx, W * (0.06 + 0.88 * hash(i, 9)), lerp(-60, H * 1.02, u * u), 54, { squash: 0.35 + 0.65 * Math.abs(Math.cos(on2(t) * 9 + i)), seed: 820 + i });
  }
}

// 19.87  "The trick was simple." (speaker reaction — circle)
function trick(ctx, t, W, H) {
  sunburst(ctx, t, W / 2, H * 0.6, W, H, RED, PAL.coral);
  plane(ctx, rect(0, H * 0.86, W, H * 0.14), REDD, { grain: 0.35 });
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W * clamp(seg(t, S.trick + 0.05, S.trick + 0.9) * 1.1), 400); ctx.clip();
  text(ctx, 'The trick', W / 2, 270, { font: OLEO(180), fill: PAL.paper, plate: PAL.ink, align: 'center', seed: 901 });
  ctx.restore();
  at(ctx, W / 2, 520, pop(t, 21.05), -0.02, () => text(ctx, 'WAS SIMPLE.', 0, 0, { font: SLAB(140), fill: PAL.mustard, plate: PAL.ink, align: 'center', maxW: 980 }));
  [[90, 700, 40], [990, 660, 34], [90, 1380, 30], [990, 1340, 44]].forEach(([x, y, r], i) => sparkle(ctx, x, y, r * (0.7 + 0.3 * Math.sin(on2(t) * 5 + i * 2)), { fill: PAL.white, rot: i }));
}

// 21.84  "their chief geologist was sprinkling gold dust into the rock samples before anyone had tested it."
function salt(ctx, t, W, H) {
  room(ctx, W, H, PAL.blueL, PAL.blue, 1210);
  at(ctx, W / 2, 170, pop(t, S.salt + 0.2), -0.01, () => card(ctx, 0, 0, 'their chief geologist', 52, { star: NAVY }));
  // the bench and the samples
  shape(ctx, rect(170, 1166, 26, 250), { fill: PAL.brownL, line: 4, seed: 1001, grain: 0.3 });
  shape(ctx, rect(604, 1166, 26, 250), { fill: PAL.brownL, line: 4, seed: 1002, grain: 0.3 });
  shape(ctx, rrect(120, 1120, 560, 48, 12), { fill: PAL.brown, line: 5, seed: 1003, grain: 0.4, breaks: 0.1 });
  [240, 400, 560].forEach((x, i) => rock(ctx, x, 1084, 1.0, { seed: 1010 + i * 20, gold: seg(t, 23.6 + i * 0.25, 25.0 + i * 0.2) }));
  // the geologist, shaker in hand
  const shaking = t > 23.1 && t < 25.3, armL = { a1: 3.42 + (shaking ? Math.sin(on2(t) * 26) * 0.05 : 0), a2: 3.25 };
  const reach = go(t, 22.6, 23.1), a = { a1: lerp(1.85, armL.a1, reach), a2: lerp(1.68, armL.a2, reach) };
  person(ctx, 850, 1420, 1.3, { ...GEO, face: t > 23.2 ? 'smug' : 'neutral', armL: a, armsFront: true, blink: t > 24.4 && t < 24.52 ? 1 : 0 }, t);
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
  at(ctx, 300, 640, pop(t, 23.55), -0.03, () => card(ctx, 0, 0, 'gold dust', 56, { star: PAL.mustardD }));
  slam(ctx, t, 25.5, 330, 850, 'BEFORE TESTING', 60, { rot: -0.06 });
}

// 26.85  "Then a big mining company came out to drill the site and find out for themselves if the gold really existed."
function drill(ctx, t, W, H) {
  const gy = 1000;
  plane(ctx, rect(0, 0, W, gy), PAL.mustardL, { grain: 0.3 });
  palm(ctx, 60, gy, 0.84, { seed: 1105 }); palm(ctx, 1030, gy, 0.74, { seed: 1115, lean: -0.12 });
  earth(ctx, W, H, gy);
  at(ctx, W / 2, 170, pop(t, 28.5), -0.01, () => card(ctx, 0, 0, 'a big mining company', 52, { star: RED }));
  // where the gold is meant to be
  const d = lerp(0, 270, eio(seg(t, 30.2, 32.9)));
  dashed(ctx, ellipse(W / 2, 1330, 260, 120, 40).concat([[W / 2 + 260, 1330]]), 6, 22, 16, 0, PAL.paper);
  [[400, 1350, 32.1, -0.15], [545, 1320, 32.3, 0.05], [690, 1355, 32.5, 0.2]].forEach(([x, y, t0, r], i) =>
    at(ctx, x, y, pop(t, t0, 0.2), r, () => text(ctx, '?', 0, 0, { font: OLEO(140), fill: PAL.paper, plate: PAL.ink, align: 'center', seed: 1120 + i })));
  at(ctx, W / 2, gy, pop(t, 29.9, 0.35), 0, () => rig(ctx, 0, 0, 1.08, { depth: d }, t));
  person(ctx, 200, gy, 0.98, { ...BOSS, face: 'neutral', ...FOLDED }, t); hardHat(ctx, 200, gy, 0.98, PAL.white);
  person(ctx, 890, gy, 0.92, { top: PAL.teal, pants: PAL.blueD, face: t > 30.2 ? 'happy' : 'neutral', armL: t > 30.2 ? { a1: 3.5, a2: 3.3 } : undefined }, t); hardHat(ctx, 890, gy, 0.92, RED);
  ctx.save(); ctx.beginPath(); ctx.rect(0, 230, W * clamp(seg(t, 31.98, 32.5) * 1.2), 150); ctx.clip();
  text(ctx, 'is the gold really there?', W / 2, 330, { font: OLEO(84), fill: RED, plate: PAL.white, align: 'center', seed: 1130, maxW: 940 });
  ctx.restore();
}

// 33.30  "And then, right before the results came out, the geologist fell..."
function wait(ctx, t, W, H) {
  plane(ctx, rect(0, 0, W, H), PAL.coralL, { grain: 0.3 });
  rays(ctx, W / 2, H * 0.46, 22, H * 1.2, PAL.pink, { rot: 0.3 + t * 0.05, alpha: 0.8 });
  plane(ctx, rect(0, H * 0.86, W, H * 0.14), PAL.coral, { grain: 0.35 });
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W * clamp(seg(t, S.wait + 0.1, S.wait + 0.7) * 1.1), 300); ctx.clip();
  text(ctx, 'right before', W / 2, 200, { font: OLEO(140), fill: PAL.white, plate: PAL.ink, align: 'center', seed: 1201 });
  ctx.restore();
  at(ctx, 400, 900, pop(t, 33.99, 0.32), 0, () => {
    doc(ctx, 0, 0, 440, 'RESULTS', { rot: -0.05 });
    shape(ctx, starPts(120, 210, 78, 14, 0.82, 0.2), { fill: RED, line: 4, seed: 1210, grain: 0.3, breaks: 0.1 });
    text(ctx, 'soon', 120, 224, { font: OLEO(44), fill: PAL.paper, align: 'center', rot: -0.12 });
  });
  at(ctx, 830, 780, pop(t, 34.23, 0.3), 0, () => clock(ctx, 0, 0, 150, { turn: Math.floor((t - S.wait) * 6) / 14 }));
  at(ctx, W / 2, 1320, pop(t, 34.0), 0.01, () => card(ctx, 0, 0, 'the results came out', 50, { star: RED }));
  // the helicopter arrives, and the geologist slips out as he "fell"
  const u = seg(t, 35.3, S.heli), out = t >= 37.0;
  const hx = lerp(-260, 330, eo(u)), hy = 420 + Math.sin(on2(t) * 5) * 10;
  if (u > 0) {
    helicopter(ctx, hx, hy, 0.9, t, { tilt: 0.06, doorOpen: out });
    if (out) {
      const f = seg(t, 37.0, S.heli), x = hx - 40 - 40 * f, y = lerp(hy + 70, hy + 300, f * f);
      ctx.save(); ctx.translate(x, y); ctx.rotate(-0.4 + f * 1.2); person(ctx, 0, 110, 0.4, { ...GEO, face: 'wow', shadow: false, ...CHEER }, t); ctx.restore();
      at(ctx, hx + 205, hy + 10, pop(t, 37.1, 0.2), 0.15, () => text(ctx, '!', 0, 0, { font: SLAB(150), fill: RED, plate: PAL.ink, align: 'center', seed: 1220 }));
    }
  }
}

// 37.93  "Out of a helicopter over the jungle."
function heli(ctx, t, W, H) {
  plane(ctx, rect(0, 0, W, H), PAL.blueL, { grain: 0.3 });
  [[150, 300, 1.2], [800, 200, 0.9], [620, 760, 1.0]].forEach(([x, y, s], i) => shape(ctx, spline([[x - 130 * s, y], [x - 80 * s, y - 46 * s], [x, y - 60 * s], [x + 90 * s, y - 40 * s], [x + 140 * s, y], [x + 60 * s, y + 20 * s], [x - 70 * s, y + 20 * s]], true, 6), { fill: PAL.white, line: 0, grain: 0.15, seed: 1301 + i }));
  const hx = lerp(330, 560, eo(seg(t, S.heli, 38.6))), hy = 420 + Math.sin(on2(t) * 5) * 10;
  helicopter(ctx, hx, hy, 0.9, t, { tilt: 0.04, doorOpen: true });
  const u = seg(t, S.heli, 39.3), x = hx - 60 - 60 * u, y = lerp(hy + 100, 1330, u * u);
  dashed(ctx, [[x + 10, hy + 90], [x + 4, Math.max(hy + 100, y - 150)]], 6, 18, 16, 0, PAL.white);
  if (u < 1) { ctx.save(); ctx.translate(x, y); ctx.rotate(-0.5 + u * 2.4); person(ctx, 0, 110, 0.4, { ...GEO, face: 'wow', shadow: false, ...CHEER }, t); ctx.restore(); }
  // the jungle below
  plane(ctx, rect(0, 1330, W, H - 1330), PAL.tealD, { grain: 0.4 });
  for (let i = 0; i < 7; i++) palm(ctx, 40 + i * 170 + (i % 2) * 30, 1720, 1.0 + 0.12 * (i % 3), { seed: 1320 + i * 11, lean: i % 2 ? -0.1 : 0.12, leaf: i % 2 ? PAL.teal : PAL.tealD });
  const land = seg(t, 39.25, 39.7);
  if (land > 0 && land < 1) [[-70, -30], [0, -70], [70, -30], [-30, 10], [40, 0]].forEach(([dx, dy], i) => sparkle(ctx, hx - 120 + dx * (1 + land), 1340 + dy * (1 + land), 40 * (1 - land), { fill: PAL.avocadoL, rot: i }));
  at(ctx, 760, 1150, pop(t, 38.63), 0.01, () => card(ctx, 0, 0, 'over the jungle', 50, { star: PAL.tealD }));
}

// 39.82  "What a coincidence." (speaker reaction — circle)
function coincidence(ctx, t, W, H) {
  sunburst(ctx, t, W / 2, H * 0.51, W, H, PAL.mustard, PAL.mustardL, 22);
  plane(ctx, rect(0, H * 0.86, W, H * 0.14), PAL.mustardD, { grain: 0.35 });
  text(ctx, 'What a', W / 2, 230, { font: OLEO(150), fill: RED, plate: PAL.white, align: 'center', seed: 1401 });
  at(ctx, W / 2, 430, pop(t, 40.31, 0.22), -0.02, () => text(ctx, 'COINCIDENCE.', 0, 0, { font: SLAB(118), fill: PAL.ink, plate: PAL.white, align: 'center', maxW: 990 }));
}

// 41.03  "The drilling found basically no gold."
function none(ctx, t, W, H) {
  const gy = 560;
  plane(ctx, rect(0, 0, W, gy), PAL.mustardL, { grain: 0.3 });
  earth(ctx, W, H, gy);
  at(ctx, W / 2, 180, pop(t, S.none + 0.1), 0, () => label(ctx, 'the drilling found', 0, 0, 50));
  rig(ctx, W / 2, gy, 0.6, { depth: lerp(380, 560, eio(seg(t, S.none, 42.0))) }, t);
  // the hole where the gold was meant to be
  at(ctx, W / 2 + 200, 1240, pop(t, 41.4, 0.25), 0, () => goldPile(ctx, 0, 0, 0.95, { ghost: true, color: PAL.paper }));
  at(ctx, 300, 1280, pop(t, 41.5, 0.25), 0, () => rock(ctx, 0, 0, 1.3, { seed: 1501 }));
  slam(ctx, t, 42.3, W / 2, 850, 'NO GOLD', 170, { rot: -0.08 });
  at(ctx, W / 2, 1420, pop(t, 41.82), 0.01, () => card(ctx, 0, 0, 'basically none', 48, { star: RED }));
}

// 43.83  "an outside audit came and it came out that the whole deposit never existed,
//         and this is called the biggest fraud in mining history."
function audit(ctx, t, W, H) {
  // the close: the speaker, and the verdict
  if (t >= S.outro) {
    sunburst(ctx, t, W / 2, H * 0.63, W, H, RED, PAL.coral);
    plane(ctx, rect(0, H * 0.86, W, H * 0.14), REDD, { grain: 0.35 });
    ctx.save(); ctx.beginPath(); ctx.rect(0, 180, W * clamp(seg(t, 50.05, 50.55) * 1.3), 220); ctx.clip();
    text(ctx, 'the biggest', W / 2, 340, { font: OLEO(170), fill: PAL.paper, plate: PAL.ink, align: 'center', seed: 1701 });
    ctx.restore();
    at(ctx, W / 2, 630, t < 50.61 ? 0 : lerp(2.2, 1, eo(seg(t, 50.61, 50.81))), -0.03, () => text(ctx, 'FRAUD', 0, 0, { font: SLAB(250), fill: PAL.mustard, plate: PAL.ink, align: 'center', maxW: 960 }));
    at(ctx, W / 2, 760, pop(t, 51.29), 0, () => label(ctx, 'in mining history', 0, 0, 54, { fill: PAL.paper }));
    [[80, 900, 40], [1000, 860, 34], [90, 1420, 30], [1000, 1400, 40]].forEach(([x, y, r], i) => sparkle(ctx, x, y, r * (0.7 + 0.3 * Math.sin(on2(t) * 5 + i * 2)), { fill: PAL.white, rot: i }));
    return;
  }
  room(ctx, W, H, PAL.paper, PAL.kraft, 1210);
  at(ctx, W / 2, 170, pop(t, S.audit + 0.2), -0.01, () => card(ctx, 0, 0, 'an outside audit', 54, { star: PAL.plum }));
  // the map of the deposit, on the wall
  const fake = t >= 47.87;
  shape(ctx, rect(548, 470, 440, 560), { fill: PAL.kraftD, line: 5, seed: 1601, grain: 0.35, breaks: 0.1 });
  shape(ctx, rect(576, 498, 384, 504), { fill: PAL.white, line: 3.5, seed: 1602, grain: 0.15 });
  label(ctx, 'the deposit', 768, 560, 34);
  plane(ctx, rect(590, 700, 356, 288), PAL.brownL, { grain: 0.4 });
  plane(ctx, rect(590, 690, 356, 18), PAL.avocado, { grain: 0.3 });
  goldPile(ctx, 768, 870, 0.78, { ghost: fake });
  if (!fake) [[640, 780], [900, 800]].forEach(([x, y], i) => sparkle(ctx, x, y, 26 * (0.6 + 0.4 * Math.sin(on2(t) * 7 + i * 2)), { fill: PAL.white, rot: i }));
  const x1 = seg(t, 47.87, 48.1), x2 = seg(t, 48.1, 48.35);
  if (x1 > 0) ink(ctx, [[590, 520], [946, 980]], 26, { color: RED, seed: 1610, upto: x1, taper: false });
  if (x2 > 0) ink(ctx, [[946, 520], [590, 980]], 26, { color: RED, seed: 1611, upto: x2, taper: false });
  // the auditor takes a close look
  const look = go(t, 45.0, 45.6), armR = { a1: lerp(1.3, 0.2, look), a2: lerp(1.48, -0.75, look) };
  const hand = person(ctx, 260, 1420, 1.32, { ...AUDITOR, face: fake ? 'wow' : t > 45.9 ? 'sad' : 'neutral', armR }, t);
  if (look > 0.5) magnifier(ctx, hand[0] + 46, hand[1] - 96, 84, { ang: 2.2 });
  slam(ctx, t, 48.2, 690, 1150, 'NEVER EXISTED', 66, { rot: -0.05 });
}

const SCENES = [[S.hook, hook], [S.penny, penny], [S.nobody, nobody], [S.found, found], [S.insane, insane], [S.worth, worth], [S.trick, trick], [S.salt, salt], [S.drill, drill], [S.wait, wait], [S.heli, heli], [S.coin, coincidence], [S.none, none], [S.audit, audit]];
// Colour-block wipes between scenes; the wait into the helicopter is a straight cut.
const WIPES = [[S.penny, RED, 'up'], [S.nobody, PAL.coral, 'left'], [S.found, PAL.teal, 'left'], [S.insane, PAL.mustard, 'up'], [S.worth, PAL.mustardD, 'right'], [S.trick, RED, 'right'], [S.salt, PAL.blue, 'left'], [S.drill, PAL.mustard, 'up'], [S.wait, PAL.coral, 'right'], [S.coin, PAL.mustard, 'up'], [S.none, PAL.brown, 'left'], [S.audit, PAL.paper, 'up'], [S.outro, RED, 'right']];

/** Behind the speaker. */
export function drawBack(ctx, t, W, H) {
  setClock(t);
  let fn = hook; for (const [t0, f] of SCENES) if (t >= t0) fn = f;
  fn(ctx, t, W, H);
}
/** In front of the speaker. */
export function drawFront(ctx, t, W, H) {
  setClock(t);
  if (t >= S.worth && t < S.trick) worthFront(ctx, t, W, H);
  for (const [t0, color, dir] of WIPES) wipe(ctx, t, t0, W, H, color, dir);
}
