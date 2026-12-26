// @ts-nocheck
// The cartoon style for any take: the Mid-century Cartoon look from Lemo-Opuscar, drawn from
// the timeline the Direct step writes. A hand-timed film (take1.ts) knows what its take is about;
// this one only knows each scene's layout, insert and spoken line, so it letters the insert,
// picks a prop from the words in the line, and puts the speaker in a round badge.
import { setClock } from '../toon/toon.js';
import {
  PAL, RED, REDD, NAVY, SLAB, JOST, OLEO, pop, on2, at, title, script, card, stamp, envelope, coin, bill, store, airplane, screen, person, wipe,
  shape, plane, text, rect, starPts, sparkle, rays, seg, lerp, eo, hash, dashed, pointAt, measure,
} from '../toon/kit';

/** Colour schemes, one per scene in turn: ground, rays, band under the captions, lettering, its plate, an accent. */
const SCHEMES = [
  { a: PAL.teal, b: PAL.tealL, band: PAL.tealD, ink: PAL.paper, plate: PAL.ink, accent: PAL.mustard, badge: PAL.mustard },
  { a: PAL.mustardL, b: PAL.mustard, band: PAL.mustardD, ink: PAL.ink, plate: PAL.white, accent: RED, badge: PAL.teal },
  { a: PAL.blueL, b: PAL.paper, band: PAL.blueD, ink: NAVY, plate: PAL.mustard, accent: RED, badge: PAL.paper },
  { a: RED, b: PAL.coral, band: REDD, ink: PAL.paper, plate: PAL.ink, accent: PAL.mustard, badge: PAL.mustardL },
  { a: PAL.paper, b: PAL.paperD, band: PAL.kraft, ink: PAL.ink, plate: PAL.mustard, accent: PAL.teal, badge: PAL.coral },
  { a: PAL.avocadoL, b: PAL.avocado, band: PAL.avocadoD, ink: PAL.ink, plate: PAL.white, accent: RED, badge: PAL.paper },
];
const WIPE_DIRS = ['up', 'left', 'right'];

/** Where the speaker's badge sits for each layout (shares of the frame), or null when the animation has the frame. */
const BADGE = {
  full: { mode: 'circle', cx: 0.5, cy: 0.47, r: 0.4 },
  cutout_over: { mode: 'cutout', cx: 0.5, cy: 0.585, r: 0.36 },
  split: { mode: 'circle', cx: 0.5, cy: 0.59, r: 0.26 },
  corner: { mode: 'cutout', cx: 0.76, cy: 0.61, r: 0.2 },
  full_animation: null,
};
/** The part of the frame the insert may use for each layout: top and height, as shares of the frame height. */
const BOX = {
  full: { top: 0.05, h: 0.17 },
  cutout_over: { top: 0.06, h: 0.29 },
  split: { top: 0.07, h: 0.35 },
  corner: { top: 0.08, h: 0.38 },
  full_animation: { top: 0.1, h: 0.36 },
};

/** Props the kit can draw, and the words in a spoken line that call for them. First match wins. */
const PROPS = [
  ['money', /\b(money|gold|cash|dollars?|bucks?|billions?|millions?|thousands?|price|prices|paid|pay|profit|revenue|rich|wealth|worth|stock|stocks|shares?|invest\w*|fortune|\$\d)/i],
  ['store', /\b(company|companies|business|store|shop|bank|firm|startup|brand|factory|mine|office|market)\b/i],
  ['plane', /\b(fly|flew|flight|travel\w*|trip|abroad|overseas|country|countries|world|jungle|island|airport)\b/i],
  ['screen', /\b(video|videos|watch\w*|screen|tv|online|internet|website|app|apps|phone|computer|news|media|stream\w*)\b/i],
  ['mail', /\b(mail|email|letter|message|report|reports|document|documents|sent|send)\b/i],
  ['person', /\b(people|person|everyone|everybody|nobody|investors?|founder|ceo|boss|man|woman|guy|geologist|expert|customers?|team|he|she|they)\b/i],
];
const BAD = /\b(lost|lose|losing|fraud|fake|scam|lie|lied|crash\w*|collapse\w*|zero|nothing|worthless|died|dead|fail\w*|bankrupt\w*|broke|never|wrong|worst)\b/i;
const GOOD = /\b(won|win|winning|huge|biggest|best|boom\w*|rich|success\w*|grew|soar\w*|record|genius|love|amazing)\b/i;

const propFor = (line) => (PROPS.find(([, re]) => re.test(line)) || ['spark'])[0];
const moodFor = (line) => (BAD.test(line) ? 'sad' : GOOD.test(line) ? 'happy' : 'neutral');

/** The largest size, up to px, at which a card with this text is no wider than maxW. */
function cardPx(ctx, str, px, maxW) {
  const w = measure(ctx, str, JOST(px, 600)) + px * 2.6;
  return w > maxW ? Math.max(26, Math.floor((px * maxW) / w)) : px;
}

/** Slab lettering that pops in, centred in a band of the frame. Returns the y just under it. */
function headline(ctx, str, lt, W, top, h, sch, t0 = 0.12) {
  const px0 = Math.min(150, h * 0.36), maxW = W * 0.86;
  ctx.save(); ctx.font = SLAB(px0);
  const lines = Math.max(1, Math.min(3, Math.ceil(ctx.measureText(str).width / maxW)));
  ctx.restore();
  const px = Math.min(px0, (h / (lines + 0.2)) / 1.08);
  const y = top + (h - lines * px * 1.08) / 2 + px * 0.86;
  let used = px;
  at(ctx, W / 2, y, pop(lt, t0), -0.015, () => { used = title(ctx, str.toUpperCase(), 0, 0, px, maxW, { fill: sch.ink, plate: sch.plate, lines: 3 }).px; });
  return top + h;
}

/** A number on a starburst, with what it counts on a card underneath. */
function stat(ctx, ins, lt, t, W, top, h, sch) {
  const R = Math.min(h * 0.4, W * 0.3), cy = top + R * 1.1;
  at(ctx, W / 2, cy, pop(lt, 0.12, 0.34), -0.04, () => {
    shape(ctx, starPts(0, 0, R, 16, 0.8, on2(t) * 0.3), { fill: sch.accent, line: 5.5, seed: 704, grain: 0.3, breaks: 0.08 });
    const px = R * 0.62;
    text(ctx, ins.value, 0, px * 0.36, { font: SLAB(px), fill: PAL.paper, plate: PAL.ink, align: 'center', maxW: R * 1.5, seed: 705 });
  });
  const px = cardPx(ctx, ins.label, 52, W * 0.84);
  at(ctx, W / 2, Math.min(top + h - px, cy + R + px * 1.5), pop(lt, 0.6), 0.02, () => card(ctx, 0, 0, ins.label, px, { star: sch.accent === RED ? PAL.mustardD : RED }));
}

/** A script kicker, then one paper card per point, each popping in after the last. */
function bullets(ctx, ins, lt, W, top, h, sch) {
  let y = top;
  if (ins.title) {
    const px = Math.min(110, h * 0.2);
    script(ctx, ins.title, W / 2, top + px, Math.min(px, (px * W * 0.84) / Math.max(1, measure(ctx, ins.title, OLEO(px)))), seg(lt, 0.08, 0.55), { fill: sch.ink === PAL.paper ? PAL.white : RED });
    y = top + px * 1.5;
  }
  const n = ins.items.length, gap = Math.min(150, (top + h - y) / n);
  ins.items.forEach((item, i) => {
    const px = cardPx(ctx, item, Math.min(54, gap * 0.42), W * 0.86);
    at(ctx, W / 2, y + gap * (i + 0.5), pop(lt, 0.45 + i * 0.42), (i % 2 ? 0.02 : -0.02), () => card(ctx, 0, 0, item, px, { star: i % 2 ? PAL.mustardD : RED, seed: 41 + i * 5 }));
  });
}

/** Key words as rubber stamps and cards, scattered down the band. */
function keywords(ctx, ins, lt, W, top, h, sch) {
  const n = ins.items.length, gap = Math.min(190, h / n);
  const y0 = top + (h - gap * n) / 2;
  ins.items.forEach((item, i) => {
    const cx = W / 2 + (n > 1 ? (i % 2 ? 1 : -1) * W * 0.07 : 0), cy = y0 + gap * (i + 0.5), t0 = 0.15 + i * 0.38;
    if (i % 2 === 0) {
      const word = item.toUpperCase();
      const px = Math.min(gap * 0.5, 104, (104 * W * 0.8) / (measure(ctx, word, SLAB(104)) + 94));
      // A stamp lands: big, then down to size.
      at(ctx, cx, cy, lt < t0 ? 0 : lerp(2.2, 1, eo(seg(lt, t0, t0 + 0.18))), 0, () => stamp(ctx, 0, 0, word, px, { fill: PAL.paper, rot: -0.07, color: sch.accent === PAL.mustard ? RED : sch.accent }));
    } else {
      const px = cardPx(ctx, item, Math.min(56, gap * 0.36), W * 0.8);
      at(ctx, cx, cy, pop(lt, t0), 0.03, () => card(ctx, 0, 0, item, px, { star: RED, seed: 41 + i * 5 }));
    }
  });
}

function insert(ctx, ins, lt, t, W, top, h, sch) {
  if (ins.type === 'headline') headline(ctx, ins.title, lt, W, top, h, sch);
  else if (ins.type === 'stat') stat(ctx, ins, lt, t, W, top, h, sch);
  else if (ins.type === 'bullets') bullets(ctx, ins, lt, W, top, h, sch);
  else if (ins.type === 'keywords') keywords(ctx, ins, lt, W, top, h, sch);
}

/** The drawing under the insert when the animation has the whole frame. Centred on (cx, cy), about `s` tall. */
function prop(ctx, kind, mood, lt, t, cx, cy, s, sch) {
  const k = s / 460;
  at(ctx, cx, cy, pop(lt, 0.3, 0.34), 0, () => shape(ctx, starPts(0, 0, s * 0.62, 18, 0.8, t * 0.1), { fill: sch.b, line: 0, grain: 0.2, seed: 402 }));
  if (kind === 'money') {
    at(ctx, cx - 150 * k, cy - 30 * k, pop(lt, 0.4), 0, () => bill(ctx, 0, 0, 1.9 * k, -0.22, 91));
    at(ctx, cx + 150 * k, cy - 10 * k, pop(lt, 0.52), 0, () => bill(ctx, 0, 0, 1.9 * k, 0.16, 95));
    [[-120, 120, 78], [0, 90, 104], [130, 130, 70]].forEach(([dx, dy, r], i) => at(ctx, cx + dx * k, cy + dy * k, pop(lt, 0.62 + i * 0.1), 0, () => coin(ctx, 0, 0, r * k, { seed: 81 + i * 3 })));
  } else if (kind === 'store') {
    at(ctx, cx, cy + s * 0.4, pop(lt, 0.4, 0.35), 0, () => store(ctx, 0, 0, 520 * k, 360 * k, {}));
  } else if (kind === 'plane') {
    const route = []; for (let i = 0; i <= 40; i++) { const u = i / 40; route.push([lerp(cx - s * 0.85, cx + s * 0.85, u), cy + s * 0.2 - Math.sin(u * Math.PI) * s * 0.5]); }
    const u = eo(seg(lt, 0.4, 1.9));
    dashed(ctx, route, 8, 24, 18, 0, PAL.ink, u);
    const pt = pointAt(route, Math.max(0.03, u));
    airplane(ctx, pt.x, pt.y - 10, 1.5 * k, pt.a);
  } else if (kind === 'screen') {
    at(ctx, cx, cy, pop(lt, 0.4, 0.35), 0, () => screen(ctx, 0, 0, 600 * k, 370 * k, { play: pop(lt, 0.8) }));
  } else if (kind === 'mail') {
    [[-170, 30, -0.2], [0, -30, 0.06], [170, 40, 0.22]].forEach(([dx, dy, rot], i) => at(ctx, cx + dx * k, cy + dy * k, pop(lt, 0.4 + i * 0.14), 0, () => envelope(ctx, 0, 0, 1.5 * k, rot + Math.sin(on2(t) * 9 + i) * 0.03)));
  } else if (kind === 'person') {
    const face = mood === 'sad' ? 'sad' : mood === 'happy' ? 'happy' : 'neutral';
    at(ctx, cx, cy + s * 0.48, pop(lt, 0.4, 0.35), 0, () => {
      person(ctx, -170 * k, 0, 0.74 * k, { top: PAL.teal, face, hairStyle: 'side', blink: hash(Math.floor(t * 3), 5) > 0.85 ? 1 : 0 }, t);
      person(ctx, 170 * k, 0, 0.78 * k, { top: RED, pants: PAL.inkSoft, tie: PAL.mustard, glasses: true, face: mood === 'sad' ? 'wow' : face, armR: mood === 'happy' ? { a1: -0.9, a2: -1.3 } : undefined }, t);
    });
  } else {
    [[0, 0, 150], [-200, -90, 70], [210, -60, 86], [-150, 130, 54], [170, 140, 60]].forEach(([dx, dy, r], i) =>
      sparkle(ctx, cx + dx * k, cy + dy * k, r * k * pop(lt, 0.35 + i * 0.08) * (0.8 + 0.2 * Math.sin(on2(t) * 5 + i * 2)), { fill: i ? PAL.white : sch.accent, rot: i * 0.4 }));
  }
}

/**
 * A film for a timeline: what to draw behind and in front of the speaker, and when the speaker shows.
 * scenes: [{startMs, endMs, layout, insert, line}]
 */
export function autoFilm(scenes) {
  const S = scenes.map((s, i) => ({ ...s, from: s.startMs / 1000, to: s.endMs / 1000, sch: SCHEMES[i % SCHEMES.length], prop: propFor(s.line || ''), mood: moodFor(s.line || '') }));
  const sceneAt = (t) => { let cur = S[0]; for (const s of S) if (t >= s.from) cur = s; return cur; };

  const face = S.filter((s) => BADGE[s.layout]).map((s) => ({ from: s.from, to: s.to, ...BADGE[s.layout], fill: s.sch.badge }));

  /** Money in the line: coins fall through the frame as the scene opens. */
  function coins(ctx, s, lt, t, W, H) {
    if (s.prop !== 'money') return;
    for (let i = 0; i < 9; i++) {
      const t0 = 0.1 + i * 0.09, u = seg(lt, t0, t0 + 0.95);
      if (u <= 0 || u >= 1) continue;
      coin(ctx, W * (0.08 + 0.84 * hash(i, S.indexOf(s) + 9)), lerp(H * 0.25, H * 1.02, u * u), 50, { squash: 0.35 + 0.65 * Math.abs(Math.cos(on2(t) * 9 + i)), seed: 300 + i });
    }
  }

  function drawBack(ctx, t, W, H) {
    setClock(t);
    const s = sceneAt(t);
    if (!s) return;
    const lt = t - s.from, sch = s.sch, b = BADGE[s.layout], box = BOX[s.layout];
    // Ground: a slow sunburst behind the speaker, or behind the middle of the frame.
    plane(ctx, rect(0, 0, W, H), sch.a, { grain: 0.3 });
    rays(ctx, W * (b ? b.cx : 0.5), H * (b ? b.cy : 0.42), 28, H * 1.3, sch.b, { rot: t * 0.12, alpha: 0.9 });
    plane(ctx, rect(0, H * 0.86, W, H * 0.14), sch.band, { grain: 0.35 });
    insert(ctx, s.insert, lt, t, W, H * box.top, H * box.h, sch);
    // Behind the badge, so a coin never crosses the speaker's face.
    if (b && s.layout !== 'full' && s !== S[0]) coins(ctx, s, lt, t, W, H);
    if (s.layout === 'full_animation') prop(ctx, s.prop, s.mood, lt, t, W / 2, H * 0.62, H * 0.24, sch);
    // Sparkles in the corners the layout leaves empty.
    const spots = s.layout === 'corner' ? [[0.1, 0.66, 44], [0.3, 0.74, 30], [0.12, 0.8, 34]] : [[0.08, 0.34, 44], [0.92, 0.32, 34], [0.09, 0.73, 30], [0.91, 0.71, 46]];
    spots.forEach(([x, y, r], i) => sparkle(ctx, W * x, H * y, r * (0.7 + 0.3 * Math.sin(on2(t) * 5 + i * 2)), { fill: sch.a === PAL.paper ? sch.accent : PAL.white, rot: i }));
  }

  function drawFront(ctx, t, W, H) {
    setClock(t);
    const s = sceneAt(t);
    if (s && s !== S[0] && s.layout !== 'full') {
      const lt = t - s.from;
      // With no badge in the way, the coins fall in front of everything.
      if (!BADGE[s.layout]) coins(ctx, s, lt, t, W, H);
      // A line that turns sour gets stamped.
      if (s.mood === 'sad' && s.layout === 'full_animation' && s.insert.type !== 'keywords')
        at(ctx, W * 0.7, H * 0.52, lt < 1.3 ? 0 : lerp(2.4, 1, eo(seg(lt, 1.3, 1.48))), 0, () => stamp(ctx, 0, 0, 'GONE', 96, { fill: PAL.paper, rot: -0.1 }));
    }
    // A colour-block wipe into every scene but the first.
    S.forEach((sc, i) => { if (i > 0) wipe(ctx, t, sc.from, W, H, sc.sch.band, WIPE_DIRS[i % WIPE_DIRS.length]); });
  }

  return { drawBack, drawFront, face };
}
