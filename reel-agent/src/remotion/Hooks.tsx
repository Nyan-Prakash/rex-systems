import React from 'react';
import {Video} from '@remotion/media';
import {AbsoluteFill, Easing, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {archiveBrand} from '../config';
import type {Word} from '../types';
import {ArchiveBackdrop} from './Archive';
import {Captions} from './Captions';
import {Boil, EVIDENCE, H, HAND, INK, MONO, PAPER, Pin, Print, RED, SERIF, W, YELLOW, clamp, draw, ease, riseShare, rnd, upTo} from './Ideas';

/**
 * A sampler of animated openings: six ways the first five seconds of the Ratner take could move.
 * Each is timed to the words of the hook. Nothing here is used by an edit (composition "Hooks").
 */

export const HOOK_FRAMES = 150;

/** The hook as it was said, so each opening can move on the word. */
const SAID: [string, number][] = [
  ['This', 68], ['guy', 187], ['ran', 387], ["Britain's", 647], ['largest', 847], ['jewelry', 1347], ['chain,', 1607], ['and', 1987], ['then', 2247], ['he', 2367],
  ['got', 2507], ['up', 2667], ['on', 2827], ['stage', 2947], ['and', 3207], ['trashed', 3487], ['his', 4008], ['own', 4107], ['product.', 4487],
];
const WORDS: Word[] = SAID.map(([text, startMs], i) => ({text, startMs, endMs: Math.min(startMs + 480, SAID[i + 1]?.[1] ?? startMs + 400)}));
/** Frames the words land on. */
const AT = {guy: 5, chain: 19, stage: 75, trashed: 105};

const useSpringAt = (delay: number, config = {damping: 11, stiffness: 170, mass: 0.6}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  return spring({frame: frame - delay, fps, config});
};
/** A hit: everything jolts for a few frames after `at`. */
const jolt = (frame: number, at: number, size = 30) => (frame >= at && frame < at + 12 ? (rnd(frame) - 0.5) * size * (1 - (frame - at) / 12) : 0);

const Chip: React.FC<{n: number; text: string}> = ({n, text}) => (
  <div style={{position: 'absolute', left: 0, width: W, top: 34, display: 'flex', justifyContent: 'center'}}>
    <div style={{padding: '10px 26px', borderRadius: 50, background: 'rgba(12,11,10,0.86)', border: '3px solid rgba(244,238,225,0.35)', fontFamily: MONO, fontWeight: 700, fontSize: 32, letterSpacing: '0.05em', color: PAPER}}>
      <span style={{color: YELLOW}}>HOOK {n}/6</span> · {text}
    </div>
  </div>
);

/** The desk, whatever goes behind the speaker, the speaker cut out in front of it, then whatever goes on top. */
const Stage: React.FC<{n: number; name: string; behind?: React.ReactNode; front?: React.ReactNode; shake?: number}> = ({n, name, behind, front, shake = 0}) => (
  <AbsoluteFill style={{background: '#000'}}>
    <AbsoluteFill style={{transform: `translate(${shake}px, ${shake * 0.6}px)`}}>
      <ArchiveBackdrop brand={archiveBrand} />
      {behind}
    </AbsoluteFill>
    <Video src={staticFile('cutouts/0-291.webm')} muted style={{position: 'absolute', left: 0, top: 0, width: W, height: H, transform: `translateY(${H * 0.3}px)`, filter: 'drop-shadow(0 0 40px rgba(0,0,0,0.55))'}} />
    {/* The take itself, for its sound only. */}
    <Video src={staticFile('cut.mp4')} style={{position: 'absolute', left: 0, top: 0, width: 4, height: 4, opacity: 0}} />
    {front}
    <Captions words={WORDS} brand={archiveBrand} centerY={H * 0.86} />
    <Chip n={n} text={name} />
  </AbsoluteFill>
);

/* ---------- 1. The number that races up and gets smashed ---------- */

const NumberSlam: React.FC = () => {
  const frame = useCurrentFrame();
  const counted = interpolate(frame, [4, 52], [0, 1], {...clamp, easing: Easing.out(Easing.cubic)});
  const hit = useSpringAt(AT.trashed, {damping: 9, stiffness: 240, mass: 0.6});
  const gone = interpolate(frame, [AT.trashed + 4, AT.trashed + 9], [0, 1], clamp);
  const broke = frame >= AT.trashed;
  const size = 300;
  return (
    <Stage
      n={1}
      name="NUMBER SLAM"
      shake={jolt(frame, AT.trashed, 44)}
      behind={
        <>
          <div style={{position: 'absolute', left: 0, width: W, top: 150, textAlign: 'center', fontFamily: MONO, fontWeight: 700, fontSize: 44, letterSpacing: '0.06em', color: PAPER, opacity: interpolate(frame, [0, 6], [0.6, 1], clamp)}}>BRITAIN'S BIGGEST JEWELLER</div>
          <div style={{position: 'absolute', left: 0, width: W, top: 240, textAlign: 'center', fontFamily: SERIF, fontWeight: 700, fontSize: size, lineHeight: 0.95, letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums', color: broke ? RED : YELLOW, transform: `scale(${1 + 0.05 * Math.sin(counted * 40) * (1 - counted) + 0.12 * hit}) rotate(${broke ? -3 * hit : 0}deg)`, textShadow: '0 12px 40px rgba(0,0,0,0.7)'}}>
            £{Math.round(500 * counted)}
            <div style={{fontSize: 150, letterSpacing: '-0.01em'}}>million</div>
          </div>
          {/* cracks from the hit */}
          <svg width={W} height={900} style={{position: 'absolute', left: 0, top: 150, opacity: broke ? 1 : 0}}>
            {[[540, 330, 140, 60], [540, 330, 930, 120], [540, 330, 260, 640], [540, 330, 880, 600], [540, 330, 560, 20]].map(([x1, y1, x2, y2], i) => {
              const p = interpolate(frame, [AT.trashed, AT.trashed + 5], [0, 1], clamp);
              const mx = (x1 + x2) / 2 + (rnd(i) - 0.5) * 120;
              const my = (y1 + y2) / 2 + (rnd(i + 5) - 0.5) * 120;
              return <path key={i} d={`M${x1} ${y1} L${mx} ${my} L${x2} ${y2}`} fill="none" stroke={PAPER} strokeWidth={6} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} opacity={0.75} />;
            })}
          </svg>
        </>
      }
      front={
        <div style={{position: 'absolute', left: 560, top: 640, padding: '8px 34px 2px', border: `12px solid ${RED}`, borderRadius: 16, background: 'rgba(244,238,225,0.94)', fontFamily: MONO, fontWeight: 700, fontSize: 120, letterSpacing: '0.08em', color: RED, opacity: gone, transform: `rotate(-12deg) scale(${2.8 - 1.8 * gone})`}}>GONE</div>
      }
    />
  );
};

/* ---------- 2. A paper boss pops up on a little stage ---------- */

/** Everything in this opening keeps above this line, so none of it is behind the speaker's head. */
const CLEAR = 750;

const PaperBoss: React.FC<{up: number; arm: number; talk: number; wobble: number}> = ({up, arm, talk, wobble}) => {
  const cut = {stroke: PAPER, strokeWidth: 26, strokeLinejoin: 'round' as const, paintOrder: 'stroke' as const};
  const armAngle = 18 - 183 * arm;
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
      <g transform={`translate(770 680) rotate(${armAngle})`}>
        <rect x={-48} y={-20} width={96} height={360} rx={48} fill="#27344E" {...cut} />
        <g transform="translate(0 360)">
          <rect x={-22} y={292} width={44} height={44} rx={10} fill="#8A5A3C" stroke={PAPER} strokeWidth={14} paintOrder="stroke" />
          <path d="M-66 50 Q-66 30 -46 30 L46 30 Q66 30 66 50 L66 190 L26 250 L26 300 L-26 300 L-26 250 L-66 190 Z" fill="#9FD3D9" stroke={PAPER} strokeWidth={20} strokeLinejoin="round" paintOrder="stroke" />
          <rect x={-56} y={46} width={112} height={110} fill="#B8792B" opacity={0.85} />
          <circle cx={0} cy={0} r={52} fill="#E8B88E" {...cut} />
        </g>
      </g>
    </svg>
  );
};

const PopUp: React.FC = () => {
  const frame = useCurrentFrame();
  const sign = useSpringAt(AT.chain - 6, {damping: 7, stiffness: 150, mass: 0.6});
  const land = useSpringAt(0);
  const up = useSpringAt(AT.stage - 6, {damping: 10, stiffness: 150, mass: 0.7});
  const arm = useSpringAt(AT.trashed - 6, {damping: 8, stiffness: 190, mass: 0.6});
  const tag = useSpringAt(AT.trashed, {damping: 7, stiffness: 230, mass: 0.5});
  // On "trashed" one hook lets go and the sign swings down to hang crooked by the other.
  const slip = useSpringAt(AT.trashed + 2, {damping: 5, stiffness: 120, mass: 0.8});
  const wobble = (rnd(Math.floor(frame / 3)) - 0.5) * 2.4;
  const stageBox = {left: 40, top: 140, width: 440, height: CLEAR - 140};
  return (
    <Stage
      n={2}
      name="PAPER POP-UP"
      shake={jolt(frame, AT.trashed, 26)}
      behind={
        <>
          {/* a little stage, upper left: the man comes up from the boards when the word is said */}
          <div style={{position: 'absolute', ...stageBox, transform: `translateY(${(1 - land) * -40}px)`, overflow: 'hidden', border: `8px solid ${PAPER}`, boxSizing: 'border-box', background: '#17130F', boxShadow: '0 20px 40px rgba(0,0,0,0.6)'}}>
            <div style={{position: 'absolute', inset: 0, background: 'repeating-linear-gradient(90deg, #7A1D10 0 30px, #9B2A1A 30px 60px)', boxShadow: 'inset 0 -60px 60px rgba(0,0,0,0.45)'}} />
            <PaperBoss up={up} arm={arm} talk={frame > AT.stage ? Math.abs(Math.sin(frame / 2.3)) : 0} wobble={wobble} />
            <div style={{position: 'absolute', left: 0, right: 0, bottom: 0, height: 34, background: '#7A4F33', borderTop: `6px solid ${PAPER}`}} />
          </div>
          {/* the shop sign, upper right */}
          <div style={{position: 'absolute', left: 540, top: 150, width: 480, transformOrigin: '4% 0%', transform: `rotate(${(1 - sign) * -50 + slip * 17}deg)`, opacity: sign > 0.01 ? 1 : 0}}>
            <div style={{height: 56, backgroundImage: `repeating-linear-gradient(90deg, ${RED} 0 34px, ${PAPER} 34px 68px)`, border: `8px solid ${PAPER}`, borderBottom: 'none'}} />
            <div style={{background: '#1F3A32', border: `8px solid ${PAPER}`, padding: '18px 10px 16px', textAlign: 'center', boxShadow: '0 20px 40px rgba(0,0,0,0.6)'}}>
              <div style={{fontFamily: SERIF, fontWeight: 700, fontSize: 96, lineHeight: 1, color: YELLOW}}>Ratners</div>
              <div style={{fontFamily: MONO, fontWeight: 700, fontSize: 27, letterSpacing: '0.05em', color: PAPER, marginTop: 8}}>BRITAIN'S LARGEST JEWELLER</div>
            </div>
          </div>
          {/* what he said, slapped on under the sign */}
          <div style={{position: 'absolute', left: 500, top: 490, padding: '14px 28px 10px', background: PAPER, boxShadow: '0 14px 30px rgba(0,0,0,0.5)', fontFamily: SERIF, fontWeight: 700, fontSize: 88, whiteSpace: 'nowrap', color: RED, transform: `rotate(-5deg) scale(${tag})`, transformOrigin: '0% 100%', opacity: tag > 0.02 ? 1 : 0}}>“total crap”</div>
          <div style={{position: 'absolute', left: 490, width: 560, top: 640, textAlign: 'center', whiteSpace: 'nowrap', fontFamily: MONO, fontWeight: 700, fontSize: 27, letterSpacing: '0.05em', color: 'rgba(244,238,225,0.8)', opacity: interpolate(frame, [AT.stage, AT.stage + 8], [0, 1], clamp)}}>GERALD RATNER · LONDON, 1991</div>
        </>
      }
    />
  );
};

/* ---------- 3. The value climbs behind you and falls off a cliff ---------- */

const Cliff: React.FC = () => {
  const frame = useCurrentFrame();
  const land = useSpringAt(0);
  const share = frame < AT.trashed - 2 ? interpolate(frame, [6, AT.trashed - 6], [0, riseShare], {...clamp, easing: Easing.inOut(Easing.quad)}) : interpolate(frame, [AT.trashed - 2, AT.trashed + 9], [riseShare, 1], {...clamp, easing: Easing.in(Easing.cubic)});
  const pts = upTo(share);
  const tip = pts[pts.length - 1];
  const stamp = interpolate(frame, [AT.trashed + 10, AT.trashed + 15], [0, 1], clamp);
  const tagIn = useSpringAt(AT.chain);
  return (
    <Stage
      n={3}
      name="OFF A CLIFF"
      shake={jolt(frame, AT.trashed + 8, 40)}
      behind={
        <div style={{position: 'absolute', left: 60, top: 140, width: 960, height: 760, background: PAPER, boxShadow: '0 26px 60px rgba(0,0,0,0.6)', backgroundImage: 'linear-gradient(rgba(27,26,23,0.1) 2px, transparent 2px), linear-gradient(90deg, rgba(27,26,23,0.1) 2px, transparent 2px)', backgroundSize: '46px 46px', transform: `rotate(-1.2deg) translateY(${(1 - land) * -40}px)`}}>
          <div style={{position: 'absolute', left: 40, top: 26, fontFamily: MONO, fontWeight: 700, fontSize: 32, letterSpacing: '0.05em', color: INK}}>RATNERS GROUP · MARKET VALUE</div>
          <svg width={880} height={600} viewBox="0 -40 820 660" style={{position: 'absolute', left: 40, top: 96, overflow: 'visible'}}>
            <path d="M0 -30 V620 H820" fill="none" stroke={INK} strokeWidth={6} />
            <polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke={RED} strokeWidth={15} strokeLinecap="round" strokeLinejoin="round" />
            <circle cx={tip[0]} cy={tip[1]} r={20} fill={RED} opacity={share > 0 && share < 1 ? 1 : 0} />
          </svg>
          <div style={{position: 'absolute', left: 70, top: 110, padding: '8px 18px 6px', background: YELLOW, border: `4px solid ${INK}`, fontFamily: MONO, fontWeight: 700, fontSize: 32, color: INK, transform: `rotate(-3deg) scale(${tagIn})`, transformOrigin: '0 100%'}}>BRITAIN'S No.1 JEWELLER</div>
          <div style={{position: 'absolute', left: 70, top: 470, fontFamily: SERIF, fontWeight: 700, fontSize: 96, lineHeight: 1, whiteSpace: 'nowrap', color: RED, opacity: stamp, transform: `rotate(-5deg) scale(${2.6 - 1.6 * stamp})`, textShadow: `0 0 0 ${PAPER}`}}>−£500 million</div>
          <div style={{position: 'absolute', left: '42%', top: -26, width: 170, height: 52, background: 'rgba(232,217,160,0.82)', transform: 'rotate(2deg)'}} />
        </div>
      }
    />
  );
};

/* ---------- 4. Marker doodles, on the plain shot ---------- */

const DoodleHook: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const pop = (at: number) => spring({frame: frame - at, fps, config: {damping: 7, stiffness: 220, mass: 0.5}});
  const line = {fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const};
  const stroke = (d: string, color: string, from: number, to: number, width = 14) => (
    <>
      <path d={d} stroke="#000" strokeWidth={width * 2} {...line} {...draw(frame, from, to)} />
      <path d={d} stroke={color} strokeWidth={width} {...line} {...draw(frame, from, to)} />
    </>
  );
  const word = (text: string, x: number, y: number, size: number, at: number, fill = '#fff', rotate = 0) => (
    <text x={x} y={y} fontFamily={HAND} fontSize={size} fill={fill} stroke="#000" strokeWidth={18} paintOrder="stroke" strokeLinejoin="round" transform={`rotate(${rotate} ${x} ${y}) translate(${x} ${y}) scale(${pop(at)}) translate(${-x} ${-y})`} opacity={frame >= at ? 1 : 0}>
      {text}
    </text>
  );
  // The crown is knocked off when he says "trashed".
  const knocked = interpolate(frame, [AT.trashed, AT.trashed + 16], [0, 1], {...clamp, easing: Easing.out(Easing.quad)});
  return (
    <Stage
      n={4}
      name="MARKER DOODLES"
      shake={jolt(frame, AT.trashed, 26)}
      front={
        <svg width={W} height={H} style={{position: 'absolute', left: 0, top: 0}}>
          <defs>
            <Boil id="hookboil" />
          </defs>
          <g filter="url(#hookboil)">
            {stroke('M150 1040 C 150 1130, 220 1180, 320 1170', '#fff', 2, 12)}
            {stroke('M320 1170 L250 1116 M320 1170 L256 1232', '#fff', 12, 16)}
            {word('this guy', 24, 1000, 96, 4)}
            <g transform={`translate(${knocked * 560} ${560 - knocked * 300 + knocked * knocked * 340}) rotate(${knocked * 70} 590 150)`}>
              {stroke('M410 250 L385 70 L495 170 L590 30 L685 170 L795 70 L770 250 Z', YELLOW, AT.chain, AT.chain + 14)}
            </g>
            {word('#1 jeweller', 600, 520, 92, AT.chain + 10, YELLOW, 6)}
            <g transform="translate(30 380)">{stroke('M930 900 L930 760 M890 770 Q930 700 970 770 M900 905 L960 905', '#fff', AT.stage, AT.stage + 10, 12)}</g>
            {word('on stage…', 720, 1410, 80, AT.stage + 4, '#fff', -5)}
            {stroke('M280 190 L800 520 M800 190 L280 520', RED, AT.trashed, AT.trashed + 8, 24)}
            {word('TRASHED IT', 130, 420, 160, AT.trashed + 4, '#fff', -5)}
          </g>
        </svg>
      }
    />
  );
};

/* ---------- 5. The evidence flies in from every side ---------- */

const Storm: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const cards = [
    {shot: EVIDENCE.headline, w: 620, x: 30, y: 190, r: -7, from: [-900, -300], at: 0},
    {shot: EVIDENCE.sandwich, w: 430, x: 600, y: 160, r: 6, from: [900, -500], at: 4},
    {shot: EVIDENCE.paper, w: 480, x: 20, y: 470, r: 4, from: [-900, 500], at: 8},
    {shot: EVIDENCE.loss, w: 400, x: 640, y: 520, r: -5, from: [900, 400], at: 12},
    {shot: EVIDENCE.laugh, w: 460, x: 300, y: 330, r: -2, from: [0, -900], at: 16},
  ];
  const top = spring({frame: frame - AT.trashed, fps, config: {damping: 10, stiffness: 170, mass: 0.7}});
  const w = 900;
  const h = w / EVIDENCE.crap.aspect;
  const m = [0.316, 0.71, 0.371, 0.116];
  const [cx, cy, rx, ry] = [(m[0] + m[2] / 2) * w, (m[1] + m[3] / 2) * h, (m[2] * w) / 2 + 26, (m[3] * h) / 2 + 20];
  return (
    <Stage
      n={5}
      name="EVIDENCE STORM"
      shake={jolt(frame, AT.trashed, 30)}
      behind={
        <>
          {cards.map((c, i) => {
            const p = spring({frame: frame - c.at, fps, config: {damping: 12, stiffness: 150, mass: 0.7}});
            return <Print key={i} shot={c.shot} w={c.w} style={{left: c.x, top: c.y, transform: `translate(${c.from[0] * (1 - p)}px, ${c.from[1] * (1 - p)}px) rotate(${c.r + (1 - p) * 40 * (i % 2 ? 1 : -1)}deg)`, filter: `brightness(${1 - 0.45 * Math.min(1, top)})`}} />;
          })}
          {/* the one that matters lands last, on the word */}
          <Print shot={EVIDENCE.crap} w={w} pin style={{left: 76, top: 280, transform: `rotate(-2deg) scale(${2.2 - 1.2 * top})`, opacity: Math.min(1, top * 4)}}>
            <svg width={w} height={h} style={{position: 'absolute', left: 0, top: 0, overflow: 'visible'}}>
              <path d={`M ${cx - rx * 0.92} ${cy + ry * 0.15} C ${cx - rx * 1.05} ${cy - ry * 1.2}, ${cx + rx * 0.2} ${cy - ry * 1.25}, ${cx + rx * 0.85} ${cy - ry * 0.75} C ${cx + rx * 1.2} ${cy - ry * 0.3}, ${cx + rx * 1.1} ${cy + ry * 0.95}, ${cx + rx * 0.2} ${cy + ry * 1.05} C ${cx - rx * 0.6} ${cy + ry * 1.15}, ${cx - rx * 1.15} ${cy + ry * 0.8}, ${cx - rx * 0.98} ${cy - ry * 0.3}`} fill="none" stroke={RED} strokeWidth={9} strokeLinecap="round" {...draw(frame, AT.trashed + 8, AT.trashed + 20)} />
            </svg>
          </Print>
        </>
      }
    />
  );
};

/* ---------- 6. What he said is blacked out until the word ---------- */

const Redacted: React.FC = () => {
  const frame = useCurrentFrame();
  const land = useSpringAt(0);
  const text = "In 1991 the boss of Britain's largest jewellery chain stood on a stage and called his own products";
  const typed = Math.floor(interpolate(frame, [4, AT.stage + 14], [0, text.length], clamp));
  const strain = frame >= AT.stage + 14 && frame < AT.trashed ? (rnd(frame) - 0.5) * 12 : 0;
  const off = interpolate(frame, [AT.trashed, AT.trashed + 8], [0, 1], {...clamp, easing: Easing.in(Easing.cubic)});
  const shown = useSpringAt(AT.trashed + 3, {damping: 8, stiffness: 220, mass: 0.5});
  return (
    <Stage
      n={6}
      name="BLACKED OUT"
      shake={jolt(frame, AT.trashed, 36)}
      behind={
        <div style={{position: 'absolute', left: 60, top: 150, width: 960, height: 740, background: PAPER, boxShadow: '0 26px 60px rgba(0,0,0,0.6)', transform: `rotate(1.2deg) translateY(${(1 - land) * -40}px)`, padding: '46px 54px', boxSizing: 'border-box'}}>
          <div style={{borderBottom: `4px solid ${INK}`, paddingBottom: 14, marginBottom: 26, fontFamily: MONO, fontWeight: 700, fontSize: 30, letterSpacing: '0.06em', color: INK, display: 'flex', justifyContent: 'space-between'}}>
            <span>ROYAL ALBERT HALL</span>
            <span>23 APRIL 1991</span>
          </div>
          <div style={{fontFamily: MONO, fontWeight: 700, fontSize: 52, lineHeight: 1.26, color: INK}}>
            {text.slice(0, typed)}
            <span style={{color: 'transparent'}}>{text.slice(typed)}</span>
          </div>
          <div style={{position: 'relative', marginTop: 20, height: 150}}>
            <div style={{position: 'absolute', left: 0, top: 0, fontFamily: SERIF, fontWeight: 700, fontSize: 138, lineHeight: 1, whiteSpace: 'nowrap', color: RED, transform: `scale(${0.9 + 0.1 * shown})`, transformOrigin: '0 50%'}}>“total crap.”</div>
            {/* the bar strains, then is ripped away on the word */}
            <div style={{position: 'absolute', left: -10, top: -6, width: 830, height: 156, background: '#0C0C0C', transform: `translate(${strain + off * 1200}px, ${strain * 0.5 + off * 160}px) rotate(${off * 24}deg)`, opacity: typed >= text.length - 30 ? 1 : 0}} />
          </div>
          <Pin style={{left: '50%', marginLeft: -22, top: -26}} />
        </div>
      }
    />
  );
};

const SCENES = [NumberSlam, PopUp, Cliff, DoodleHook, Storm, Redacted];
/** One opening on its own, for looking at a single change. */
export const HookTwo = PopUp;
export const HOOKS_TOTAL = SCENES.length * HOOK_FRAMES;

export const Hooks: React.FC = () => (
  <AbsoluteFill style={{background: '#000'}}>
    {SCENES.map((S, i) => (
      <Sequence key={i} from={i * HOOK_FRAMES} durationInFrames={HOOK_FRAMES}>
        <S />
      </Sequence>
    ))}
  </AbsoluteFill>
);
