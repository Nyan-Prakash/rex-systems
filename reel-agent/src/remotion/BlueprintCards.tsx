import React from 'react';
import {Video} from '@remotion/media';
import {Easing, Img, interpolate, Sequence, staticFile, useCurrentFrame} from 'remotion';
import {CARD_W, CLIP_LEAD, HEAD, LABEL_GAP, LABEL_H, POSTER_EM, SLAM_H, slamBeats, wrap, type Card} from '../blueprint/plan';
import type {Brand, Opening} from '../types';

/**
 * What is drawn on the sheet in the blueprint style. Two typefaces and one accent: condensed heavy capitals for
 * figures and headlines, a plain bold for everything else, warm white on the blue, and coral for the one thing
 * in each card that matters. Nothing is dressed up as an object: no tape, no stamps, no tilt. The one exception is
 * prints in a pile (the opening that leads with a photo, and a print covered by the next one of its section), which
 * lie a little crooked, as prints thrown down do. The print on top is always square.
 *
 * Every card is given `f`, the frames since the camera settled on it or it was laid on its pile (negative before),
 * and is drawn to the box the plan worked out for it.
 */

export const POSTER = '"Avenir Next Condensed", "Helvetica Neue", Arial, sans-serif';
export const SWISS = '"Helvetica Neue", Helvetica, Arial, sans-serif';
const DEEP = '#0A1B45';
/** How tall a marked line should stand in the frame, in pixels, to be read on a phone. */
const READ_LINE = 62;

const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const out = {...clamp, easing: Easing.out(Easing.cubic)};
const ease = {...clamp, easing: Easing.inOut(Easing.cubic)};

/** Type cuts in a touch large and settles in a few frames: no slide, no bounce. */
export const snap = (f: number, at: number): React.CSSProperties => (f < at ? {opacity: 0} : {opacity: 1, transform: `scale(${interpolate(f, [at, at + 5], [1.09, 1], out)})`});

export const poster = (size: number, color: string): React.CSSProperties => ({fontFamily: POSTER, fontWeight: 900, fontSize: size, lineHeight: 0.92, letterSpacing: '-0.03em', whiteSpace: 'nowrap', color});
const swiss = (size: number, color: string): React.CSSProperties => ({fontFamily: SWISS, fontWeight: 700, fontSize: size, lineHeight: 1.18, letterSpacing: '-0.035em', color});
const small = (color: string): React.CSSProperties => ({fontFamily: SWISS, fontWeight: 700, fontSize: 30, lineHeight: 1.2, letterSpacing: '0.1em', textTransform: 'uppercase', whiteSpace: 'nowrap', color});

/** The small ruled line across the top of a card that says what it is. */
const Label: React.FC<{left: string; right?: string; color: string}> = ({left, right, color}) => (
  <div style={{...small(color), display: 'flex', justifyContent: 'space-between', gap: 30, height: LABEL_H, boxSizing: 'border-box', borderBottom: `3px solid ${color}`, marginBottom: LABEL_GAP, overflow: 'hidden'}}>
    <span style={{overflow: 'hidden', textOverflow: 'ellipsis'}}>{left}</span>
    {right ? <span>{right}</span> : null}
  </div>
);

/** A figure counted up from nothing: "$6B+" at 0.5 reads "$3B+". A year is left alone. */
const countUp = (value: string, p: number) => {
  const m = value.match(/\d[\d,]*(\.\d+)?/);
  if (!m || p >= 1 || /^(1[89]|20)\d\d$/.test(value.trim())) return value;
  const decimals = m[1] ? m[1].length - 1 : 0;
  const n = parseFloat(m[0].replace(/,/g, '')) * p;
  const s = decimals ? n.toFixed(decimals) : String(Math.round(n));
  const shown = m[0].includes(',') ? s.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : s;
  return value.slice(0, m.index) + shown + value.slice(m.index! + m[0].length);
};

/** A number shown to as many places as it was given with, and with its thousands marked. */
const figure = (n: number, ...like: number[]) => {
  const places = Math.max(...like.map((x) => (String(x).split('.')[1] ?? '').length));
  return n.toLocaleString('en-US', {minimumFractionDigits: places, maximumFractionDigits: places});
};

/** Footage in a print's place: a still from it until the camera sets off for it, then the clip itself, silent and repeated. `f` is the frame, counted from the card's line. */
const Clip: React.FC<{still: string; src: string; w: number; h: number; f: number}> = ({still, src, w, h, f}) => {
  const frame = useCurrentFrame();
  const fill: React.CSSProperties = {position: 'absolute', left: 0, top: 0, width: w, height: h, display: 'block'};
  return (
    <>
      <Img src={staticFile(still)} style={{...fill, objectFit: 'cover'}} />
      <Sequence from={Math.round(frame - f) - CLIP_LEAD} layout="none">
        <Video src={staticFile(src)} muted loop objectFit="cover" style={fill} />
      </Sequence>
    </>
  );
};

/** A real page, shown plainly: white, square, under a thin white line, with the words that matter marked in the accent. */
const EvidenceCard: React.FC<{card: Extract<Card, {type: 'evidence'}>; f: number; frames: number; first: boolean; top: number; speaker: boolean; under: number; brand: Brand}> = ({card, f, frames, first, top, speaker, under, brand}) => {
  const {insert, imgH: h} = card;
  const w = CARD_W;
  const tall = w / insert.aspect;
  const marks = insert.marks ?? [];
  // With the speaker in front, only the part of the page above their head can be read.
  const show = speaker ? Math.min(1, Math.max(0.3, (HEAD - (top + LABEL_H + LABEL_GAP)) / h)) : 1;
  // The first card is there from the first frame, so it moves a little later than the others, which move as the camera arrives.
  const t0 = first ? 6 : -10;
  let [z, tx, ty, marksAt] = [1, 0, 0, t0 + 6];
  if (insert.treatment === 'scroll') {
    // A window onto a long page: it opens on the headline, then the page runs up to the passage.
    const to = Math.min(Math.max((insert.scrollTo ?? 1) * tall - h * 0.45 * show, 0), Math.max(0, tall - h));
    const run = Math.min(30, Math.max(14, Math.round(to / 90)));
    const start = t0 + Math.min(22, Math.max(10, Math.round(frames * 0.2)));
    ty = -to * interpolate(f, [start, start + run], [0, 1], ease);
    marksAt = start + run + 2;
  } else if (marks.length) {
    // The page is enlarged inside its frame until the marked words can be read on a phone, no closer than keeps them all in it.
    const [x0, x1] = [Math.min(...marks.map((m) => m[0])), Math.max(...marks.map((m) => m[0] + m[2]))];
    const [y0, y1] = [Math.min(...marks.map((m) => m[1])), Math.max(...marks.map((m) => m[1] + m[3]))];
    const line = (marks.reduce((s, m) => s + m[3], 0) / marks.length) * tall;
    const close = Math.max(1, Math.min(2.4, READ_LINE / line, 0.86 / Math.max(0.01, x1 - x0), (0.84 * show * h) / Math.max(1, (y1 - y0) * tall)));
    z = 1 + (close - 1) * interpolate(f, [t0, t0 + 14], [0, 1], ease);
    // Text starts at the left, so the page moves left only as far as the marked words need.
    tx = Math.min(0, Math.max(w - w * z, w * 0.97 - x1 * w * z));
    // The marked words are brought into the part that shows above the head; their first line is never pushed off the top.
    ty = Math.min(0, Math.max(show < 1 ? 26 - y0 * tall * z : h - tall * z, (show * h) / 2 - ((y0 + y1) / 2) * tall * z));
  }
  const focus = insert.treatment === 'focus' && marks.length ? interpolate(f, [t0 + 22, t0 + 40], [0, 1], ease) : 0;
  const lit = `lit-${insert.src.replace(/\W+/g, '-')}`;
  const bars = insert.treatment === 'redact' && marks.length ? t0 + Math.min(45, Math.max(18, Math.round(frames * 0.3))) : undefined;
  return (
    <>
      {/* Under another print its label gives way to that print's, which is in the same place. */}
      <div style={{opacity: 1 - Math.min(1, under)}}>
        <Label left={insert.credit} right={insert.clip ? 'Footage' : 'Source'} color={brand.text} />
      </div>
      <div style={{position: 'relative', width: w, height: h, overflow: 'hidden', background: insert.dark || insert.clip ? '#111' : '#fff', outline: `3px solid ${brand.text}`, boxShadow: '0 24px 60px rgba(4,12,40,0.5)'}}>
        {insert.clip ? under < 1 ? <Clip still={insert.src} src={insert.clip} w={w} h={h} f={f} /> : <Img src={staticFile(insert.src)} style={{position: 'absolute', left: 0, top: 0, width: w, height: h, objectFit: 'cover'}} /> : null}
        <div style={{position: 'absolute', left: 0, top: 0, width: w, height: tall, transformOrigin: '0 0', transform: `translate(${tx}px, ${ty}px) scale(${z})`, display: insert.clip ? 'none' : undefined}}>
          <Img src={staticFile(insert.src)} style={{width: w, height: tall, display: 'block'}} />
          {focus > 0 ? (
            <svg width={w} height={tall} style={{position: 'absolute', left: 0, top: 0}}>
              <mask id={lit}>
                <rect width={w} height={tall} fill="#fff" />
                {marks.map((m, i) => (
                  <rect key={i} x={m[0] * w - 10} y={m[1] * tall - 8} width={m[2] * w + 20} height={m[3] * tall + 16} fill="#000" />
                ))}
              </mask>
              <rect width={w} height={tall} fill={DEEP} opacity={0.3 * focus} mask={`url(#${lit})`} />
            </svg>
          ) : null}
          {marks.map((m, i) => {
            const drawn = bars == null ? interpolate(f, [marksAt + i * 8, marksAt + 10 + i * 8], [0, 1], out) : 1;
            return <div key={i} style={{position: 'absolute', left: m[0] * w, top: m[1] * tall, width: m[2] * w * drawn, height: m[3] * tall, background: brand.accent, opacity: insert.dark ? 0.55 : 1, mixBlendMode: insert.dark ? 'screen' : 'multiply'}} />;
          })}
          {bars == null
            ? null
            : marks.map((m, i) => {
                // Words that were hidden start under a bar, which is drawn off from the left, so they come out in reading order.
                const off = interpolate(f, [bars + i * 7, bars + 9 + i * 7], [0, 1], ease);
                return <div key={`b${i}`} style={{position: 'absolute', left: m[0] * w - 6, top: m[1] * tall - 4, width: m[2] * w + 12, height: m[3] * tall + 8, background: insert.dark ? brand.text : DEEP, transformOrigin: '100% 50%', transform: `scaleX(${1 - off})`}} />;
              })}
        </div>
      </div>
    </>
  );
};

/** One big number counted up to its total, over a rule and what it is. */
const StatCard: React.FC<{card: Extract<Card, {type: 'stat'}>; f: number; first: boolean; brand: Brand}> = ({card, f, first, brand}) => {
  const t0 = first ? 0 : -6;
  const counted = interpolate(f, [t0, t0 + 22], [0.3, 1], out);
  return (
    <>
      <div style={{...poster(card.size, brand.text), fontVariantNumeric: 'tabular-nums', transformOrigin: '0 60%', ...(first ? {} : snap(f, t0))}}>{countUp(card.value, counted)}</div>
      <div style={{...small(brand.text), marginTop: 20, paddingTop: 16, borderTop: `3px solid ${brand.text}`, opacity: first ? 1 : interpolate(f, [t0 + 4, t0 + 14], [0, 1], clamp)}}>{card.label}</div>
    </>
  );
};

/** Somebody's words, set plainly under who said them. The closing mark is the accent's. */
const QuoteCard: React.FC<{card: Extract<Card, {type: 'quote'}>; f: number; first: boolean; brand: Brand}> = ({card, f, first, brand}) => (
  <>
    <Label left={card.source} color={brand.text} />
    {card.lines.map((l, i) => (
      <div key={i} style={{...swiss(card.size, brand.text), whiteSpace: 'nowrap', opacity: first ? 1 : interpolate(f, [-8 + i * 4, -2 + i * 4], [0, 1], clamp)}}>
        {i === 0 ? <span style={{color: brand.accent}}>{l[0]}</span> : null}
        {i === 0 ? l.slice(1) : i === card.lines.length - 1 ? l.slice(0, -1) : l}
        {i === card.lines.length - 1 ? <span style={{color: brand.accent}}>{l.slice(-1)}</span> : null}
      </div>
    ))}
  </>
);

/** A few words in capitals, a line at a time, the last line in the accent. */
export const HeadlineLines: React.FC<{lines: string[]; size: number; f: number; at: number; step?: number; first?: boolean; brand: Brand}> = ({lines, size, f, at, step = 6, first, brand}) => (
  <>
    {lines.map((l, i) => (
      <div key={i} style={{...poster(size, i === lines.length - 1 && lines.length > 1 ? brand.accent : brand.text), transformOrigin: '0 60%', ...(first ? {} : snap(f, at + i * step))}}>
        {l}
      </div>
    ))}
  </>
);

/** The line drawn through something that turned out wrong, or lost. */
const Strike: React.FC<{p: number; color: string; top?: string}> = ({p, color, top = '46%'}) => <div style={{position: 'absolute', left: '-3%', right: '-3%', top, height: 18, background: color, transformOrigin: '0 50%', transform: `scaleX(${p})`}} />;

/**
 * The animated openings, in this style. Each is the first thing on the sheet, above the speaker's head, and moves
 * on the words of the hook: `hit` is the frame its big moment lands on. Only the openings made of type are drawn
 * here; the ones built from props (a puppet, a case file, a map, a memo) belong to the archive style.
 */
const OpeningCard: React.FC<{opening: Opening; f: number; shrink?: number; fps: number; brand: Brand}> = ({opening: o, f, shrink, fps, brand}) => {
  const hit = Math.max(Math.round((o.hitMs / 1000) * fps), 14);
  const struck = interpolate(f, [hit, hit + 3], [0, 1], clamp);
  const [white, coral] = [brand.text, brand.accent];
  if (o.kind === 'number') {
    // A wall of type: the figure across the whole card and its unit under it, as wide. The card is stamped on by the
    // sheet; here the unit is thrown in from the side after it and the label is drawn out last. On the hit it is
    // struck through. Then, where the story says what became of it, it shrinks to that, true to scale, and leaves
    // the shape of what it was behind.
    const text = (n: number, ...like: number[]) => `${o.prefix}${figure(n, ...like)}${o.suffix}`;
    const widest = text(o.value, o.value);
    const size = Math.round(Math.min(340, CARD_W / (Math.max(widest.length, 2) * POSTER_EM)));
    const unit = o.unit.trim().toUpperCase();
    const unitSize = unit ? Math.round(Math.min(230, CARD_W / (Math.max(unit.length, 3) * POSTER_EM), (612 - LABEL_H - LABEL_GAP - size * 0.92) / 0.92)) : 0;
    const thrown = interpolate(f, [4, 12], [0, 1], {...clamp, easing: Easing.out(Easing.back(1.6))});
    const after = shrink != null ? o.after : undefined;
    const fall = after ? interpolate(f, [shrink!, shrink! + 12], [0, 1], out) : 0;
    const small = after ? 1 - (1 - Math.max(0.3, Math.sqrt(after.value / o.value))) * fall : 1;
    const wide = Math.max(widest.length * size, unit.length * unitSize) * POSTER_EM;
    const verdict = after ? '' : o.stamp.trim().toUpperCase();
    const verdictSize = Math.round(Math.min(unitSize || 200, CARD_W / (Math.max(verdict.length + 1, 3) * POSTER_EM)));
    const dim = 1 - 0.45 * struck * (1 - fall);
    const ink = fall > 0.5 ? coral : white;
    const note = after?.note.trim() ? wrap(after.note.trim().replace(/[.!?]?$/, '.'), Math.max(8, Math.floor((CARD_W - wide * small - 40) / (76 * 0.52)))) : [];
    return (
      <>
        <div style={{clipPath: `inset(0 ${((1 - interpolate(f, [8, 18], [0, 1], out)) * 100).toFixed(1)}% 0 0)`}}>
          <Label left={fall > 0.5 && after?.label ? after.label : o.label} color={white} />
        </div>
        <div style={{position: 'relative', height: Math.round((size + unitSize) * 0.92)}}>
          {fall > 0 ? (
            <div style={{position: 'absolute', left: 0, top: 0, opacity: 0.13}}>
              <div style={poster(size, white)}>{widest}</div>
              {unit ? <div style={poster(unitSize, white)}>{unit}</div> : null}
              <Strike p={1} color={white} top={`${Math.round(size * 0.42)}px`} />
            </div>
          ) : null}
          <div style={{position: 'absolute', left: 0, top: 0, transformOrigin: '0 0', transform: `scale(${small.toFixed(4)})`}}>
            <div style={{...poster(size, ink), fontVariantNumeric: 'tabular-nums', opacity: dim}}>{after ? text(o.value + (after.value - o.value) * fall, o.value, fall >= 1 ? after.value : o.value) : widest}</div>
            {unit ? <div style={{...poster(unitSize, ink), opacity: (f < 4 ? 0 : 1) * (verdict ? 1 - 0.87 * struck : dim), transform: `translateX(${(-1150 * (1 - thrown)).toFixed(1)}px)`}}>{unit}</div> : null}
            <div style={{opacity: 1 - fall}}>
              <Strike p={struck} color={coral} top={`${Math.round(size * 0.42)}px`} />
            </div>
          </div>
          {verdict ? <div style={{position: 'absolute', left: 0, top: Math.round(size * 0.92 + (unitSize - verdictSize) * 0.46), ...poster(verdictSize, coral), transformOrigin: '0 50%', ...snap(f, hit + 5)}}>{verdict}{/[.!?]$/.test(verdict) ? '' : '.'}</div> : null}
          {note.length ? (
            <div style={{position: 'absolute', left: Math.round(wide * small + 36), top: 8, ...swiss(76, white), lineHeight: 1.04, whiteSpace: 'nowrap', transformOrigin: '0 50%', ...snap(f, shrink! + 14)}}>
              {note.map((l, i) => (
                <div key={i}>{l}</div>
              ))}
            </div>
          ) : null}
        </div>
      </>
    );
  }
  if (o.kind === 'slam') {
    // Everything is thrown at the sheet on its own word: it arrives far too big and soft, and is its own size five
    // frames later. First a pile, set across the middle: a photo of the subject, the first figure over it, a line
    // under that, a print of the first evidence. On the turn the pile is whipped off to the side and one word is
    // stamped where it was, over the speaker's head. Then the lead-in lands a word at a time and the figure the line
    // turns on takes the card. Nothing shakes and nothing flashes.
    const b = slamBeats(o, fps);
    const exp = {...clamp, easing: Easing.out(Easing.exp)};
    const slam = (at: number, from: number, rot = 0): React.CSSProperties => {
      if (f < at) return {opacity: 0};
      const p = interpolate(f, [at, at + 5], [0, 1], exp);
      return {opacity: Math.min(1, (f - at + 1) / 2), transform: `scale(${(1 + (from - 1) * 0.55 * (1 - p)).toFixed(4)}) rotate(${(rot + (1 - p) * 3).toFixed(2)}deg)`, filter: p < 1 ? `blur(${(5 * (1 - p)).toFixed(1)}px)` : undefined};
    };
    const fit = (text: string, most: number, room = CARD_W) => Math.round(Math.min(most, room / (Math.max(text.length, 3) * POSTER_EM)));
    const shadow = '0 12px 60px rgba(4,12,40,.85)';
    const row: React.CSSProperties = {position: 'absolute', left: 0, width: CARD_W, textAlign: 'center', transformOrigin: '50% 50%'};
    const print: React.CSSProperties = {position: 'absolute', background: white, padding: 12, boxShadow: '0 30px 70px rgba(4,12,40,.65)', transformOrigin: '50% 50%'};
    const first = o.first.trim().toUpperCase(), line = o.line.trim().toUpperCase(), stamp = o.stamp.trim().toUpperCase(), value = o.value.trim().toUpperCase();
    const firstSize = fit(first, 264);
    const off = interpolate(f, [b.off, b.off + 7], [0, 1], {...clamp, easing: Easing.in(Easing.quad)});
    const pushed = interpolate(f, [b.first, b.first + 5], [0, 1], exp);
    // The photo: a print no wider than half the card, no taller than the room above the figure's foot.
    const pw = o.photo ? Math.round(Math.min(470, 470 * o.photo.aspect)) : 0;
    const ph = o.photo ? Math.round(pw / o.photo.aspect) : 0;
    // The print of the first evidence, thrown over the photo's far corner: footage plays in it if there is any.
    const [ew, eh] = o.print ? [416, Math.round(Math.min(280, Math.max(150, 416 / o.print.aspect)))] : [0, 0];
    const hitP = interpolate(f, [b.hit, b.hit + 5], [0, 1], exp);
    const leadSize = fit(b.words.join(' '), 160, CARD_W - 60);
    const valueSize = fit(value, 560);
    return (
      <div style={{position: 'relative', width: CARD_W, height: SLAM_H}}>
        {off < 1 ? (
          <div style={{position: 'absolute', inset: 0, transform: off > 0 ? `translateX(${(-1500 * off).toFixed(1)}px) skewX(${(14 * off).toFixed(2)}deg)` : undefined, filter: off > 0 ? `blur(${(18 * off).toFixed(1)}px)` : undefined}}>
            {o.photo && b.photo != null ? (
              <div style={{position: 'absolute', left: (CARD_W - pw - 24) / 2, top: 60, transformOrigin: '50% 50%', transform: `translate(${(-150 * pushed).toFixed(1)}px, ${(-70 * pushed).toFixed(1)}px) scale(${(1 - 0.14 * pushed).toFixed(4)})`, filter: pushed > 0 ? `brightness(${(1 - 0.4 * pushed).toFixed(3)})` : undefined}}>
                <div style={{...print, position: 'relative', ...slam(b.photo, 3, -7)}}>
                  <Img src={staticFile(o.photo.src)} style={{width: pw, height: ph, display: 'block', objectFit: 'cover'}} />
                </div>
              </div>
            ) : null}
            <div style={{...row, top: 250, ...slam(b.first, 3.2, -4)}}>
              <div style={{...poster(firstSize, white), display: 'inline-block', fontVariantNumeric: 'tabular-nums', textShadow: shadow}}>{countUp(first, interpolate(f, [b.first, b.first + 9], [0.55, 1], out))}</div>
            </div>
            {line && b.line != null ? (
              <div style={{...row, top: 250 + Math.round(firstSize * 0.92) + 16, ...slam(b.line, 1.8, -4)}}>
                <div style={{...poster(fit(line, 150), coral), display: 'inline-block', textShadow: '0 8px 30px rgba(4,12,40,.8)'}}>{line}</div>
              </div>
            ) : null}
            {o.print && b.print != null ? (
              <div style={{...print, left: CARD_W - ew - 34, top: 0, ...slam(b.print, 2.8, 6)}}>
                <div style={{position: 'relative', width: ew, height: eh, overflow: 'hidden', background: DEEP}}>
                  {o.print.clip ? <Clip still={o.print.src} src={o.print.clip} w={ew} h={eh} f={f - b.print + CLIP_LEAD} /> : <Img src={staticFile(o.print.src)} style={{position: 'absolute', left: 0, top: 0, width: ew, height: eh, objectFit: 'cover', objectPosition: '0 0', display: 'block'}} />}
                </div>
                {o.print.credit ? <div style={{...small(DEEP), fontSize: 18, marginTop: 8, width: ew, overflow: 'hidden', textOverflow: 'ellipsis'}}>{o.print.credit}</div> : null}
              </div>
            ) : null}
          </div>
        ) : null}
        {stamp && b.stamp != null && f >= b.stamp && f < b.hit ? (
          <div style={{...row, top: 96, display: 'flex', justifyContent: 'center', transform: `translateY(${(-1100 * interpolate(f, [(b.lead[0] ?? b.hit) - 2, (b.lead[0] ?? b.hit) + 4], [0, 1], {...clamp, easing: Easing.in(Easing.quad)})).toFixed(1)}px)`}}>
            <div style={{transformOrigin: '50% 50%', ...slam(b.stamp, 3.4, -9)}}>
              <div style={{...poster(fit(stamp, 200, CARD_W - 190), coral), padding: '16px 30px 4px', border: `14px solid ${coral}`, textShadow: '0 10px 40px rgba(4,12,40,.7)'}}>{stamp}</div>
            </div>
          </div>
        ) : null}
        {b.words.length && f >= b.lead[0] ? (
          <div style={{...row, top: 84, display: 'flex', justifyContent: 'center', gap: Math.round(leadSize * 0.2), transformOrigin: '50% 0', transform: `scale(${(1 - 0.3 * hitP).toFixed(4)})`}}>
            {b.words.map((w, i) => (
              <div key={i} style={{transformOrigin: '50% 60%', ...slam(b.lead[i], 2.4, -3)}}>
                <div style={{...poster(leadSize, i === 1 && b.words.length > 2 ? coral : white), textShadow: '0 8px 30px rgba(4,12,40,.8)'}}>{w.toUpperCase()}</div>
              </div>
            ))}
          </div>
        ) : null}
        <div style={{...row, top: 170, transformOrigin: '50% 55%', ...slam(b.hit, 4, -5)}}>
          <div style={{...poster(valueSize, coral), display: 'inline-block', textShadow: '0 16px 70px rgba(4,12,40,.8)'}}>{value}</div>
        </div>
      </div>
    );
  }
  if (o.kind === 'pile') {
    // A pile of what the story rests on: the photo lands as a print, the page that proves the line is thrown down over
    // its corner and marked, and on the hit the figure is stamped over both. Nothing in it is still: the prints turn a
    // little all the while, and the page runs on under its mark.
    const total = Math.max(hit + 20, Math.round((o.endMs / 1000) * fps));
    const t = Math.min(1, Math.max(0, f / total));
    const second = Math.min(hit - 24, Math.max(10, Math.round((o.secondMs / 1000) * fps)));
    const marked = Math.min(hit - 10, second + Math.max(12, Math.round((hit - second) * 0.4)));
    const drop = interpolate(f, [0, 7], [0, 1], {...clamp, easing: Easing.out(Easing.exp)});
    const thrown = interpolate(f, [second, second + 9], [0, 1], {...clamp, easing: Easing.out(Easing.back(1.3))});
    const back = interpolate(f, [hit, hit + 6], [0, 1], out);
    const stamp = interpolate(f, [hit, hit + 6], [2.1, 1], {...clamp, easing: Easing.out(Easing.exp)});
    // The print: as wide as leaves the page room beside it, and no taller than the space above the head.
    const page = o.page;
    const iw = page ? 740 : 880;
    const ih = Math.round(Math.min(iw / o.photo.aspect, page ? 420 : 500));
    // The page shows through a window, enlarged until its marked words can be read, and placed so they sit in the middle of it.
    const [ww, wh] = [760, 290];
    const marks = page?.marks ?? [];
    const lineH = marks.length ? marks.reduce((n, m) => n + m[3], 0) / marks.length : 0;
    const ph = page ? Math.min(Math.max(lineH ? 36 / lineH : 0, ww / page.aspect), 2400 / page.aspect) : 0;
    const pw = page ? ph * page.aspect : 0;
    // Marked words on two lines are rarely both in the window at this size, so the page runs from each to the next as it is marked.
    const each = 14;
    const centre = (m: number[]) => Math.min(0, Math.max(ww - pw, ww / 2 - (m[0] + m[2] / 2) * pw));
    const px = marks.length ? marks.reduce((x, m, i) => (i ? x + (centre(m) - x) * interpolate(f, [marked + i * each - 6, marked + i * each + 5], [0, 1], ease) : centre(m)), 0) - 24 * t : 0;
    const cy = marks.length ? (Math.min(...marks.map((m) => m[1])) + Math.max(...marks.map((m) => m[1] + m[3]))) / 2 : 0;
    const py = Math.min(0, Math.max(wh - 40 - ph, (wh - 40) / 2 - cy * ph));
    const value = o.value.trim().toUpperCase();
    const size = Math.round(Math.min(350, (CARD_W - 40) / (Math.max(value.length, 3) * POSTER_EM)));
    const line = o.line.trim().toUpperCase();
    const lineSize = Math.round(Math.min(110, (CARD_W - 40) / (Math.max(line.length, 6) * POSTER_EM)));
    const shadow = '0 12px 60px rgba(4,12,40,.85)';
    return (
      <div style={{position: 'relative', width: CARD_W, height: 612}}>
        <div style={{position: 'absolute', left: 10, top: -8, padding: 14, paddingBottom: 52, background: white, boxShadow: '0 30px 70px rgba(4,12,40,.6)', transformOrigin: '40% 50%', transform: `rotate(${(-5 + 1.2 * t).toFixed(2)}deg) scale(${((2.2 - 1.2 * drop) * (1 - 0.05 * back)).toFixed(4)})`, filter: back > 0 ? `brightness(${(1 - 0.3 * back).toFixed(3)})` : undefined}}>
          <Img src={staticFile(o.photo.src)} style={{width: iw, height: ih, objectFit: 'cover', display: 'block'}} />
          <div style={{position: 'absolute', left: 18, right: 18, bottom: 12, ...small(DEEP), fontSize: 22, overflow: 'hidden', textOverflow: 'ellipsis'}}>{o.photo.credit}</div>
        </div>
        {page && f >= second ? (
          <div style={{position: 'absolute', left: 196, top: 300, width: ww, height: wh, overflow: 'hidden', background: page.dark ? '#111' : '#fff', outline: `3px solid ${white}`, boxShadow: '0 30px 70px rgba(4,12,40,.6)', transformOrigin: '60% 50%', transform: `translateX(${((1 - thrown) * 900).toFixed(1)}px) rotate(${(4 - 1.5 * thrown - 0.8 * t).toFixed(2)}deg) scale(${(1 - 0.05 * back).toFixed(4)})`, filter: back > 0 ? `brightness(${(1 - 0.3 * back).toFixed(3)})` : undefined}}>
            <div style={{position: 'absolute', left: px, top: py, width: pw, height: ph}}>
              <Img src={staticFile(page.src)} style={{width: pw, height: ph, display: 'block'}} />
              {marks.map((m, i) => (
                <div key={i} style={{position: 'absolute', left: m[0] * pw, top: m[1] * ph, width: m[2] * pw * interpolate(f, [marked + i * each, marked + 9 + i * each], [0, 1], out), height: m[3] * ph, background: coral, opacity: page.dark ? 0.55 : 1, mixBlendMode: page.dark ? 'screen' : 'multiply'}} />
              ))}
            </div>
            <div style={{position: 'absolute', left: 0, right: 0, bottom: 0, height: 40, boxSizing: 'border-box', padding: '7px 14px', background: DEEP, ...small(white), fontSize: 20, overflow: 'hidden', textOverflow: 'ellipsis'}}>{page.credit}</div>
          </div>
        ) : null}
        {f >= hit ? (
          <div style={{position: 'absolute', left: -6, top: 96, transformOrigin: '40% 55%', transform: `scale(${stamp.toFixed(4)}) rotate(-4deg)`}}>
            <div style={{...poster(size, coral), fontVariantNumeric: 'tabular-nums', textShadow: shadow}}>{countUp(value, interpolate(f, [hit, hit + 9], [0.35, 1], out))}</div>
            {line ? <div style={{...poster(lineSize, white), marginTop: -6, textShadow: shadow, transformOrigin: '0 50%', ...snap(f, hit + 8)}}>{line}</div> : null}
          </div>
        ) : null}
      </div>
    );
  }
  if (o.kind === 'countdown') {
    // A counter runs all the way to the hit and stops dead.
    const shown = figure(o.from + (o.to - o.from) * interpolate(f, [0, hit], [0, 1], {...clamp, easing: Easing.in(Easing.quad)}), o.from, o.to);
    const widest = figure(Math.abs(o.from) > Math.abs(o.to) ? o.from : o.to, o.from, o.to);
    const size = Math.round(Math.min(340, CARD_W / (Math.max(widest.length, 2) * POSTER_EM)));
    return (
      <>
        <Label left={o.label} color={white} />
        <div style={{...poster(size, f >= hit ? coral : white), fontVariantNumeric: 'tabular-nums'}}>{shown}</div>
        {o.unit ? <div style={{...swiss(88, white), whiteSpace: 'nowrap'}}>{o.unit}</div> : null}
        {o.after ? <div style={{...swiss(88, coral), whiteSpace: 'nowrap', marginTop: 8, transformOrigin: '0 50%', ...snap(f, hit + 5)}}>{o.after === o.after.toUpperCase() ? o.after[0] + o.after.slice(1).toLowerCase() : o.after[0].toUpperCase() + o.after.slice(1)}{/[.!?]$/.test(o.after) ? '' : '.'}</div> : null}
      </>
    );
  }
  if (o.kind === 'versus') {
    // Two figures, one above the other, each under what it is; on the hit the loser is struck out.
    const second = Math.round((o.secondMs / 1000) * fps);
    const rows = [
      {label: o.leftLabel, value: o.leftValue, lost: o.loser === 'left', at: 0},
      {label: o.rightLabel, value: o.rightValue, lost: o.loser === 'right', at: Math.max(6, Math.min(second, hit - 8))},
    ];
    const size = Math.round(Math.min(190, CARD_W / (Math.max(o.leftValue.length, o.rightValue.length, 3) * POSTER_EM)));
    return (
      <>
        {rows.map((r, i) => (
          <div key={i} style={{marginBottom: i ? 0 : 34, transformOrigin: '0 50%', ...(r.at ? snap(f, r.at) : {})}}>
            <Label left={r.label} color={white} />
            <div style={{position: 'relative', display: 'inline-block', marginTop: -8, ...poster(size, white)}}>
              <span style={{opacity: r.lost ? 1 - 0.5 * struck : 1, color: !r.lost && f >= hit ? coral : white}}>{r.value.toUpperCase()}</span>
              {r.lost ? <Strike p={struck} color={coral} /> : null}
            </div>
          </div>
        ))}
      </>
    );
  }
  if (o.kind === 'stack') {
    // A line climbs while the rise is told, and drops on the hit: what was built, and what was left of it.
    const [w, h] = [CARD_W, 250];
    const up = interpolate(f, [0, Math.max(8, hit - 2)], [0, 1], {...clamp, easing: Easing.inOut(Easing.quad)});
    const down = interpolate(f, [hit, hit + 5], [0, 1], out);
    const steps = 6;
    const climb = Array.from({length: steps}, (_, i) => `H ${Math.round(((i + 1) / steps) * w * 0.7)} V ${Math.round(h - 20 - ((i + 1) / steps) * (h - 40))}`).join(' ');
    return (
      <>
        <Label left={o.label} color={white} />
        <div style={{...poster(Math.round(Math.min(170, CARD_W / (Math.max(o.top.length, 3) * POSTER_EM))), white), opacity: 1 - 0.5 * struck}}>{o.top.toUpperCase()}</div>
        <svg width={w} height={h} style={{display: 'block', overflow: 'visible', marginTop: 6}}>
          <path d={`M 0 ${h - 20} ${climb}`} fill="none" stroke={white} strokeWidth={8} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - up} />
          <path d={`M ${w * 0.7} 20 L ${w * 0.78} ${h - 20} H ${w}`} fill="none" stroke={coral} strokeWidth={8} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - down} opacity={down > 0 ? 1 : 0} />
        </svg>
        <div style={{...swiss(76, coral), whiteSpace: 'nowrap', textAlign: 'right', transformOrigin: '100% 50%', ...snap(f, hit + 5)}}>{o.after}</div>
      </>
    );
  }
  if (o.kind === 'quiz') {
    // A question and three answers; on the hit the two wrong ones are struck out.
    const asked = wrap(o.question, Math.floor(CARD_W / (60 * 0.52))).slice(0, 3);
    const size = Math.round(Math.min(118, CARD_W / ((Math.max(...o.options.map((x) => x.length), 3) + 3) * POSTER_EM)));
    return (
      <>
        {asked.map((l, i) => (
          <div key={i} style={{...swiss(60, white), whiteSpace: 'nowrap'}}>{l}</div>
        ))}
        <div style={{height: 3, background: white, margin: '18px 0 20px'}} />
        {o.options.map((option, i) => {
          const wrong = i !== o.answer;
          return (
            <div key={i} style={{position: 'relative', display: 'table', marginBottom: 6, transformOrigin: '0 50%', ...snap(f, 6 + i * 6)}}>
              <span style={{...poster(size, !wrong && f >= hit ? coral : white), opacity: wrong ? 1 - 0.55 * struck : 1}}>
                {'ABC'[i]}&nbsp;&nbsp;{option.toUpperCase()}
              </span>
              {wrong ? <Strike p={struck} color={coral} top="44%" /> : null}
            </div>
          );
        })}
      </>
    );
  }
  return null;
};

/** One stop's card. `first` says it is what the reel opens on, so it is already there on the first frame. */
export const CardView: React.FC<{card: Card; f: number; frames: number; fps: number; first: boolean; hit?: number; shrink?: number; top: number; speaker: boolean; under?: number; brand: Brand}> = ({card, f, frames, fps, first, shrink, top, speaker, under = 0, brand}) => {
  if (card.type === 'evidence') return <EvidenceCard card={card} f={f} frames={frames} first={first} top={top} speaker={speaker} under={under} brand={brand} />;
  if (card.type === 'stat') return <StatCard card={card} f={f} first={first} brand={brand} />;
  if (card.type === 'quote') return <QuoteCard card={card} f={f} first={first} brand={brand} />;
  if (card.type === 'opening') return <OpeningCard opening={card.opening} f={f} shrink={shrink} fps={fps} brand={brand} />;
  return <HeadlineLines lines={card.lines} size={card.size} f={f} at={-8} first={first} brand={brand} />;
};
