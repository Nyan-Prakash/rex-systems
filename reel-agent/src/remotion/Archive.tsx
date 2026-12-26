import React from 'react';
import {AbsoluteFill, Easing, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import type {Brand, Insert} from '../types';

const SERIF = 'Georgia, "Times New Roman", serif';
const MONO = '"Courier New", Courier, monospace';
const PAPER = '#F4EEE1';
const INK = '#1B1A17';
const RED = '#C8321F';
/** The paper border round a screenshot, so a dark one still reads as a print lying on the desk. */
const EDGE = 16;
/** How tall a highlighted line should stand in the frame, in pixels, to be read on a phone. */
const READ_LINE = 62;
/** The height the credit line takes with its margin. */
const CREDIT = 76;

type Evidence = Extract<Insert, {type: 'evidence'}>;
const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const ease = Easing.inOut(Easing.cubic);

/** The desk the evidence lies on: dark, warm, with a faint ruled grid. */
export const ArchiveBackdrop: React.FC<{brand: Brand}> = ({brand}) => (
  <AbsoluteFill style={{background: `radial-gradient(ellipse at 50% 30%, ${brand.bg2} 0%, ${brand.bg} 75%)`}}>
    <AbsoluteFill
      style={{
        backgroundImage: 'linear-gradient(rgba(244,238,225,0.045) 2px, transparent 2px), linear-gradient(90deg, rgba(244,238,225,0.045) 2px, transparent 2px)',
        backgroundSize: '90px 90px',
      }}
    />
  </AbsoluteFill>
);

/** A strip of tape holding a card down. */
const Tape: React.FC<{left: string; rotate: number}> = ({left, rotate}) => (
  <div style={{position: 'absolute', top: -26, left, width: 170, height: 52, background: 'rgba(232,217,160,0.82)', transform: `rotate(${rotate}deg)`, boxShadow: '0 2px 6px rgba(0,0,0,0.25)'}} />
);

/** A red pushpin through the top of a print. */
const Pin: React.FC = () => (
  <div style={{position: 'absolute', top: -24, left: '50%', marginLeft: -24, width: 48, height: 48, borderRadius: '50%', background: `radial-gradient(circle at 35% 30%, #F0705E 0%, ${RED} 45%, #7E1D10 100%)`, boxShadow: '6px 12px 10px rgba(0,0,0,0.45)'}} />
);

/** A paperclip over the top edge of a print. */
const Clip: React.FC<{right?: boolean}> = ({right}) => (
  <svg width={64} height={150} viewBox="0 0 64 150" style={{position: 'absolute', top: -52, [right ? 'right' : 'left']: 70, transform: `rotate(${right ? 7 : -7}deg)`, filter: 'drop-shadow(2px 4px 3px rgba(0,0,0,0.4))'}}>
    <path d="M46 44 V112 a14 14 0 0 1 -28 0 V30 a22 22 0 0 1 44 0 V118" fill="none" stroke="#B9BEC4" strokeWidth={7} strokeLinecap="round" />
  </svg>
);

const STAMPS = ['EVIDENCE', 'ON RECORD', 'FILED'];
/** A rubber stamp that thumps onto the corner of a print just after it lands. */
const Stamp: React.FC<{text: string; frame: number}> = ({text, frame}) => {
  const p = interpolate(frame, [11, 15], [0, 1], clamp);
  return (
    <div style={{position: 'absolute', right: -6, bottom: -30, padding: '6px 22px 4px', border: `7px solid ${RED}`, borderRadius: 10, color: RED, background: 'rgba(244,238,225,0.9)', fontFamily: MONO, fontWeight: 700, fontSize: 46, letterSpacing: '0.08em', opacity: p * 0.94, transform: `rotate(-9deg) scale(${2.6 - 1.6 * p})`}}>
      {text}
    </div>
  );
};

/** The small typed line under a card that says where it came from. */
const Credit: React.FC<{text: string; width: number; above?: boolean}> = ({text, width, above}) => (
  <div style={{width, marginTop: above ? 0 : 22, marginBottom: above ? 40 : 0, fontFamily: MONO, fontWeight: 700, fontSize: 30, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'rgba(244,238,225,0.78)', textAlign: 'center'}}>
    {text}
  </div>
);

/**
 * The marks on a print's key words, drawn from `start`: a highlighter across each phrase, or a red pen
 * (one phrase is circled, several are underlined). `bars` hides them first under redaction bars that slide off.
 */
const Marks: React.FC<{marks: number[][]; w: number; h: number; frame: number; start: number; pen: boolean; dark?: boolean; accent: string; bars?: number}> = ({marks, w, h, frame, start, pen, dark, accent, bars}) => {
  const step = bars == null ? 9 : 0;
  const drawn = (i: number) => (bars == null ? interpolate(frame, [start + i * step, start + 12 + i * step], [0, 1], clamp) : 1);
  const ink = dark ? '#FF5B45' : RED;
  return (
    <>
      {pen ? (
        <svg width={w} height={h} style={{position: 'absolute', left: 0, top: 0, overflow: 'visible'}}>
          {marks.map((m, i) => {
            const [x, y, mw, mh] = [m[0] * w, m[1] * h, m[2] * w, m[3] * h];
            const cx = x + mw / 2;
            const cy = y + mh / 2;
            const rx = mw / 2 + 20;
            const ry = mh / 2 + 14;
            // A loop that overshoots its own start, as a hand does, or a line with a wobble in it.
            const d =
              marks.length === 1
                ? `M ${cx - rx * 0.92} ${cy + ry * 0.15} C ${cx - rx * 1.05} ${cy - ry * 1.2}, ${cx + rx * 0.2} ${cy - ry * 1.25}, ${cx + rx * 0.85} ${cy - ry * 0.75} C ${cx + rx * 1.2} ${cy - ry * 0.3}, ${cx + rx * 1.1} ${cy + ry * 0.95}, ${cx + rx * 0.2} ${cy + ry * 1.05} C ${cx - rx * 0.6} ${cy + ry * 1.15}, ${cx - rx * 1.15} ${cy + ry * 0.8}, ${cx - rx * 0.98} ${cy - ry * 0.3}`
                : `M ${x - 4} ${y + mh + 7} Q ${x + mw * 0.25} ${y + mh + 14}, ${x + mw * 0.5} ${y + mh + 6} T ${x + mw + 6} ${y + mh + 8}`;
            return <path key={i} d={d} fill="none" stroke={ink} strokeWidth={7} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - drawn(i)} opacity={drawn(i) > 0 ? 0.92 : 0} />;
          })}
        </svg>
      ) : (
        marks.map((m, i) => <div key={i} style={{position: 'absolute', left: m[0] * w, top: m[1] * h, width: m[2] * w * drawn(i), height: m[3] * h, background: dark ? 'rgba(255,225,60,0.5)' : accent, mixBlendMode: dark ? 'screen' : 'multiply', borderRadius: 4}} />)
      )}
      {bars == null
        ? null
        : marks.map((m, i) => {
            // The bar is pulled off from the left, so the words come out in reading order.
            const off = interpolate(frame, [bars + i * 7, bars + 9 + i * 7], [0, 1], {...clamp, easing: ease});
            return <div key={`b${i}`} style={{position: 'absolute', left: m[0] * w - 6, top: m[1] * h - 4, width: m[2] * w + 12, height: m[3] * h + 8, background: dark ? PAPER : '#0C0C0C', transformOrigin: '100% 50%', transform: `scaleX(${1 - off})`}} />;
          })}
    </>
  );
};

/** Evidence shown earlier, left lying on the desk under the new print. */
const PileUnder: React.FC<{under: Evidence[]; maxW: number; maxH: number; over: number; frame: number; leave: number; push: number}> = ({under, maxW, maxH, over, frame, leave, push}) =>
  under.length ? (
    <div style={{position: 'absolute', inset: 0, opacity: interpolate(frame, [0, 4], [0, 1], clamp) * leave, transform: `scale(${push})`}}>
      <Pile under={under} maxW={maxW} maxH={maxH} over={over} />
    </div>
  ) : null;

const Pile: React.FC<{under: Evidence[]; maxW: number; maxH: number; over: number}> = ({under, maxW, maxH, over}) => (
  <>
    {under
      .slice(0, 2)
      .reverse()
      .map((u, i, all) => {
        const top = i === all.length - 1;
        // A tall capture is shown by its head, as it was when it lay there.
        const aspect = Math.max(u.aspect, 1.1);
        const h = Math.min(maxH * 0.8, (maxW * 0.86) / aspect);
        const w = h * aspect;
        // Each lies half out from under the new print, `over` tall: one above it, the one before that below.
        const [dx, r] = top ? [-64, -5] : [76, 4.5];
        const dy = (top ? -1 : 1) * (over / 2 + EDGE - h * 0.05);
        return (
          <div key={i} style={{position: 'absolute', left: '50%', top: '50%', width: w, height: h, marginLeft: -w / 2, marginTop: -h / 2, border: `${EDGE}px solid ${PAPER}`, boxSizing: 'content-box', background: PAPER, overflow: 'hidden', transform: `translate(${dx}px, ${dy}px) rotate(${r}deg)`, filter: `brightness(${top ? 0.58 : 0.42})`, boxShadow: '0 14px 34px rgba(0,0,0,0.5)'}}>
            <Img src={staticFile(u.src)} style={{width: w, display: 'block'}} />
          </div>
        );
      })}
  </>
);

/** A figure counted up from nothing: "$6B+" at 0.5 reads "$3B+". A year is left alone. */
const countUp = (value: string, p: number) => {
  const m = value.match(/\d[\d,]*(\.\d+)?/);
  if (!m || /^(1[89]|20)\d\d$/.test(value.trim())) return value;
  const decimals = m[1] ? m[1].length - 1 : 0;
  const n = parseFloat(m[0].replace(/,/g, '')) * p;
  const s = decimals ? n.toFixed(decimals) : String(Math.round(n));
  const shown = m[0].includes(',') ? s.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : s;
  return value.slice(0, m.index) + shown + value.slice(m.index! + m[0].length);
};

/**
 * One scene's evidence or recreated card, in the archive style. `box` is the area it may use,
 * so the same card works in the top half, behind the speaker, or full frame.
 *
 * `order` counts the cards shown so far. The quiet choices turn on it (how the card arrives, what holds
 * it down, highlighter or pen) so that no two cards running look alike. The loud choice is the
 * insert's own `treatment`, and a card gets one at most.
 */
export const ArchiveInsert: React.FC<{insert: Insert; brand: Brand; box: {top: number; height: number}; index: number; order?: number; under?: Evidence[]; durationInFrames: number; creditAbove?: boolean; landed?: boolean; clearBelow?: number}> = ({insert, brand, box, index, order = index, under = [], durationInFrames, creditAbove, landed, clearBelow}) => {
  const frame = useCurrentFrame();
  const {fps, width} = useVideoConfig();
  if (insert.type === 'none') return null;
  // The print the reel opens on is already lying there: the first frame is the one a viewer judges the reel by.
  const drop = landed ? 1 : spring({frame, fps, config: {damping: 15, stiffness: 150, mass: 0.7}});
  const side = index % 2 ? 1 : -1;
  const tilt = side * 1.4;
  // Every third card is pushed across the desk from the side instead of dropped onto it.
  const slid = order % 3 === 0 ? 0 : order % 3 === 1 ? -1 : 1;
  // A slow push-in for as long as the card is up, so a still image is never still.
  const push = interpolate(frame, [0, Math.max(30, durationInFrames)], [1, 1.055], {extrapolateRight: 'clamp'});
  const leave = interpolate(frame, [durationInFrames - 6, durationInFrames - 1], [1, 0], clamp);
  const maxW = width - 120;
  const maxH = box.height - 60;
  // With the speaker in front, only the part of a print above their head can be read. `clearBelow` is where the head
  // begins, in frame pixels; this is the share of a print `h` tall that shows above it.
  const seen = (h: number) => {
    if (clearBelow == null) return 1;
    const printTop = box.top + (box.height - (h + 2 * EDGE + CREDIT)) / 2 + (creditAbove ? CREDIT : 0) + EDGE;
    return Math.min(1, Math.max(0.3, (clearBelow - printTop) / h));
  };
  const area: React.CSSProperties = {position: 'absolute', left: 0, width, top: box.top, height: box.height};
  const wrap: React.CSSProperties = {
    position: 'absolute',
    inset: 0,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    // The card lifts off just before the next one lands.
    opacity: Math.min(1, drop * (slid ? 4 : 1.6)) * leave,
    transform: `translate(${slid * (1 - drop) * width * 0.9}px, ${(slid ? 0 : (1 - drop) * -60) - (1 - leave) * 50}px) scale(${push})`,
  };
  const card: React.CSSProperties = {position: 'relative', background: PAPER, boxShadow: '0 24px 60px rgba(0,0,0,0.55), 0 2px 0 rgba(0,0,0,0.2)', transform: `rotate(${tilt * (1.6 - 0.6 * drop) + slid * (1 - drop) * 9}deg)`};
  const pileOver = (over: number) => <PileUnder under={under} maxW={maxW} maxH={maxH} over={over} frame={frame} leave={leave} push={push} />;

  if (insert.type === 'evidence') {
    const marks = insert.marks ?? [];
    const loud = insert.treatment;
    const pen = !loud && order % 2 === 1;
    // What holds the print down. A card with a treatment of its own keeps to tape or a pin.
    const fixing = (['tape', 'pin', 'stamp', 'clip'] as const)[order % 4];
    // A stamp sits on the bottom corner, which the speaker would stand in front of.
    const hold = (loud && (fixing === 'stamp' || fixing === 'clip')) || (clearBelow != null && fixing === 'stamp') ? 'tape' : fixing;
    const fix = hold === 'pin' ? <Pin /> : hold === 'clip' ? <Clip right={side > 0} /> : hold === 'stamp' ? <Stamp text={STAMPS[Math.floor(order / 4) % STAMPS.length]} frame={frame} /> : <Tape left="38%" rotate={-3 * side} />;
    const credit = <Credit text={insert.credit} width={maxW} above={creditAbove} />;
    const frameStyle = (w: number, h: number): React.CSSProperties => ({...card, width: w, height: h, border: `${EDGE}px solid ${PAPER}`, boxSizing: 'content-box'});

    if (loud === 'scroll') {
      // A window onto a tall capture: it opens on the headline, then the page runs up to the passage.
      const w = maxW - 2 * EDGE;
      const tall = w / insert.aspect;
      const h = Math.min(maxH - 2 * EDGE, w / 1.15, tall);
      const to = Math.min(Math.max((insert.scrollTo ?? 1) * tall - h * 0.45 * seen(h), 0), tall - h);
      const run = Math.min(30, Math.max(14, Math.round(to / 90)));
      const start = Math.min(22, Math.max(10, Math.round(durationInFrames * 0.2)));
      const y = to * interpolate(frame, [start, start + run], [0, 1], {...clamp, easing: ease});
      return (
        <div style={area}>
          {pileOver(h)}
          <div style={wrap}>
            {creditAbove ? credit : null}
            <div style={frameStyle(w, h)}>
              <div style={{position: 'absolute', inset: 0, overflow: 'hidden'}}>
                <div style={{position: 'absolute', left: 0, top: -y, width: w, height: tall}}>
                  <Img src={staticFile(insert.src)} style={{width: w, height: tall, display: 'block'}} />
                  <Marks marks={marks} w={w} h={tall} frame={frame} start={start + run + 2} pen={false} dark={insert.dark} accent={brand.accent} />
                </div>
              </div>
              {fix}
            </div>
            {creditAbove ? null : credit}
          </div>
        </div>
      );
    }

    const h = Math.min(maxH - 2 * EDGE, (maxW - 2 * EDGE) / insert.aspect);
    const w = h * insert.aspect;
    // Focus: once the words are marked the camera goes in on them and the rest of the page falls into shade.
    const focus = loud === 'focus' && marks.length ? interpolate(frame, [26, 46], [0, 1], {...clamp, easing: ease}) : 0;
    // It goes in on the middle of the marked words and brings them to the middle of the frame, no closer than keeps them all in it.
    const x0 = Math.min(1, ...marks.map((m) => m[0]));
    const x1 = Math.max(0, ...marks.map((m) => m[0] + m[2]));
    const cx = marks.length ? (x0 + x1) / 2 : 0.5;
    const cy = marks.length ? (Math.min(...marks.map((m) => m[1])) + Math.max(...marks.map((m) => m[1] + m[3]))) / 2 : 0.5;
    const y0 = Math.min(1, ...marks.map((m) => m[1]));
    const y1 = Math.max(0, ...marks.map((m) => m[1] + m[3]));
    // Close: the picture is enlarged inside its paper frame until the marked words are large enough to read on a phone,
    // no closer than keeps them all in the frame. Words already that large are left as they are.
    const show = seen(h);
    const line = marks.length ? (marks.reduce((s, m) => s + m[3], 0) / marks.length) * h : READ_LINE;
    const close = marks.length ? Math.max(1, Math.min(2.4, READ_LINE / line, 0.86 / Math.max(0.01, x1 - x0), (0.84 * show) / Math.max(0.01, y1 - y0))) : 1;
    const z = 1 + (close - 1) * interpolate(frame, [5, 19], [0, 1], {...clamp, easing: ease});
    // Text starts at the left, so the picture moves left only as far as the marked words need: lines run off the right, as on a page held close.
    const tx = Math.min(0, Math.max(w - w * z, w * 0.97 - x1 * w * z));
    // Behind the speaker the marked words are brought into the part of the print that shows above the head, even if that
    // leaves bare paper at the foot of the print, which the speaker hides. Their first line is never pushed off the top.
    const ty = show < 1 && marks.length ? Math.min(0, Math.max(26 - y0 * h * z, (show * h) / 2 - cy * h * z)) : Math.min(0, Math.max(h - h * z, h / 2 - cy * h * z));
    // Where the marked words sit in the frame once it has closed in on them.
    const [fx, fy] = [(tx + cx * w * z) / w, (ty + cy * h * z) / h];
    const near = Math.max(1, Math.min(1.26, (width - 90) / Math.max(1, (x1 - x0) * w * close)));
    const bars = loud === 'redact' && marks.length ? Math.min(45, Math.max(18, Math.round(durationInFrames * 0.3))) : undefined;
    return (
      <div style={area}>
        {pileOver(h)}
        <div style={wrap}>
          {creditAbove ? credit : null}
          <div style={{...frameStyle(w, h), transformOrigin: `${EDGE + fx * w}px ${EDGE + fy * h}px`, transform: `translateX(${(0.5 - fx) * w * focus}px) ${card.transform} scale(${1 + (near - 1) * focus})`}}>
            <div style={{position: 'absolute', inset: 0, overflow: 'hidden'}}>
              <div style={{position: 'absolute', left: 0, top: 0, width: w, height: h, transformOrigin: '0 0', transform: `translate(${tx}px, ${ty}px) scale(${z})`}}>
                <Img src={staticFile(insert.src)} style={{width: w, height: h, display: 'block'}} />
                {focus > 0 ? (
                  <svg width={w} height={h} style={{position: 'absolute', left: 0, top: 0}}>
                    <mask id={`lit-${index}`}>
                      <rect width={w} height={h} fill="#fff" />
                      {marks.map((m, i) => (
                        <rect key={i} x={m[0] * w - 10} y={m[1] * h - 8} width={m[2] * w + 20} height={m[3] * h + 16} rx={6} fill="#000" />
                      ))}
                    </mask>
                    <rect width={w} height={h} fill="#0E0D0B" opacity={0.6 * focus} mask={`url(#lit-${index})`} />
                  </svg>
                ) : null}
                <Marks marks={marks} w={w} h={h} frame={frame} start={14} pen={pen} dark={insert.dark} accent={brand.accent} bars={bars} />
              </div>
            </div>
            {fix}
          </div>
          {creditAbove ? null : credit}
        </div>
      </div>
    );
  }

  if (insert.type === 'stat') {
    // A page from the books: ruled lines, a red margin, and the figure counted up to its total.
    const size = Math.min(330, Math.floor((maxW - 120) / (Math.max(insert.value.length, 2) * 0.8)), maxH * 0.5);
    const counted = interpolate(frame, [4, 28], [0, 1], {...clamp, easing: Easing.out(Easing.cubic)});
    return (
      <div style={area}>
        {pileOver(maxH * 0.5)}
        <div style={wrap}>
          <div style={{...card, width: maxW - 80, padding: '50px 40px 46px', textAlign: 'center', backgroundImage: 'repeating-linear-gradient(to bottom, transparent 0 62px, rgba(27,26,23,0.11) 62px 64px)'}}>
            <div style={{position: 'absolute', left: 64, top: 0, bottom: 0, width: 3, background: 'rgba(200,50,31,0.4)'}} />
            <div style={{position: 'absolute', left: 74, top: 0, bottom: 0, width: 3, background: 'rgba(200,50,31,0.4)'}} />
            <div style={{fontFamily: SERIF, fontWeight: 700, fontSize: size, lineHeight: 1, color: RED, letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums'}}>{countUp(insert.value, counted)}</div>
            <div style={{height: 4, background: INK, margin: '30px auto 24px', width: interpolate(frame, [6, 22], [0, maxW * 0.6], clamp)}} />
            <div style={{fontFamily: MONO, fontWeight: 700, fontSize: 44, letterSpacing: '0.05em', textTransform: 'uppercase', color: INK}}>{insert.label}</div>
            <Tape left="40%" rotate={2} />
          </div>
        </div>
      </div>
    );
  }

  if (insert.type === 'quote') {
    // A typed memo: who said it across the top, then the words struck one key at a time.
    const text = `\u201C${insert.text}\u201D`;
    const size = Math.min(70, Math.floor(Math.sqrt(((maxW - 180) * (maxH - 240)) / (text.length * 0.85))));
    const keys = Math.min(Math.max(18, text.length * 0.9), Math.max(18, durationInFrames * 0.5), 55);
    const typed = Math.floor(interpolate(frame, [8, 8 + keys], [0, text.length], clamp));
    const caret = typed < text.length || Math.floor(frame / 8) % 2 === 0;
    return (
      <div style={area}>
        {pileOver(maxH * 0.5)}
        <div style={wrap}>
          <div style={{...card, width: maxW - 60, padding: '44px 56px 50px'}}>
            <div style={{borderBottom: `3px solid ${INK}`, marginBottom: 32, paddingBottom: 16, fontFamily: MONO, fontWeight: 700, fontSize: 30, letterSpacing: '0.05em', textTransform: 'uppercase', color: INK}}>{insert.source}</div>
            <div style={{fontFamily: MONO, fontWeight: 700, fontSize: size, lineHeight: 1.28, color: INK}}>
              {text.slice(0, typed)}
              <span style={{position: 'relative'}}>
                <span style={{position: 'absolute', left: 2, bottom: '0.1em', width: '0.5em', height: '0.95em', background: RED, opacity: caret ? 1 : 0}} />
              </span>
              <span style={{color: 'transparent'}}>{text.slice(typed)}</span>
            </div>
            {order % 2 ? <Pin /> : <Tape left="36%" rotate={-2} />}
          </div>
        </div>
      </div>
    );
  }

  // Headline, bullets and keywords: plain type on the desk.
  const lines = insert.type === 'headline' ? [insert.title] : insert.items;
  const longest = Math.max(...lines.map((l) => l.length), 4);
  const size = Math.min(170, Math.floor(maxW / (longest * 0.56)), Math.floor(maxH / (lines.length * 1.25)));
  return (
    <div style={area}>
      {pileOver(maxH * 0.5)}
      <div style={{...wrap, gap: size * 0.18}}>
        {lines.map((l, i) => (
          <div key={i} style={{fontFamily: SERIF, fontWeight: 700, fontSize: size, lineHeight: 1.05, color: i === lines.length - 1 ? brand.accent : PAPER, textAlign: 'center', opacity: interpolate(frame, [i * 5, i * 5 + 6], [0, 1], clamp)}}>
            {l}
          </div>
        ))}
      </div>
    </div>
  );
};

/** Where the opening's title sits, as shares of frame height: under the app's own header, above the evidence. */
export const HOOK_BAND = {top: 0.078, height: 0.135};

/** The title's lines: its sentences if it has two or three, or two lines of about the same length. */
const titleLines = (text: string) => {
  const sentences = text.match(/[^.!?]+[.!?]*/g)?.map((s) => s.trim()).filter(Boolean) ?? [text];
  if (sentences.length > 1 && sentences.length <= 3) return sentences;
  const words = text.split(/\s+/);
  if (text.length <= 16 || words.length < 2) return [text];
  let cut = 1;
  for (let i = 1; i < words.length; i++) if (Math.abs(words.slice(0, i).join(' ').length - text.length / 2) < Math.abs(words.slice(0, cut).join(' ').length - text.length / 2)) cut = i;
  return [words.slice(0, cut).join(' '), words.slice(cut).join(' ')];
};

/**
 * The opening's title: the few words the script wrote for the screen, set large across the top from the
 * first frame, so the reel says what it is about before a word is heard. It is there at frame 0 and lifts away at `endFrame`.
 */
export const HookTitle: React.FC<{text: string; brand: Brand; endFrame: number}> = ({text, brand, endFrame}) => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();
  if (frame >= endFrame) return null;
  const lines = titleLines(text);
  const longest = Math.max(...lines.map((l) => l.length), 4);
  const size = Math.min(150, Math.floor((width - 110) / (longest * 0.55)), Math.floor((height * HOOK_BAND.height) / (lines.length * 1.08)));
  const settle = interpolate(frame, [0, 9], [1.07, 1], {...clamp, easing: Easing.out(Easing.cubic)});
  const leave = interpolate(frame, [endFrame - 7, endFrame - 1], [1, 0], clamp);
  return (
    <div style={{position: 'absolute', left: 0, width, top: height * HOOK_BAND.top, height: height * HOOK_BAND.height, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', opacity: leave, transform: `translateY(${(1 - leave) * -40}px) scale(${settle})`}}>
      {lines.map((l, i) => (
        <div key={i} style={{fontFamily: SERIF, fontWeight: 700, fontSize: size, lineHeight: 1.08, letterSpacing: '-0.01em', whiteSpace: 'nowrap', color: i === lines.length - 1 ? brand.accent : PAPER, textShadow: '0 4px 0 rgba(0,0,0,0.55), 0 10px 34px rgba(0,0,0,0.75)'}}>
          {l}
        </div>
      ))}
    </div>
  );
};
