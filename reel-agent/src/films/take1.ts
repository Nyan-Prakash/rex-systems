// @ts-nocheck
// "Careful who you laugh at": Netflix and Blockbuster, in the Mid-century Cartoon
// style from Lemo-Opuscar. Every time below is a word time from this take's clean
// cut (runs/take1/cut.json), so the picture lands on the words.
import { setClock } from '../toon/toon.js';
import {
  PAL, RED, REDD, NAVY, NAVYD, SLAB, JOST, OLEO, pop, go, on2, at, room, title, script, label, card, stamp, medallion,
  envelope, coin, bill, store, miniStore, airplane, pin, usMap, screen, person, wipe,
  shape, ink, plane, text, ellipse, rect, rrect, spline, starPts, sparkle, rays, seg, clamp, lerp, eo, eio, back, hash, TAU, dashed, pointAt, measure,
} from '../toon/kit';

// Scene starts (seconds).
const S = { intro: 0, dallas: 6.4, stores: 10.6, pitch: 15.6, laugh: 20.2, no: 24.9, home: 26.0, pivot: 29.1, bust: 31.7, worth: 34.5, one: 37.2, bend: 40.4, outro: 41.9, end: 43.4 };

/** When the speaker is on screen, and how. Read by the composition. */
export const face = [
  { from: S.intro, to: S.dallas, mode: 'cutout', cx: 0.5, cy: 0.56, r: 0.37, fill: PAL.mustard },
  { from: S.laugh, to: S.no, mode: 'circle', cx: 0.74, cy: 0.27, r: 0.21, fill: PAL.paper },
  { from: S.outro, to: S.end, mode: 'cutout', cx: 0.5, cy: 0.58, r: 0.37, fill: PAL.mustard },
];

const sunburst = (ctx, t, cx, cy, W, H, a, b, n = 28) => {
  plane(ctx, rect(0, 0, W, H), a, { grain: 0.3 });
  rays(ctx, cx, cy, n, H * 1.3, b, { rot: t * 0.12, alpha: 0.9 });
};

function intro(ctx, t, W, H) {
  sunburst(ctx, t, W / 2, H * 0.52, W, H, PAL.teal, PAL.tealL);
  plane(ctx, rect(0, H * 0.86, W, H * 0.14), PAL.tealD, { grain: 0.35 });
  if (t < 1.22) {
    script(ctx, 'the year', W / 2, 190, 120, seg(t, 0.05, 0.4), { fill: PAL.white });
    at(ctx, W / 2, 470, pop(t, 0.5), -0.03, () => text(ctx, '2000', 0, 0, { font: SLAB(300), fill: PAL.paper, plate: PAL.ink, align: 'center' }));
  } else if (t < 4.85) {
    at(ctx, W / 2, 330, pop(t, 1.22), 0, () => text(ctx, 'NETFLIX', 0, 0, { font: SLAB(190), fill: PAL.paper, plate: RED, align: 'center' }));
    at(ctx, W / 2, 470, pop(t, 2.0), 0, () => card(ctx, 0, 0, 'a tiny company', 56));
  } else {
    at(ctx, W / 2, 290, pop(t, 4.9), -0.04, () => text(ctx, 'LOSING', 0, 0, { font: SLAB(170), fill: PAL.paper, plate: PAL.ink, align: 'center' }));
    at(ctx, W / 2, 480, pop(t, 5.35), 0.03, () => text(ctx, 'MONEY', 0, 0, { font: SLAB(190), fill: PAL.mustard, plate: PAL.ink, align: 'center' }));
  }
  [[80, 640, 44], [1000, 600, 34], [90, 1380, 30], [990, 1340, 46]].forEach(([x, y, r], i) => sparkle(ctx, x, y, r * (0.7 + 0.3 * Math.sin(on2(t) * 5 + i * 2)), { fill: PAL.white, rot: i }));
}
function introFront(ctx, t, W, H) {
  // red envelopes mailed across the frame on "mails DVDs in red envelopes"
  for (let i = 0; i < 4; i++) {
    const t0 = 2.75 + i * 0.5, u = seg(t, t0, t0 + 1.25);
    if (u <= 0 || u >= 1) continue;
    const dir = i % 2 ? -1 : 1, x = dir > 0 ? lerp(-160, W + 160, u) : lerp(W + 160, -160, u), y = H * (0.6 + 0.04 * i) - Math.sin(u * Math.PI) * 190;
    dashed(ctx, [[x - dir * 300, y + 60 * Math.cos(u * Math.PI) + 30], [x - dir * 110, y + 10]], 7, 22, 16, 0, PAL.white);
    envelope(ctx, x, y, 1.25, dir * (0.25 - u * 0.5) + Math.sin(on2(t) * 9) * 0.04);
  }
  if (t > 3.9 && t < 4.85) at(ctx, W * 0.5, H * 0.345, pop(t, 3.95), -0.03, () => card(ctx, 0, 0, 'DVDs by mail', 54, { star: RED }));
  // coins fall away on "losing money fast"
  for (let i = 0; i < 11; i++) {
    const t0 = 4.95 + i * 0.1, u = seg(t, t0, t0 + 0.95);
    if (u <= 0 || u >= 1) continue;
    const x = W * (0.08 + 0.84 * hash(i, 9)), y = lerp(H * 0.3, H * 1.02, u * u);
    coin(ctx, x, y, 52, { squash: 0.35 + 0.65 * Math.abs(Math.cos(on2(t) * 9 + i)), seed: 300 + i });
  }
}

function dallas(ctx, t, W, H) {
  plane(ctx, rect(0, 0, W, H), PAL.paper, { grain: 0.3 });
  plane(ctx, rect(0, 0, W, 250), PAL.blueL, { grain: 0.3 });
  script(ctx, 'Off to Dallas', W / 2, 180, 120, seg(t, S.dallas + 0.15, S.dallas + 0.7), { fill: NAVY });
  const P = usMap(ctx, 60, 280, 960, 560, PAL.avocadoL);
  const a = P('losGatos'), b = P('dallas');
  const route = []; for (let i = 0; i <= 40; i++) { const u = i / 40; route.push([lerp(a[0], b[0], u), lerp(a[1], b[1], u) - Math.sin(u * Math.PI) * 190]); }
  const u = go(t, 6.75, 8.0);
  shape(ctx, ellipse(a[0], a[1], 15, 15, 16), { fill: RED, line: 4, seed: 401, grain: 0 });
  dashed(ctx, route, 8, 24, 18, 0, PAL.ink, u);
  const pt = pointAt(route, Math.max(0.03, u));
  if (u < 1) airplane(ctx, pt.x, pt.y - 10, 0.9, pt.a);
  at(ctx, b[0], b[1], pop(t, 7.85), 0, () => pin(ctx, 0, 0, 1.2));
  at(ctx, b[0] + 150, b[1] - 150, pop(t, 7.95), 0.03, () => card(ctx, 0, 0, 'DALLAS, TEXAS', 44));
  // the king of movie rentals
  const k = pop(t, 8.3, 0.35);
  at(ctx, W / 2, 1410, k, 0, () => {
    shape(ctx, starPts(0, -170, 380, 18, 0.8, t * 0.1), { fill: PAL.mustardL, line: 0, grain: 0.2, seed: 402 });
    store(ctx, 0, 0, 480, 340, { sign: t > 9.75 ? 'BLOCKBUSTER' : '' });
  });
  const c = seg(t, 8.75, 9.05);
  if (c > 0) { const cy = lerp(820, 1078, eo(c));
    shape(ctx, [[W / 2 - 105, cy], [W / 2 - 120, cy - 112], [W / 2 - 58, cy - 56], [W / 2, cy - 138], [W / 2 + 58, cy - 56], [W / 2 + 120, cy - 112], [W / 2 + 105, cy]], { fill: PAL.mustard, line: 5, seed: 403, grain: 0.3, breaks: 0.08 });
    [-120, 0, 120].forEach((dx, i) => shape(ctx, ellipse(W / 2 + dx, cy - (i === 1 ? 142 : 116), 14, 14, 12), { fill: RED, line: 3, seed: 404 + i, grain: 0 })); }
  at(ctx, W / 2, 900, pop(t, 9.2), -0.02, () => card(ctx, 0, 0, 'king of movie rentals', 46, { star: PAL.mustardD }));
}

function stores(ctx, t, W, H) {
  plane(ctx, rect(0, 0, W, H), PAL.blueL, { grain: 0.3 });
  plane(ctx, rect(0, 470, W, 640), PAL.paper, { grain: 0.3 });
  const n = Math.round(9000 * eo(seg(t, 10.65, 11.7)));
  text(ctx, n.toLocaleString('en-US'), W / 2, 330, { font: SLAB(250), fill: PAL.ink, plate: PAL.mustard, align: 'center' });
  at(ctx, W / 2, 420, pop(t, 11.5), 0, () => label(ctx, 'stores', 0, 0, 54));
  for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) {
    const i = r * 6 + c, p = pop(t, 10.7 + i * 0.045, 0.2);
    at(ctx, 140 + c * 160, 610 + r * 120, p, 0, () => miniStore(ctx, 0, 0, 1.15, 500 + i * 3));
  }
  at(ctx, W / 2, 800, pop(t, 12.25), -0.05, () => {
    shape(ctx, starPts(0, 0, 330, 14, 0.78, 0.2), { fill: PAL.avocado, line: 5, seed: 601, grain: 0.3, breaks: 0.1 });
    text(ctx, 'BILLIONS', 0, 10, { font: SLAB(104), fill: PAL.paper, plate: PAL.ink, align: 'center' });
    label(ctx, 'in revenue', 0, 80, 38, { fill: PAL.paper });
  });
  at(ctx, W / 2, 1200, t < 13.4 ? 0 : lerp(2.4, 1, eo(seg(t, 13.4, 13.58))), 0, () => stamp(ctx, 0, 0, 'LATE FEES', 110, { fill: PAL.paper, rot: -0.07 }));
  for (let i = 0; i < 12; i++) {
    const t0 = 14.4 + i * 0.07, u = seg(t, t0, t0 + 0.45);
    if (u <= 0) continue;
    const x = 130 + (i % 6) * 164 + (i > 5 ? 40 : 0), y = lerp(-80, 1430 - Math.floor(i / 6) * 34, eo(u));
    coin(ctx, x, y, 56, { squash: u < 1 ? 0.5 + 0.5 * Math.abs(Math.cos(u * 9)) : 0.42, seed: 610 + i });
  }
}

function pitch(ctx, t, W, H) {
  room(ctx, W, H, PAL.mustardL, PAL.mustard, 1200);
  script(ctx, 'The pitch', W / 2, 170, 120, seg(t, S.pitch + 0.1, S.pitch + 0.6), { fill: RED });
  // the offer, then what they would do in return
  const second = t > 18.5;
  if (!second) at(ctx, W / 2, 480, pop(t, 16.55, 0.32) * 0.82, -0.04, () => {
    shape(ctx, starPts(0, 0, 330, 16, 0.8, on2(t) * 0.3), { fill: RED, line: 5.5, seed: 704, grain: 0.3, breaks: 0.08 });
    label(ctx, 'buy us for', 0, -84, 40, { fill: PAL.paper });
    if (t > 17.1) { text(ctx, '$50', 0, 60, { font: SLAB(170), fill: PAL.paper, plate: PAL.ink, align: 'center' });
      text(ctx, 'MILLION', 0, 138, { font: SLAB(70), fill: PAL.mustardL, plate: PAL.ink, align: 'center' }); }
  });
  else at(ctx, W / 2, 480, pop(t, 18.52, 0.3) * 0.82, 0.03, () => {
    shape(ctx, starPts(0, 0, 330, 16, 0.8, on2(t) * 0.3), { fill: PAL.teal, line: 5.5, seed: 705, grain: 0.3, breaks: 0.08 });
    screen(ctx, 0, -70, 200, 138, { play: 0.9, fill: PAL.paper });
    label(ctx, "we'll run your", 0, 96, 36, { fill: PAL.paper });
    text(ctx, 'ONLINE', 0, 170, { font: SLAB(72), fill: PAL.paper, plate: PAL.ink, align: 'center' });
  });
  // desk, the Blockbuster boss with folded arms, and the founder holding out an envelope
  shape(ctx, rrect(350, 1150, 380, 46, 12), { fill: PAL.brown, line: 5, seed: 701, grain: 0.4, breaks: 0.1 });
  shape(ctx, rect(392, 1196, 26, 210), { fill: PAL.brownL, line: 4, seed: 702, grain: 0.3 });
  shape(ctx, rect(662, 1196, 26, 210), { fill: PAL.brownL, line: 4, seed: 703, grain: 0.3 });
  person(ctx, 880, 1420, 1.3, { top: NAVY, pants: NAVYD, tie: RED, hairStyle: 'side', hair: PAL.chromeD, face: t > 17.9 ? 'smug' : 'neutral',
    armL: { a1: 1.2, a2: -0.5 }, armR: { a1: 1.95, a2: 3.6 }, armsFront: true }, t);
  const reach = go(t, 16.5, 16.9), hand = person(ctx, 200, 1420, 1.3, { top: PAL.teal, pants: PAL.brown, glasses: true, face: t > 16.6 ? 'happy' : 'neutral',
    armR: { a1: lerp(1.3, 0.25, reach), a2: lerp(1.48, -0.35, reach) } }, t);
  if (reach > 0.5) envelope(ctx, hand[0] + 50, hand[1] - 46, 0.9, -0.2 + Math.sin(on2(t) * 6) * 0.04);
}

function laugh(ctx, t, W, H) {
  const hold = t > 23.55;
  sunburst(ctx, t, W * 0.36, H * 0.56, W, H, PAL.coralL, PAL.pink, 22);
  plane(ctx, rect(0, H * 0.72, W, H * 0.3), PAL.coral, { grain: 0.35 });
  // the boss, close: body held, only the face works
  person(ctx, W * 0.36, 2260, 2.25, { top: NAVY, pants: NAVYD, tie: RED, hairStyle: 'side', hair: PAL.chromeD, shadow: false,
    face: hold ? 'hold' : t > 21.9 ? 'smug' : 'neutral', shake: hold ? 16 : 0, blink: t > 21.2 && t < 21.32 ? 1 : 0,
    armL: { a1: 1.9, a2: 1.7 }, armR: { a1: 1.25, a2: 1.45 } }, t);
  if (hold) {
    [[0.07, 0.4, 23.7], [0.62, 0.52, 23.95], [0.1, 0.62, 24.2], [0.6, 0.66, 24.45]].forEach(([x, y, t0], i) =>
      at(ctx, W * x, H * y, pop(t, t0, 0.2), (i % 2 ? 0.2 : -0.25), () => text(ctx, i % 2 ? 'ha' : 'pff', 0, 0, { font: OLEO(120), fill: PAL.white, plate: PAL.ink, align: 'center', seed: 800 + i })));
    [[0.2, 0.36], [0.53, 0.38]].forEach(([x, y], i) => sparkle(ctx, W * x, H * y, 30 + 12 * Math.sin(on2(t) * 30 + i), { fill: PAL.white, rot: 0.4 }));
  }
  at(ctx, W * 0.5, 160, pop(t, S.laugh + 0.3), -0.02, () => card(ctx, 0, 0, "Blockbuster's CEO", 50, { star: NAVY }));
}

function no(ctx, t, W, H) {
  plane(ctx, rect(0, 0, W, H), RED, { grain: 0.4 });
  rays(ctx, W / 2, H * 0.44, 20, H * 1.2, REDD, { rot: 0.2, alpha: 0.5 });
  at(ctx, W / 2, 470, pop(t, S.no + 0.05, 0.2), 0, () => label(ctx, 'the answer was', 0, 0, 56, { fill: PAL.paper }));
  const k = t < 25.32 ? 0 : lerp(2.6, 1, eo(seg(t, 25.32, 25.5)));
  at(ctx, W / 2, H * 0.44, k, -0.08, () => {
    ink(ctx, ellipse(0, -10, 400, 300, 60), 22, { closed: true, color: PAL.paper, breaks: 0.06, seed: 901, taper: false });
    ink(ctx, ellipse(0, -10, 356, 258, 60), 7, { closed: true, color: PAL.paper, breaks: 0.2, seed: 902, taper: false });
    text(ctx, 'NO.', 0, 110, { font: SLAB(340), fill: PAL.paper, plate: PAL.ink, align: 'center' });
  });
}

function home(ctx, t, W, H) {
  room(ctx, W, H, PAL.tealL, PAL.teal, 1210);
  // the flight home, right to left
  const route = []; for (let i = 0; i <= 40; i++) { const u = i / 40; route.push([lerp(W + 120, -160, u), 430 - Math.sin(u * Math.PI) * 170]); }
  const u = seg(t, 26.1, 27.6);
  dashed(ctx, route, 8, 24, 18, 0, PAL.white, u);
  const pt = pointAt(route, clamp(u, 0.02, 1)); if (u < 1) airplane(ctx, pt.x, pt.y, 1.05, pt.a);
  at(ctx, W / 2, 250, pop(t, 26.45), 0.02, () => card(ctx, 0, 0, 'flew home', 50, { star: PAL.teal }));
  const broke = t > 27.45, going = t > 28.05;
  person(ctx, 290, 1420, 1.5, { top: PAL.teal, pants: PAL.brown, glasses: true, face: going ? 'happy' : broke ? 'sad' : 'neutral',
    armL: broke && !going ? { a1: 2.5, a2: 3.2 } : undefined, armR: going ? { a1: 0.1, a2: -0.9 } : broke ? { a1: 0.65, a2: -0.1 } : undefined }, t);
  if (broke && !going) { // pockets turned out
    shape(ctx, [[204, 1000], [150, 1050], [214, 1066]], { fill: PAL.white, line: 3.5, seed: 1001, grain: 0.1 });
    shape(ctx, [[376, 1000], [430, 1050], [366, 1066]], { fill: PAL.white, line: 3.5, seed: 1002, grain: 0.1 });
  }
  at(ctx, 730, 620, t < 27.5 ? 0 : lerp(2.2, 1, eo(seg(t, 27.5, 27.66))), 0, () => stamp(ctx, 0, 0, 'BROKE', 130, { fill: PAL.paper, rot: 0.09 }));
  if (going) {
    for (let i = 0; i < 4; i++) {
      const x = ((t - 28.05) * 420 + i * 300) % 1200 - 60 + 420, hopY = Math.abs(Math.sin(on2(t) * 9 + i)) * 26;
      if (x > 520 && x < W + 120) envelope(ctx, x, 1340 - hopY, 0.8, Math.sin(on2(t) * 9 + i) * 0.08);
    }
    at(ctx, 760, 900, pop(t, 28.1), -0.02, () => text(ctx, 'kept going', 0, 0, { font: OLEO(120), fill: PAL.white, plate: PAL.ink, align: 'center' }));
  }
}

function pivot(ctx, t, W, H) {
  // two colour blocks: what they dropped, what they started
  plane(ctx, rect(0, 0, W, H * 0.47), PAL.paper, { grain: 0.3 });
  plane(ctx, rect(0, H * 0.47, W, H * 0.53), PAL.tealDD, { grain: 0.35 });
  at(ctx, W / 2, 190, pop(t, S.pivot + 0.1), 0, () => label(ctx, 'dropped', 0, 0, 50));
  const cut = seg(t, 29.75, 29.9), fall = eo(seg(t, 29.9, 30.4));
  // the stamp is sliced by an ink line, then its halves fall apart
  [-1, 1].forEach((side) => {
    ctx.save(); ctx.translate(side * -26 * fall, side * 70 * fall); ctx.rotate(side * 0.05 * fall); ctx.beginPath();
    if (side < 0) { ctx.moveTo(-100, 0); ctx.lineTo(W + 100, 0); ctx.lineTo(W + 100, 400); ctx.lineTo(-100, 640); } else { ctx.moveTo(-100, 640); ctx.lineTo(W + 100, 400); ctx.lineTo(W + 100, 900); ctx.lineTo(-100, 900); }
    ctx.closePath(); ctx.clip();
    at(ctx, W / 2, 520, pop(t, S.pivot + 0.25), 0, () => stamp(ctx, 0, 0, 'LATE FEES', 150, { rot: -0.05 }));
    ctx.restore();
  });
  if (cut > 0 && fall < 0.3) ink(ctx, [[-20, 645], [lerp(-20, W + 20, cut), lerp(645, 395, cut)]], 12, { seed: 1101, taper: true });
  const tv = pop(t, 30.45, 0.3);
  at(ctx, W / 2, 1150, tv, 0, () => {
    const pulse = (t - 30.6) * 1.3;
    for (let i = 0; i < 3; i++) { const r = 230 + ((pulse + i / 3) % 1) * 300; if (t > 30.6) ink(ctx, ellipse(0, -10, r, r * 0.78, 50), 7, { closed: true, color: PAL.tealL, breaks: 0.25, seed: 1110 + i, alpha: 1 - ((pulse + i / 3) % 1), taper: false }); }
    screen(ctx, 0, 0, 420, 290, { play: pop(t, 30.75, 0.22), fill: PAL.paper });
  });
  at(ctx, W / 2, 1450, pop(t, 30.9), -0.02, () => text(ctx, 'STREAMING', 0, 0, { font: SLAB(128), fill: PAL.paper, plate: RED, align: 'center' }));
}

function bust(ctx, t, W, H) {
  const dead = t > 33.65;
  room(ctx, W, H, dead ? PAL.paperDD : PAL.paperD, dead ? PAL.chromeD : PAL.kraft, 1280);
  // a calendar page counting ten years
  const yr = 2000 + Math.min(10, Math.floor(seg(t, 31.75, 32.6) * 10 + 1e-6));
  shape(ctx, rrect(300, 190, 480, 400, 24), { fill: PAL.white, line: 6, seed: 1201, grain: 0.2, breaks: 0.08 });
  shape(ctx, rrect(300, 190, 480, 110, 24), { fill: RED, line: 6, seed: 1202, grain: 0.3, breaks: 0.08 });
  [390, 690].forEach((x, i) => shape(ctx, rrect(x - 14, 150, 28, 84, 12), { fill: PAL.chrome, line: 4, seed: 1203 + i, grain: 0.1 }));
  label(ctx, 'ten years later', 540, 266, 34, { fill: PAL.paper });
  text(ctx, String(yr), 540, 520, { font: SLAB(180), fill: PAL.ink, plate: PAL.mustard, align: 'center', seed: 1210 + yr });
  at(ctx, W / 2, 1400, pop(t, 32.65, 0.32), 0, () => store(ctx, 0, 0, 640, 480, { sign: 'BLOCKBUSTER', closed: dead, tilt: dead ? 0.09 : 0 }));
  at(ctx, W / 2, 1130, t < 33.75 ? 0 : lerp(2.5, 1, eo(seg(t, 33.75, 33.92))), 0, () => stamp(ctx, 0, 0, 'BANKRUPT', 126, { fill: PAL.paper, rot: -0.1 }));
}

function worth(ctx, t, W, H) {
  sunburst(ctx, t, W / 2, H * 0.74, W, H, PAL.mustard, PAL.mustardL, 26);
  script(ctx, 'Today', W / 2, 220, 140, seg(t, S.worth + 0.1, S.worth + 0.55), { fill: RED });
  at(ctx, W / 2, 330, pop(t, 34.75), 0, () => label(ctx, 'Netflix is worth', 0, 0, 48));
  // a climbing line with a red envelope riding its tip
  const pts = [[90, 1340], [260, 1290], [400, 1310], [560, 1150], [700, 1180], [850, 920], [1000, 640]], u = go(t, 34.9, 36.3);
  ink(ctx, spline(pts, false, 10), 16, { upto: u, seed: 1301, taper: false, breaks: 0.04 });
  const tip = pointAt(spline(pts, false, 10), Math.max(0.02, u));
  envelope(ctx, tip.x, tip.y - 30, 0.75, tip.a * 0.5);
  at(ctx, W / 2, 620, pop(t, 35.55, 0.3), -0.03, () => title(ctx, 'HUNDREDS', 0, 0, 170, 940, { fill: PAL.ink, plate: PAL.paper, lines: 1 }));
  at(ctx, W / 2, 730, pop(t, 35.85), 0, () => label(ctx, 'of', 0, 0, 60));
  at(ctx, W / 2, 910, pop(t, 36.1, 0.3), 0.02, () => title(ctx, 'BILLIONS', 0, 0, 190, 980, { fill: RED, plate: PAL.ink, lines: 1 }));
  [[130, 1120, 0], [940, 1180, 1], [330, 1330, 2]].forEach(([x, y, i]) => at(ctx, x, y, pop(t, 36.2 + i * 0.12), i * 0.3, () => bill(ctx, 0, 0, 1.1, 0, 1310 + i * 3)));
}

function one(ctx, t, W, H) {
  plane(ctx, rect(0, 0, W, H), PAL.blueL, { grain: 0.3 });
  plane(ctx, rect(0, 1180, W, H - 1180), PAL.blue, { grain: 0.35 });
  const P = usMap(ctx, 30, 420, 1020, 660, PAL.paper), b = P('bend');
  at(ctx, 230, 250, t < 38.05 ? 0 : lerp(2.2, 1, eo(seg(t, 38.05, 38.22))), -0.06, () => medallion(ctx, 0, 0, 150, '1'));
  at(ctx, 660, 250, pop(t, 38.3), 0, () => { text(ctx, 'store', 0, -10, { font: SLAB(120), fill: PAL.ink, plate: PAL.mustard, align: 'center' }); text(ctx, 'left', 0, 110, { font: SLAB(120), fill: PAL.ink, plate: PAL.mustard, align: 'center' }); });
  const drop = seg(t, 39.3, 39.55);
  if (t > 39.55) for (let i = 0; i < 2; i++) { const r = ((t - 39.55) * 0.9 + i / 2) % 1; ink(ctx, ellipse(b[0], b[1], 30 + r * 110, 12 + r * 40, 30), 6, { closed: true, color: RED, alpha: 1 - r, breaks: 0.2, seed: 1401 + i, taper: false }); }
  if (drop > 0) pin(ctx, b[0], lerp(b[1] - 500, b[1], eo(drop)), 1.5);
  at(ctx, b[0] + 310, b[1] + 150, pop(t, 39.6), 0.02, () => card(ctx, 0, 0, 'BEND, OREGON', 50));
}

function bend(ctx, t, W, H) {
  sunburst(ctx, t, W / 2, 900, W, H, PAL.avocadoL, PAL.paper, 24);
  plane(ctx, rect(0, 1260, W, H - 1260), PAL.avocado, { grain: 0.35 });
  script(ctx, 'Still renting.', W / 2, 250, 130, seg(t, S.bend + 0.05, S.bend + 0.55), { fill: NAVY });
  const k = lerp(0.9, 1, eo(seg(t, S.bend, S.bend + 1.5)));
  at(ctx, W / 2, 1300, k, 0, () => store(ctx, 0, 0, 760, 560, { sign: 'BLOCKBUSTER', lit: true }));
  // a DVD rolls out of the door
  const u = eo(seg(t, 40.95, 41.6)), x = lerp(330, 800, u), y = 1330;
  if (u > 0) { ctx.save(); ctx.translate(x, y - 78); ctx.rotate(u * 5);
    shape(ctx, ellipse(0, 0, 78, 78, 36), { fill: PAL.chrome, line: 5, seed: 1501, grain: 0.3, breaks: 0.08, shade: [{ pts: [[0, 0], [80, -80], [80, 10]], color: PAL.tealL, alpha: 0.7 }] });
    shape(ctx, ellipse(0, 0, 22, 22, 18), { fill: PAL.avocadoL, line: 4, seed: 1502, grain: 0 }); ctx.restore(); }
  at(ctx, 800, 1090, pop(t, 41.2), 0.04, () => card(ctx, 0, 0, 'rent a DVD', 46, { star: RED }));
}

function outro(ctx, t, W, H) {
  sunburst(ctx, t, W / 2, H * 0.55, W, H, RED, PAL.coral);
  plane(ctx, rect(0, H * 0.86, W, H * 0.14), REDD, { grain: 0.35 });
  const u = seg(t, S.outro + 0.1, S.outro + 0.95);
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W * clamp(u * 1.1), 520); ctx.clip();
  text(ctx, 'Careful who', W / 2, 250, { font: OLEO(170), fill: PAL.paper, plate: PAL.ink, align: 'center', seed: 1601 });
  text(ctx, 'you laugh at.', W / 2, 430, { font: OLEO(170), fill: PAL.mustardL, plate: PAL.ink, align: 'center', seed: 1602 });
  ctx.restore();
  [[80, 660, 40], [1000, 620, 34], [90, 1400, 30]].forEach(([x, y, r], i) => sparkle(ctx, x, y, r * (0.7 + 0.3 * Math.sin(on2(t) * 5 + i * 2)), { fill: PAL.white, rot: i }));
}

const SCENES = [[S.intro, intro], [S.dallas, dallas], [S.stores, stores], [S.pitch, pitch], [S.laugh, laugh], [S.no, no], [S.home, home], [S.pivot, pivot], [S.bust, bust], [S.worth, worth], [S.one, one], [S.bend, bend], [S.outro, outro]];
// Colour-block wipes between scenes; the others are cuts on the beat.
const WIPES = [[S.dallas, RED, 'up'], [S.stores, PAL.mustard, 'left'], [S.pitch, PAL.teal, 'up'], [S.laugh, RED, 'right'], [S.home, PAL.paper, 'left'], [S.bust, PAL.ink, 'up'], [S.worth, RED, 'right'], [S.one, PAL.mustard, 'up'], [S.outro, PAL.paper, 'left']];

/** Behind the speaker. */
export function drawBack(ctx, t, W, H) {
  setClock(t);
  let fn = intro; for (const [t0, f] of SCENES) if (t >= t0) fn = f;
  fn(ctx, t, W, H);
}
/** In front of the speaker. */
export function drawFront(ctx, t, W, H) {
  setClock(t);
  if (t < S.dallas) introFront(ctx, t, W, H);
  for (const [t0, color, dir] of WIPES) wipe(ctx, t, t0, W, H, color, dir);
}
