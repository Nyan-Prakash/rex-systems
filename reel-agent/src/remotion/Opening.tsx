import React from 'react';
import {AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import type {Opening} from '../types';
import {cardTransform, STEP_DROP, stepThrough, useCam} from './Camera';

/**
 * The animated openings of the archive style: something moving above the speaker's head while the hook
 * is said, timed to its words. Everything keeps above CLEAR, so none of it is hidden behind the speaker.
 */

const SERIF = 'Georgia, "Times New Roman", serif';
const MONO = '"Courier New", Courier, monospace';
const PAPER = '#F4EEE1';
const INK = '#1B1A17';
const RED = '#C8321F';
const YELLOW = '#F6DC3B';
const W = 1080;
/** The speaker's hair starts just under this line in the cutout layout. */
const CLEAR = 750;
const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const rnd = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
/** The size at which `text` fits `width`, for a face whose letters are about `ratio` of their size wide. */
const fit = (text: string, width: number, max: number, ratio = 0.56) => Math.min(max, width / Math.max(1, text.length * ratio));

const useAt = (at: number, config = {damping: 11, stiffness: 170, mass: 0.6}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  return spring({frame: frame - at, fps, config});
};

/** How far everything jolts for a few frames after a hit. */
export const openingShake = (frame: number, hit: number, size = 26) => (frame >= hit && frame < hit + 12 ? (rnd(frame) - 0.5) * size * (1 - (frame - hit) / 12) : 0);


/** Paper grain, as a picture laid over a flat colour. */
const GRAIN = `url("data:image/svg+xml;utf8,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='320' height='320'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.2 0 0 0 0 0.15 0 0 0 0 0.08 0 0 0 0.9 -0.3'/></filter><rect width='320' height='320' filter='url(#n)'/></svg>")}")`;
/** A sheet of paper: grain, light falling from the top left, and a shadow under it. */
const sheet = (color: string = PAPER): React.CSSProperties => ({backgroundColor: color, backgroundImage: `${GRAIN}, linear-gradient(155deg, rgba(255,255,255,0.4), rgba(255,255,255,0) 45%, rgba(60,40,10,0.16))`, boxShadow: '0 26px 60px rgba(0,0,0,0.65), 0 3px 0 rgba(255,255,255,0.35) inset', boxSizing: 'border-box'});
/** How a card arrives: dropped from above, a little crooked, and settling. */
const dropIn = (land: number, tilt: number) => `translateY(${(1 - land) * -170}px) rotate(${tilt + (1 - land) * -5}deg)`;

/** The filters the openings share: ink that has not taken evenly, for anything stamped. */
const Defs: React.FC = () => (
  <svg width={0} height={0} style={{position: 'absolute'}}>
    <filter id="op-ink" x="-10%" y="-20%" width="120%" height="140%">
      <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves={2} seed={4} result="warp" />
      <feDisplacementMap in="SourceGraphic" in2="warp" scale={7} result="bent" />
      <feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves={2} seed={9} result="speck" />
      <feColorMatrix in="speck" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -4.4 3.3" result="holes" />
      <feComposite in="bent" in2="holes" operator="in" />
    </filter>
  </svg>
);

/** What flies off a hit: streaks outwards and scraps that tumble away. Gone within a second. */
const Burst: React.FC<{at: number; x: number; y: number; colors?: string[]; power?: number; scraps?: number}> = ({at, x, y, colors = [PAPER, RED, YELLOW], power = 380, scraps = 16}) => {
  const t = useCurrentFrame() - at;
  if (t < 0 || t > 24) return null;
  const k = t / 24;
  const out = 1 - (1 - k) ** 3;
  return (
    <svg width={W} height={CLEAR + 200} style={{position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none'}}>
      {Array.from({length: 11}, (_, i) => {
        const a = (i / 11) * Math.PI * 2 + rnd(i + 3) * 0.4;
        const r0 = 70 + out * power * 0.9, r1 = r0 + 90 * (1 - k) * (0.6 + rnd(i));
        return <line key={`r${i}`} x1={x + Math.cos(a) * r0} y1={y + Math.sin(a) * r0 * 0.7} x2={x + Math.cos(a) * r1} y2={y + Math.sin(a) * r1 * 0.7} stroke={PAPER} strokeWidth={7} strokeLinecap="round" opacity={(1 - k) * 0.85} />;
      })}
      {Array.from({length: scraps}, (_, i) => {
        const a = rnd(i + 20) * Math.PI * 2;
        const d = power * (0.35 + rnd(i + 31)) * out;
        const size = 10 + rnd(i + 47) * 20;
        return <rect key={i} x={-size / 2} y={-size / 3} width={size} height={size * 0.66} fill={colors[i % colors.length]} opacity={1 - k * k} transform={`translate(${x + Math.cos(a) * d} ${y + Math.sin(a) * d * 0.75 - 60 * out + 150 * k * k}) rotate(${(rnd(i + 60) - 0.5) * 900 * k})`} />;
      })}
    </svg>
  );
};

/** A rubber stamp, slammed on at `at`: it comes down big, and the ink is patchy. Place it with `style`. */
const Stamp: React.FC<{text: string; at: number; width: number; max: number; rotate: number; style: React.CSSProperties}> = ({text, at, width, max, rotate, style}) => {
  const p = interpolate(useCurrentFrame(), [at, at + 5], [0, 1], clamp);
  return (
    <div style={{...style, opacity: p, transform: `rotate(${rotate}deg) scale(${2.8 - 1.8 * p})`}}>
      <div style={{display: 'inline-block', background: 'rgba(244,238,225,0.93)', borderRadius: 16, boxShadow: '0 10px 26px rgba(0,0,0,0.45)'}}>
        <div style={{padding: '8px 30px 2px', border: `11px solid ${RED}`, borderRadius: 16, fontFamily: MONO, fontWeight: 700, fontSize: fit(text, width, max, 0.68), letterSpacing: '0.08em', whiteSpace: 'nowrap', color: RED, filter: 'url(#op-ink)'}}>{text.toUpperCase()}</div>
      </div>
    </div>
  );
};

/** A swipe of yellow marker behind the text it is put inside of, drawn from `at`. */
const Marker: React.FC<{at: number}> = ({at}) => {
  const p = interpolate(useCurrentFrame(), [at, at + 7], [0, 1], {...clamp, easing: Easing.out(Easing.cubic)});
  return <div style={{position: 'absolute', left: -14, right: -14, top: '16%', bottom: '6%', background: YELLOW, borderRadius: '10px 4px 12px 5px', transformOrigin: '0 50%', transform: `rotate(-1deg) scaleX(${p})`, zIndex: -1}} />;
};

const label = (text: string): React.CSSProperties => ({position: 'absolute', left: 30, width: W - 60, top: 142, textAlign: 'center', fontFamily: MONO, fontWeight: 700, fontSize: fit(text, 980, 52, 0.66), letterSpacing: '0.05em', whiteSpace: 'nowrap', color: PAPER, textShadow: '0 4px 14px rgba(0,0,0,0.8)'});

type Timed<K extends Opening['kind']> = {o: Extract<Opening, {kind: K}>; f: (ms: number) => number};

const NumberSlam: React.FC<Timed<'number'>> = ({o, f}) => {
  const frame = useCurrentFrame();
  const hit = f(o.hitMs);
  // It starts part of the way up, so the first frame already shows a number worth reading.
  const counted = interpolate(frame, [0, Math.max(12, hit - 14)], [0.08, 1], {...clamp, easing: Easing.out(Easing.cubic)});
  const land = useAt(0, {damping: 9, stiffness: 190, mass: 0.6});
  const punch = useAt(hit, {damping: 9, stiffness: 240, mass: 0.6});
  const broke = !!o.stamp && frame >= hit;
  const racing = counted < 1 ? (rnd(frame) - 0.5) * 7 : 0;
  const shown = `${o.prefix}${Math.round(o.value * counted).toLocaleString('en-US')}${o.suffix}`;
  const size = fit(`${o.prefix}${o.value.toLocaleString('en-US')}${o.suffix}`, 980, o.unit ? 260 : 320);
  const base: React.CSSProperties = {position: 'absolute', left: 0, width: W, top: 214, textAlign: 'center', fontFamily: SERIF, fontWeight: 700, fontSize: size, lineHeight: 0.98, letterSpacing: '-0.03em', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', textShadow: '0 6px 0 rgba(0,0,0,0.55), 0 14px 44px rgba(0,0,0,0.75)'};
  const body = (
    <>
      {shown}
      {o.unit ? <div style={{fontSize: fit(o.unit, 900, 104), lineHeight: 1, letterSpacing: '-0.01em', marginTop: 30}}>{o.unit}</div> : null}
    </>
  );
  // On the word the number breaks in two along a slant, and the halves slip apart.
  const halves = ['polygon(-10% -20%, 110% -20%, 110% 36%, -10% 60%)', 'polygon(-10% 60%, 110% 36%, 110% 130%, -10% 130%)'];
  return (
    <>
      <div style={{...label(o.label), transform: `translateY(${(1 - land) * -60}px)`}}>{o.label.toUpperCase()}</div>
      {broke ? (
        halves.map((clipPath, i) => {
          const dir = i ? 1 : -1;
          return <div key={i} style={{...base, color: RED, clipPath, transform: `translate(${dir * 30 * punch}px, ${dir * 16 * punch}px) rotate(${dir * 1.8 * punch - 2}deg) scale(1.05)`}}>{body}</div>;
        })
      ) : (
        <div style={{...base, color: YELLOW, transform: `translateY(${racing}px) scale(${0.7 + 0.3 * land + (o.stamp ? 0 : 0.1 * punch)})`}}>{body}</div>
      )}
      {broke || (!o.stamp && frame >= hit) ? <Burst at={hit} x={540} y={420} colors={[RED, YELLOW, PAPER]} power={460} /> : null}
      {o.stamp ? <Stamp text={o.stamp} at={hit + 4} width={480} max={96} rotate={-10} style={{position: 'absolute', right: 50, top: 600, transformOrigin: '70% 50%'}} /> : null}
    </>
  );
};

const PaperFigure: React.FC<{up: number; arm: number; talk: number; wobble: number}> = ({up, arm, talk, wobble}) => {
  const cut = {stroke: PAPER, strokeWidth: 26, strokeLinejoin: 'round' as const, paintOrder: 'stroke' as const};
  return (
    <svg width={420} height={506} viewBox="0 0 1080 1300" style={{position: 'absolute', left: 10, top: 96, overflow: 'visible', transform: `translateY(${(1 - up) * 560}px) rotate(${wobble}deg)`, transformOrigin: '50% 100%', filter: 'drop-shadow(0 14px 16px rgba(0,0,0,0.55))'}}>
      <path d="M250 1300 L300 640 Q540 500 780 640 L830 1300 Z" fill="#27344E" {...cut} />
      <path d="M470 560 L540 760 L610 560 Z" fill={PAPER} />
      <path d="M520 600 L560 600 L575 780 L540 830 L505 780 Z" fill={RED} />
      <g transform={`rotate(${wobble * 1.5 + (arm > 0.5 ? -5 : 0)} 540 560)`}>
        <ellipse cx={540} cy={360} rx={165} ry={200} fill="#E8B88E" {...cut} />
        <path d="M378 330 Q370 130 540 140 Q720 130 704 340 Q650 230 540 236 Q430 230 378 330 Z" fill="#4A3526" />
        <ellipse cx={478} cy={360} rx={18} ry={arm > 0.5 ? 26 : 18} fill={INK} />
        <ellipse cx={604} cy={360} rx={18} ry={arm > 0.5 ? 26 : 18} fill={INK} />
        <path d="M440 310 Q478 286 512 308 M570 308 Q604 286 640 310" stroke={INK} strokeWidth={11} fill="none" strokeLinecap="round" />
        <ellipse cx={540} cy={462} rx={46} ry={8 + talk * 34} fill="#7A1F14" />
      </g>
      {/* the arm goes up on the word */}
      <g transform={`translate(770 680) rotate(${18 - 178 * arm})`}>
        <rect x={-48} y={-20} width={96} height={360} rx={48} fill="#27344E" {...cut} />
        <circle cx={0} cy={368} r={56} fill="#E8B88E" {...cut} />
      </g>
    </svg>
  );
};

const PopUp: React.FC<Timed<'popup'>> = ({o, f}) => {
  const frame = useCurrentFrame();
  const hit = f(o.hitMs);
  const upAt = Math.min(f(o.upMs), hit - 8);
  const land = useAt(0);
  const sign = useAt(Math.max(0, Math.min(f(o.signMs), upAt) - 5), {damping: 7, stiffness: 150, mass: 0.6});
  const up = useAt(Math.max(0, upAt - 5), {damping: 10, stiffness: 150, mass: 0.7});
  const arm = useAt(hit - 5, {damping: 8, stiffness: 190, mass: 0.6});
  const tag = useAt(hit, {damping: 7, stiffness: 230, mass: 0.5});
  // On the word one hook lets go, and the sign swings down to hang crooked by the other.
  const slip = useAt(hit + 2, {damping: 5, stiffness: 120, mass: 0.8});
  const wobble = (rnd(Math.floor(frame / 3)) - 0.5) * 2.4;
  const quote = `“${o.quote}”`;
  return (
    <>
      <div style={{position: 'absolute', left: 40, top: 140, width: 440, height: CLEAR - 140, transform: `translateY(${(1 - land) * -40}px)`, overflow: 'hidden', border: `8px solid ${PAPER}`, boxSizing: 'border-box', background: '#17130F', boxShadow: '0 20px 40px rgba(0,0,0,0.6)'}}>
        <div style={{position: 'absolute', inset: 0, background: 'repeating-linear-gradient(90deg, #7A1D10 0 30px, #9B2A1A 30px 60px)', boxShadow: 'inset 0 -60px 60px rgba(0,0,0,0.45)'}} />
        <PaperFigure up={up} arm={arm} talk={frame > upAt ? Math.abs(Math.sin(frame / 2.3)) : 0} wobble={wobble} />
        <div style={{position: 'absolute', left: 0, right: 0, bottom: 0, height: 34, background: '#7A4F33', borderTop: `6px solid ${PAPER}`}} />
      </div>
      <div style={{position: 'absolute', left: 540, top: 150, width: 480, transformOrigin: '4% 0%', transform: `rotate(${(1 - sign) * -50 + slip * 17}deg)`, opacity: sign > 0.01 ? 1 : 0}}>
        <div style={{height: 56, backgroundImage: `repeating-linear-gradient(90deg, ${RED} 0 34px, ${PAPER} 34px 68px)`, border: `8px solid ${PAPER}`, borderBottom: 'none'}} />
        <div style={{background: '#1F3A32', border: `8px solid ${PAPER}`, padding: '18px 10px 16px', textAlign: 'center', boxShadow: '0 20px 40px rgba(0,0,0,0.6)'}}>
          <div style={{fontFamily: SERIF, fontWeight: 700, fontSize: fit(o.sign, 430, 96, 0.72), lineHeight: 1.05, whiteSpace: 'nowrap', color: YELLOW}}>{o.sign}</div>
          {o.tagline ? <div style={{fontFamily: MONO, fontWeight: 700, fontSize: fit(o.tagline, 430, 27, 0.63), letterSpacing: '0.04em', whiteSpace: 'nowrap', color: PAPER, marginTop: 8}}>{o.tagline.toUpperCase()}</div> : null}
        </div>
      </div>
      <div style={{position: 'absolute', left: 500, top: 490, padding: '14px 26px 10px', background: PAPER, boxShadow: '0 14px 30px rgba(0,0,0,0.5)', fontFamily: SERIF, fontWeight: 700, fontSize: fit(quote, 470, 88, 0.5), whiteSpace: 'nowrap', color: RED, transform: `rotate(-5deg) scale(${Math.min(tag, 1.06)})`, transformOrigin: '0% 100%', opacity: tag > 0.02 ? 1 : 0}}>{quote}</div>
      {o.caption ? <div style={{position: 'absolute', left: 490, width: 560, top: 650, textAlign: 'center', whiteSpace: 'nowrap', fontFamily: MONO, fontWeight: 700, fontSize: fit(o.caption, 540, 27, 0.63), letterSpacing: '0.04em', color: 'rgba(244,238,225,0.8)', opacity: interpolate(frame, [upAt, upAt + 8], [0, 1], clamp)}}>{o.caption.toUpperCase()}</div> : null}
    </>
  );
};

const Blackout: React.FC<Timed<'blackout'>> = ({o, f}) => {
  const frame = useCurrentFrame();
  const hit = f(o.hitMs);
  const land = useAt(0);
  const typedBy = Math.max(10, hit - 14);
  const typed = Math.floor(interpolate(frame, [0, typedBy], [Math.min(14, o.text.length), o.text.length], clamp));
  const strain = frame >= typedBy && frame < hit ? (rnd(frame) - 0.5) * (8 + 14 * ((frame - typedBy) / Math.max(1, hit - typedBy))) : 0;
  const off = interpolate(frame, [hit, hit + 8], [0, 1], {...clamp, easing: Easing.in(Easing.cubic)});
  const shown = useAt(hit + 2, {damping: 8, stiffness: 220, mass: 0.5});
  const hidden = `“${o.hidden}”`;
  const size = fit(hidden, 820, 140, 0.5);
  const body = o.text.length > 105 ? 39 : o.text.length > 75 ? 44 : 50;
  return (
    <>
      <div style={{position: 'absolute', left: 60, top: 140, width: 960, height: CLEAR - 140, ...sheet(), transform: dropIn(land, 1), padding: '30px 50px'}}>
        {o.left || o.right ? (
          <div style={{borderBottom: `4px solid ${INK}`, paddingBottom: 10, marginBottom: 18, fontFamily: MONO, fontWeight: 700, fontSize: 30, letterSpacing: '0.05em', color: INK, display: 'flex', justifyContent: 'space-between', whiteSpace: 'nowrap'}}>
            <span>{o.left.toUpperCase()}</span>
            <span style={{color: RED}}>{o.right.toUpperCase()}</span>
          </div>
        ) : null}
        <div style={{fontFamily: MONO, fontWeight: 700, fontSize: body, lineHeight: 1.22, color: INK}}>
          {o.text.slice(0, typed)}
          {typed < o.text.length ? <span style={{background: frame % 6 < 4 ? INK : 'transparent', color: 'transparent'}}>_</span> : null}
          <span style={{color: 'transparent'}}>{o.text.slice(typed + 1)}</span>
        </div>
        <div style={{position: 'absolute', left: 60, bottom: 34, height: size * 1.15}}>
          <div style={{position: 'relative', fontFamily: SERIF, fontWeight: 700, fontSize: size, lineHeight: 1.1, whiteSpace: 'nowrap', color: RED, transform: `scale(${0.86 + 0.14 * shown})`, transformOrigin: '0 50%', opacity: frame >= hit ? 1 : 0}}>
            <Marker at={hit + 6} />
            {hidden}
          </div>
          {/* the bar strains, then is ripped away on the word */}
          <div style={{position: 'absolute', left: -20, top: -6, right: -34, bottom: -6, overflow: 'hidden', background: '#0B0B0B', backgroundImage: 'repeating-linear-gradient(115deg, rgba(255,255,255,0.05) 0 3px, transparent 3px 26px)', boxShadow: '0 8px 18px rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: MONO, fontWeight: 700, fontSize: Math.min(64, size * 0.5), letterSpacing: '0.5em', color: 'rgba(244,238,225,0.2)', whiteSpace: 'nowrap', transform: `translate(${strain + off * 1300}px, ${strain * 0.5 - off * 220}px) rotate(${off * 28}deg)`}}>REDACTED</div>
        </div>
        <div style={pin('50%', -24)} />
      </div>
      <Burst at={hit} x={480} y={640} colors={['#0B0B0B', PAPER, RED]} power={360} />
    </>
  );
};

const HAND = '"Marker Felt", "Comic Sans MS", "Chalkboard SE", cursive';
const pin = (left: number | string, top: number): React.CSSProperties => ({position: 'absolute', left, top, marginLeft: typeof left === 'string' ? -22 : 0, width: 44, height: 44, borderRadius: 22, background: `radial-gradient(circle at 35% 30%, #F0705E, ${RED} 60%, #7A1D10)`, boxShadow: '0 8px 8px rgba(0,0,0,0.45)'});

const Versus: React.FC<Timed<'versus'>> = ({o, f}) => {
  const frame = useCurrentFrame();
  const hit = f(o.hitMs);
  const second = Math.max(8, Math.min(f(o.secondMs), hit - 6));
  const inL = useAt(0, {damping: 12, stiffness: 150, mass: 0.7});
  const inR = useAt(3, {damping: 12, stiffness: 150, mass: 0.7});
  // The right card waits face down, and turns over on its word.
  const turn = Math.cos(Math.PI * Math.min(1, useAt(second - 4, {damping: 14, stiffness: 160, mass: 0.6})));
  const vs = useAt(7, {damping: 8, stiffness: 220, mass: 0.5});
  const lose = useAt(hit, {damping: 9, stiffness: 200, mass: 0.6});
  const card = (side: 'left' | 'right', name: string, value: string, enter: number) => {
    const lost = o.loser === side && frame >= hit;
    const won = o.loser !== side && frame >= hit;
    const dir = side === 'left' ? -1 : 1;
    const back = side === 'right' && turn > 0;
    return (
      <div style={{position: 'absolute', left: side === 'left' ? 40 : 570, top: 170, width: 470, height: 520, ...sheet(back ? '#26221C' : PAPER), border: back ? `8px solid ${PAPER}` : undefined, padding: '30px 26px', textAlign: 'center', zIndex: won ? 2 : 1, transform: `translateX(${dir * (1 - enter) * 700}px) rotate(${dir * 2 + (lost ? dir * 7 * lose : 0)}deg) translateY(${lost ? 44 * lose : 0}px) scale(${(side === 'right' ? Math.max(0.03, Math.abs(turn)) : 1) * (lost ? 1 - 0.08 * lose : won ? 1 + 0.06 * lose : 1)}, ${lost ? 1 - 0.08 * lose : won ? 1 + 0.06 * lose : 1})`, filter: lost ? `brightness(${1 - 0.4 * lose}) saturate(${1 - 0.6 * lose})` : undefined}}>
        {back ? (
          <div style={{height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: SERIF, fontWeight: 700, fontSize: 340, color: YELLOW, transform: `scale(${1 + 0.05 * Math.sin(frame / 4)})`}}>?</div>
        ) : (
          <>
            <div style={{fontFamily: MONO, fontWeight: 700, fontSize: fit(name, 410, 38, 0.62), letterSpacing: '0.05em', whiteSpace: 'nowrap', color: INK, borderBottom: `4px solid ${INK}`, paddingBottom: 14}}>{name.toUpperCase()}</div>
            <div style={{height: 380, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: SERIF, fontWeight: 700, fontSize: value.length > 12 ? fit(value, 780, 104) : fit(value, 400, 160), lineHeight: 1.02, color: o.loser === side ? INK : RED}}>
              <span style={{position: 'relative', zIndex: 0}}>
                {won ? <Marker at={hit + 3} /> : null}
                {value}
              </span>
            </div>
            {o.loser === side ? (
              <svg width={470} height={520} style={{position: 'absolute', left: 0, top: 0, filter: 'url(#op-ink)'}}>
                {['M60 110 L410 450', 'M410 110 L60 450'].map((d, i) => <path key={i} d={d} stroke={RED} strokeWidth={30} strokeLinecap="round" fill="none" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - interpolate(frame, [hit + i * 3, hit + 5 + i * 3], [0, 1], clamp)} />)}
              </svg>
            ) : null}
          </>
        )}
        <div style={pin('50%', -22)} />
      </div>
    );
  };
  return (
    <>
      {card('left', o.leftLabel, o.leftValue, inL)}
      {card('right', o.rightLabel, o.rightValue, inR)}
      <div style={{position: 'absolute', left: 465, top: 355, width: 150, height: 150, borderRadius: 75, background: YELLOW, border: `8px solid ${INK}`, boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: SERIF, fontWeight: 700, fontSize: 76, color: INK, zIndex: 3, transform: `scale(${vs * (1 + 0.04 * Math.sin(frame / 5))}) rotate(-8deg)`, boxShadow: '0 10px 24px rgba(0,0,0,0.55)'}}>vs</div>
      <Burst at={hit} x={o.loser === 'left' ? 275 : 805} y={430} />
    </>
  );
};

const CaseFile: React.FC<Timed<'casefile'>> = ({o, f}) => {
  const frame = useCurrentFrame();
  const hit = f(o.hitMs);
  const land = useAt(0);
  const step = Math.max(7, Math.floor((hit - 12) / Math.max(1, o.lines.length + 1)));
  // A bar of light runs down the portrait while the file is read out.
  const scan = ((frame * 9) % 330) - 40;
  return (
    <>
      <div style={{position: 'absolute', left: 70, top: 150, width: 940, height: CLEAR - 160, ...sheet('#D9B77C'), borderRadius: '6px 26px 6px 6px', transform: dropIn(land, -1.5)}}>
        <div style={{position: 'absolute', left: 40, top: -44, width: 300, height: 50, ...sheet('#D9B77C'), boxShadow: 'none', borderRadius: '14px 14px 0 0', fontFamily: MONO, fontWeight: 700, fontSize: 28, letterSpacing: '0.08em', color: INK, textAlign: 'center', lineHeight: '54px'}}>CASE FILE</div>
        <div style={{position: 'absolute', right: 40, top: -34, padding: '2px 16px 0', background: RED, fontFamily: MONO, fontWeight: 700, fontSize: 24, letterSpacing: '0.1em', color: PAPER, lineHeight: '34px', transform: 'rotate(2deg)'}}>CONFIDENTIAL</div>
        <div style={{position: 'absolute', left: 26, top: 26, right: 26, bottom: 26, ...sheet(), boxShadow: '0 4px 10px rgba(0,0,0,0.3)', padding: '26px 30px'}}>
          {/* a blank portrait: nobody's likeness is drawn */}
          <div style={{position: 'absolute', left: 30, top: 34, width: 210, height: 250, overflow: 'hidden', background: '#C9C2B2', border: `5px solid ${INK}`, boxSizing: 'content-box', transform: 'rotate(-2deg)', boxShadow: '0 8px 14px rgba(0,0,0,0.3)'}}>
            <svg width={210} height={250} viewBox="0 0 210 250">
              <circle cx={105} cy={92} r={50} fill="#8D877A" />
              <path d="M20 250 Q20 160 105 160 Q190 160 190 250 Z" fill="#8D877A" />
              <text x={105} y={118} textAnchor="middle" fontFamily={SERIF} fontWeight={700} fontSize={80} fill="#C9C2B2">?</text>
            </svg>
            {frame < hit ? <div style={{position: 'absolute', left: 0, right: 0, top: scan, height: 26, background: 'linear-gradient(180deg, transparent, rgba(200,50,31,0.55), transparent)'}} /> : null}
          </div>
          <svg width={50} height={110} viewBox="0 0 50 110" style={{position: 'absolute', left: 50, top: -22}}><path d="M14 100 V28 a11 11 0 0 1 22 0 V84 a6 6 0 0 1 -12 0 V36" fill="none" stroke="#6F6B63" strokeWidth={6} strokeLinecap="round" /></svg>
          <div style={{position: 'absolute', left: 290, right: 30, top: 24}}>
            <div style={{fontFamily: MONO, fontWeight: 700, fontSize: 24, letterSpacing: '0.08em', color: 'rgba(27,26,23,0.6)'}}>SUBJECT</div>
            <div style={{fontFamily: SERIF, fontWeight: 700, fontSize: fit(o.name, 550, 92), lineHeight: 1.1, whiteSpace: 'nowrap', color: INK, borderBottom: `4px solid ${INK}`, paddingBottom: 6}}>{o.name}</div>
          </div>
          <div style={{position: 'absolute', left: 290, right: 30, top: 176}}>
            {o.lines.map((l, i) => {
              const at = 4 + step * (i + 1);
              const chars = Math.floor(interpolate(frame, [at, at + 10], [0, l.value.length], clamp));
              return (
                <div key={i} style={{marginBottom: 4, opacity: frame >= at ? 1 : 0}}>
                  <div style={{fontFamily: MONO, fontWeight: 700, fontSize: 22, lineHeight: 1.1, letterSpacing: '0.1em', color: RED}}>{l.label.toUpperCase()}</div>
                  <div style={{fontFamily: MONO, fontWeight: 700, fontSize: fit(l.value, 560, o.lines.length > 2 ? 44 : 52, 0.62), lineHeight: 1.12, whiteSpace: 'nowrap', color: INK}}>{l.value.slice(0, chars)}</div>
                </div>
              );
            })}
          </div>
          <Stamp text={o.stamp} at={hit} width={640} max={108} rotate={-6} style={{position: 'absolute', left: 60, right: 60, bottom: 22, textAlign: 'center'}} />
        </div>
      </div>
      <Burst at={hit} x={540} y={620} colors={[RED, PAPER, '#D9B77C']} />
    </>
  );
};

const MapPin: React.FC<Timed<'map'>> = ({o, f}) => {
  const frame = useCurrentFrame();
  const hit = f(o.hitMs);
  const pinAt = Math.max(8, Math.min(f(o.secondMs), hit - 8));
  const land = useAt(0);
  const drop = useAt(pinAt, {damping: 9, stiffness: 210, mass: 0.6});
  const note = useAt(hit, {damping: 9, stiffness: 190, mass: 0.6});
  const px = 330, py = 330;
  // The map closes in on the spot the whole time, and a route is inked in towards it.
  const close = interpolate(frame, [0, hit + 20], [0, 1], {...clamp, easing: Easing.out(Easing.quad)});
  const route = interpolate(frame, [2, pinAt], [0, 1], clamp);
  return (
    <>
      <div style={{position: 'absolute', left: 60, top: 140, width: 960, height: CLEAR - 140, ...sheet('#E9E1CB'), overflow: 'hidden', transform: dropIn(land, 1)}}>
        {/* a drawn map: no real coastline is claimed */}
        <svg width={960} height={610} style={{position: 'absolute', left: 0, top: 0, transformOrigin: `${px}px ${py}px`, transform: `scale(${1 + 0.3 * close}) rotate(${-2 * close}deg)`}}>
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <path key={`g${i}`} d={`M${i * 140} -200 V900 M-200 ${i * 110 - 60} H1200`} stroke="rgba(27,26,23,0.07)" strokeWidth={3} />)}
          {[0, 1, 2, 3, 4, 5].map((i) => <path key={i} d={`M${-40 + i * 30} ${80 + i * 95} C ${200 + i * 20} ${20 + i * 90}, ${420 - i * 30} ${190 + i * 70}, ${640 + i * 10} ${90 + i * 92} S ${900} ${60 + i * 100}, 1000 ${130 + i * 90}`} fill="none" stroke="rgba(27,26,23,0.16)" strokeWidth={4} />)}
          <path d="M-10 470 C 200 430, 300 520, 480 440 S 800 300, 980 360" fill="none" stroke="#9DB7C4" strokeWidth={38} strokeLinecap="round" opacity={0.8} />
          <path d="M980 140 L640 250 L330 330 L60 300" fill="none" stroke="rgba(27,26,23,0.4)" strokeWidth={6} />
          <path d="M330 330 L520 420 L700 620" fill="none" stroke="rgba(27,26,23,0.3)" strokeWidth={5} strokeDasharray="22 14" />
          {[[640, 250], [520, 420], [260, 240], [820, 200]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={9} fill={INK} opacity={0.55} />)}
          <path d="M930 -20 L760 90 L640 250 L470 270 L330 330" fill="none" stroke={RED} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - route} />
          {[0, 9].map((late) => {
            const ring = interpolate(frame, [pinAt + 3 + late, pinAt + 24 + late], [0, 1], clamp);
            return <circle key={late} cx={px} cy={py} r={16 + ring * 120} fill="none" stroke={RED} strokeWidth={8} opacity={(1 - ring) * (frame >= pinAt + 3 + late ? 1 : 0)} />;
          })}
          <g transform="translate(850 520)" opacity={0.6}><path d="M0 -46 L12 0 L0 46 L-12 0 Z" fill={INK} /><text y={-54} textAnchor="middle" fontFamily={MONO} fontWeight={700} fontSize={26} fill={INK}>N</text></g>
        </svg>
        <div style={{position: 'absolute', left: px - 20, top: py - 8, width: 40, height: 16, borderRadius: '50%', background: 'rgba(0,0,0,0.35)', opacity: frame >= pinAt ? Math.min(1, drop) : 0}} />
        <div style={{position: 'absolute', left: px - 60, top: py - 160 - (1 - Math.min(1, drop)) * 600, width: 120, opacity: frame >= pinAt ? 1 : 0, transformOrigin: '50% 100%', transform: `scaleY(${1 - 0.18 * Math.max(0, drop - 1) * 6})`}}>
          <svg width={120} height={164} viewBox="0 0 92 126"><path d="M46 124 C 20 84, 4 66, 4 44 A42 42 0 1 1 88 44 C 88 66, 72 84, 46 124 Z" fill={RED} stroke={INK} strokeWidth={6} /><circle cx={46} cy={44} r={16} fill={PAPER} /></svg>
        </div>
        <div style={{position: 'absolute', left: px + 80, top: py - 150, padding: '8px 22px 4px', background: INK, fontFamily: MONO, fontWeight: 700, fontSize: fit(o.place, 470, 58, 0.62), letterSpacing: '0.04em', whiteSpace: 'nowrap', color: PAPER, transform: `rotate(-2deg) scale(${Math.min(1.04, drop)})`, transformOrigin: '0 50%', opacity: frame >= pinAt ? 1 : 0, boxShadow: '0 10px 20px rgba(0,0,0,0.4)'}}>{o.place.toUpperCase()}</div>
        <div style={{position: 'absolute', left: 50, right: 50, bottom: 36, padding: '16px 24px 12px', ...sheet(YELLOW), border: `6px solid ${INK}`, textAlign: 'center', fontFamily: SERIF, fontWeight: 700, fontSize: fit(o.note, 780, 86, 0.58), whiteSpace: 'nowrap', color: INK, transform: `rotate(-2deg) scale(${Math.min(note, 1.05)})`, opacity: frame >= hit ? 1 : 0}}>{o.note}</div>
      </div>
      <Burst at={hit} x={540} y={640} colors={[YELLOW, PAPER, RED]} />
    </>
  );
};

const Countdown: React.FC<Timed<'countdown'>> = ({o, f}) => {
  const frame = useCurrentFrame();
  const hit = f(o.hitMs);
  const land = useAt(0);
  const ran = interpolate(frame, [4, hit], [0, 1], {...clamp, easing: Easing.in(Easing.quad)});
  const now = Math.round(o.from + (o.to - o.from) * ran);
  const stopped = frame >= hit;
  const punch = useAt(hit, {damping: 8, stiffness: 240, mass: 0.6});
  const after = useAt(hit + 5, {damping: 9, stiffness: 200, mass: 0.6});
  const digits = String(Math.max(Math.abs(o.from), Math.abs(o.to))).length;
  const text = String(now).padStart(o.to === 0 || o.from === 0 ? digits : 0, '0');
  const blink = !stopped && frame % 8 < 4;
  // The closer it gets, the harder the clock rattles.
  const rattle = stopped ? 0 : (rnd(frame) - 0.5) * 16 * ran * ran;
  const lit = stopped ? RED : YELLOW;
  const cells = 24;
  return (
    <>
      <div style={{...label(o.label), transform: `translateY(${(1 - land) * -60}px)`}}>{o.label.toUpperCase()}</div>
      <div style={{position: 'absolute', left: 90, top: 226, width: 900, height: 350, overflow: 'hidden', background: 'radial-gradient(ellipse at 50% 40%, #1C1512, #070605 75%)', border: `10px solid ${PAPER}`, borderRadius: 30, boxSizing: 'border-box', boxShadow: `0 22px 50px rgba(0,0,0,0.65), 0 0 ${stopped ? 90 : 40 * ran}px ${stopped ? 'rgba(200,50,31,0.75)' : 'rgba(246,220,59,0.35)'}`, transform: `${dropIn(land, 0)} translate(${rattle}px, ${rattle * 0.4}px) scale(${1 + 0.06 * punch})`}}>
        <div style={{position: 'absolute', left: 0, right: 0, top: 0, height: 262, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 26}}>
          <div style={{width: 26, height: 26, borderRadius: 13, background: stopped ? RED : blink ? '#FF4B33' : '#4A1710', boxShadow: stopped || blink ? '0 0 26px #FF4B33' : 'none'}} />
          <span style={{fontFamily: MONO, fontWeight: 700, fontSize: fit(text, 520, 270, 0.62), lineHeight: 1, fontVariantNumeric: 'tabular-nums', color: lit, textShadow: `0 0 40px ${stopped ? 'rgba(200,50,31,0.9)' : 'rgba(246,220,59,0.6)'}`}}>{text}</span>
          {o.unit ? <span style={{fontFamily: MONO, fontWeight: 700, fontSize: fit(o.unit, 220, 64, 0.62), color: PAPER, alignSelf: 'flex-end', paddingBottom: 46}}>{o.unit.toUpperCase()}</span> : null}
        </div>
        {/* what is left of the time, going out cell by cell */}
        <div style={{position: 'absolute', left: 40, right: 40, bottom: 30, height: 30, display: 'flex', gap: 8}}>
          {Array.from({length: cells}, (_, i) => <div key={i} style={{flex: 1, borderRadius: 4, background: i < Math.round(cells * (1 - ran)) ? lit : 'rgba(244,238,225,0.1)', boxShadow: i < Math.round(cells * (1 - ran)) ? `0 0 12px ${lit}` : 'none'}} />)}
        </div>
        <div style={{position: 'absolute', inset: 0, background: 'repeating-linear-gradient(180deg, rgba(0,0,0,0.28) 0 3px, transparent 3px 7px)', pointerEvents: 'none'}} />
        <div style={{position: 'absolute', left: 0, right: 0, top: 0, height: '45%', background: 'linear-gradient(180deg, rgba(255,255,255,0.09), transparent)'}} />
      </div>
      <Burst at={hit} x={540} y={400} colors={[RED, YELLOW, PAPER]} power={480} />
      {o.after ? <div style={{position: 'absolute', left: 100, right: 100, top: 606, padding: '12px 24px 8px', ...sheet(), textAlign: 'center', fontFamily: SERIF, fontWeight: 700, fontSize: fit(o.after, 800, 92, 0.5), whiteSpace: 'nowrap', color: RED, transform: `rotate(-3deg) scale(${Math.min(after, 1.05)})`, opacity: frame >= hit + 5 ? 1 : 0}}>{o.after}</div> : null}
    </>
  );
};

const Stack: React.FC<Timed<'stack'>> = ({o, f}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const hit = f(o.hitMs);
  const rows = 7, bw = 230, bh = 62, baseY = 744, cx = 220;
  const each = Math.max(2, Math.floor((hit - 12) / rows));
  const built = Math.max(0, Math.min(rows, (frame - 2) / each + 1));
  // The higher it gets, the more it sways; then it goes over.
  const sway = frame < hit ? Math.sin(frame / 5) * 0.5 * built : 0;
  const fall = interpolate(frame, [hit, hit + 16], [0, 1], {...clamp, easing: Easing.in(Easing.quad)});
  const land = useAt(0, {damping: 9, stiffness: 190, mass: 0.6});
  const after = useAt(hit + 6, {damping: 9, stiffness: 200, mass: 0.6});
  const grew = interpolate(frame, [0, Math.max(10, hit - 8)], [0.7, 1], {...clamp, easing: Easing.out(Easing.quad)});
  const colors = ['#C8A24A', '#E0BE5C', '#B98F3A'];
  const side: React.CSSProperties = {position: 'absolute', left: 400, right: 20, top: 300, textAlign: 'center', fontFamily: SERIF, fontWeight: 700, lineHeight: 1.02, textShadow: '0 6px 0 rgba(0,0,0,0.55), 0 12px 34px rgba(0,0,0,0.75)'};
  return (
    <>
      <div style={{...label(o.label), transform: `translateY(${(1 - land) * -60}px)`}}>{o.label.toUpperCase()}</div>
      <div style={{position: 'absolute', left: cx - bw / 2 - 40, top: baseY - 8, width: bw + 80, height: 12, borderRadius: 6, background: PAPER, opacity: 0.85}} />
      {Array.from({length: rows}, (_, i) => {
        const at = 2 + i * each - (i === 0 ? 12 : 0);
        const p = spring({frame: frame - at, fps, config: {damping: 11, stiffness: 190, mass: 0.6}});
        const lean = i % 2 ? 1 : -1;
        const tip = i > 0 ? 1 : 0.15;
        return <div key={i} style={{position: 'absolute', left: cx - bw / 2 + lean * 8 + sway * i * 2.2, top: baseY - 8 - (i + 1) * bh, width: bw, height: bh - 6, borderRadius: 8, ...sheet(colors[i % 3]), border: `5px solid ${PAPER}`, boxShadow: '0 8px 12px rgba(0,0,0,0.5)', opacity: frame >= at ? 1 : 0, transform: `translate(${fall * (130 + i * 100) * tip}px, ${(1 - p) * -520 + fall * fall * (i * bh + 10) * tip}px) rotate(${sway * 0.5 + fall * (i * 17 + 8) * tip}deg)`}} />;
      })}
      <div style={{...side, fontSize: fit(o.top, 620, 132), color: YELLOW, transformOrigin: '50% 60%', transform: `scale(${grew})`, opacity: 1 - interpolate(frame, [hit, hit + 4], [0, 1], clamp)}}>{o.top}</div>
      <div style={{...side, fontSize: fit(o.after, 620, 132), color: RED, transform: `rotate(-4deg) scale(${Math.min(after, 1.06)})`, opacity: frame >= hit + 6 ? 1 : 0}}>{o.after}</div>
      <Burst at={hit + 8} x={cx + 200} y={baseY - 60} colors={colors} power={300} scraps={22} />
    </>
  );
};

const Quiz: React.FC<Timed<'quiz'>> = ({o, f}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const hit = f(o.hitMs);
  const land = useAt(0);
  const each = Math.max(4, Math.min(12, Math.floor((hit - 24) / 3)));
  const qSize = o.question.length > 44 ? 48 : o.question.length > 28 ? 58 : 70;
  const left = interpolate(frame, [0, hit], [1, 0], clamp);
  return (
    <>
      <div style={{position: 'absolute', left: 60, top: 140, width: 960, height: CLEAR - 140, ...sheet(), padding: '26px 44px', transform: dropIn(land, -1)}}>
        <div style={{fontFamily: SERIF, fontWeight: 700, fontSize: qSize, lineHeight: 1.1, color: INK, minHeight: 136}}>{o.question}</div>
        {o.options.map((text, i) => {
          const at = 5 + i * each;
          const p = spring({frame: frame - at, fps, config: {damping: 11, stiffness: 190, mass: 0.6}});
          const right = i === o.answer;
          const out = !right && frame >= hit;
          const won = right ? spring({frame: frame - hit, fps, config: {damping: 7, stiffness: 220, mass: 0.5}}) : 0;
          return (
            <div key={i} style={{position: 'relative', display: 'flex', alignItems: 'center', gap: 20, height: 104, marginTop: 12, padding: '0 22px', border: `5px solid ${INK}`, background: right && frame >= hit ? YELLOW : 'rgba(255,255,255,0.35)', boxShadow: right && frame >= hit ? '0 12px 26px rgba(0,0,0,0.4)' : 'none', zIndex: right ? 2 : 1, opacity: (frame >= at ? 1 : 0) * (out ? 0.4 : 1), transform: `translateX(${(1 - p) * 500}px) scale(${1 + 0.07 * won}) rotate(${-1.5 * won}deg)`}}>
              <span style={{fontFamily: HAND, fontSize: 64, color: right && frame >= hit ? INK : RED, width: 60}}>{'ABC'[i]}</span>
              <span style={{fontFamily: MONO, fontWeight: 700, fontSize: fit(text, 660, 54, 0.62), whiteSpace: 'nowrap', color: INK}}>{text}</span>
              {right ? (
                <svg width={90} height={90} viewBox="0 0 90 90" style={{position: 'absolute', right: 16, top: 2, opacity: frame >= hit ? 1 : 0, transform: `scale(${won})`}}>
                  <circle cx={45} cy={45} r={40} fill={INK} />
                  <path d="M24 46 L40 62 L68 30" fill="none" stroke={YELLOW} strokeWidth={11} strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              ) : (
                <div style={{position: 'absolute', left: 14, right: 14, top: '50%', height: 10, marginTop: -5, background: RED, borderRadius: 5, transformOrigin: '0 50%', transform: `rotate(-1.2deg) scaleX(${interpolate(frame, [hit + i * 2, hit + 6 + i * 2], [0, 1], clamp)})`}} />
              )}
            </div>
          );
        })}
        {/* the time left to guess, running out as the answer comes */}
        <div style={{position: 'absolute', left: 44, right: 44, bottom: 16, height: 12, borderRadius: 6, background: 'rgba(27,26,23,0.14)', overflow: 'hidden', opacity: frame >= hit ? 0 : 1}}>
          <div style={{width: `${left * 100}%`, height: '100%', background: left < 0.3 ? RED : INK}} />
        </div>
        <div style={pin('50%', -24)} />
      </div>
      <Burst at={hit} x={540} y={330 + o.answer * 116} colors={[YELLOW, RED, PAPER]} />
    </>
  );
};

const VIEWS: {[K in Opening['kind']]: React.FC<Timed<K>>} = {number: NumberSlam, popup: PopUp, blackout: Blackout, versus: Versus, casefile: CaseFile, map: MapPin, countdown: Countdown, stack: Stack, quiz: Quiz, pile: () => null, slam: () => null};

/** Dust in the light above the desk: a little movement that never stops. */
const Motes: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <svg width={W} height={CLEAR} style={{position: 'absolute', left: 0, top: 0}}>
      {Array.from({length: 22}, (_, i) => {
        const y = CLEAR - ((rnd(i + 70) * CLEAR + frame * (0.5 + rnd(i + 9) * 1.4)) % CLEAR);
        return <circle key={i} cx={rnd(i) * W + Math.sin(frame / 19 + i) * 16} cy={y} r={2 + rnd(i + 5) * 4} fill={PAPER} opacity={(0.1 + rnd(i + 2) * 0.22) * Math.min(1, y / 80, (CLEAR - y) / 80)} />;
      })}
    </svg>
  );
};

/** The opening, drawn over the desk and under the speaker. It is flung away over its last frames. */
export const OpeningView: React.FC<{opening: Opening}> = ({opening}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const f = (ms: number) => Math.round((ms / 1000) * fps);
  const end = f(opening.endMs);
  if (frame >= end) return null;
  const hit = f(opening.hitMs);
  const leave = interpolate(frame, [end - 9, end], [0, 1], {...clamp, easing: Easing.in(Easing.cubic)});
  // The camera does the moving (Camera.tsx): this layer only turns in it, and jumps on the hit.
  const cam = useCam();
  const jump = interpolate(frame, [hit, hit + 2, hit + 14], [0, 1, 0], clamp);
  const flash = interpolate(frame, [hit, hit + 1, hit + 9], [0, 1, 0], clamp);
  const View = VIEWS[opening.kind] as React.FC<{o: Opening; f: (ms: number) => number}>;
  // It hangs low in front of the speaker until they step through it, which knocks it up into its place.
  const {step} = stepThrough(frame, fps);
  const kick = Math.sin(Math.PI * Math.min(1, Math.max(0, step))) * 3.5;
  return (
    <AbsoluteFill style={{opacity: 1 - leave * leave, transform: `translateY(${-leave * 520 + (1 - step) * STEP_DROP}px) rotate(${leave * -5 + kick}deg)`, filter: leave > 0.02 ? `blur(${leave * 16}px)` : undefined}}>
      <Defs />
      <div style={{position: 'absolute', left: -60, top: -40, width: W + 120, height: CLEAR + 180, background: `radial-gradient(closest-side, rgba(255,206,120,${0.15 + 0.05 * Math.sin(frame / 11)}), rgba(255,206,120,0))`}} />
      <Motes />
      {/* Scaled from the head line, so the push in never takes anything behind the speaker. */}
      <AbsoluteFill style={{transformOrigin: `50% ${CLEAR}px`, transform: `${cardTransform(cam, frame)} scale(${1 + 0.03 * jump})`}}>
        <View o={opening} f={f} />
      </AbsoluteFill>
      <div style={{position: 'absolute', left: 0, top: 0, width: W, height: CLEAR + 200, background: 'radial-gradient(ellipse at 50% 45%, rgba(255,255,255,0.6), rgba(255,255,255,0) 70%)', opacity: flash}} />
    </AbsoluteFill>
  );
};
