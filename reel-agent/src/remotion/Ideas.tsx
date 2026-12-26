import React from 'react';
import {Video} from '@remotion/media';
import {AbsoluteFill, Easing, Img, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {archiveBrand} from '../config';
import {ArchiveBackdrop} from './Archive';

/**
 * A sampler of animation ideas for the archive style, ten short scenes on the Ratner take.
 * Nothing here is used by an edit: it is rendered on its own (composition "Ideas") to be looked at.
 */

export const SERIF = 'Georgia, "Times New Roman", serif';
export const MONO = '"Courier New", Courier, monospace';
export const HAND = '"Marker Felt", "Bradley Hand", "Comic Sans MS", cursive';
export const PAPER = '#F4EEE1';
export const INK = '#1B1A17';
export const RED = '#C8321F';
export const YELLOW = '#F6DC3B';
export const W = 1080;
export const H = 1920;
export const IDEA_FRAMES = 135;

export const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
export const ease = Easing.inOut(Easing.cubic);
export const rnd = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
export const useSpring = (delay: number, config = {damping: 13, stiffness: 150, mass: 0.7}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  return spring({frame: frame - delay, fps, config});
};

export const EVIDENCE = {
  headline: {src: 'evidence/auto-0.png', aspect: 2.6},
  sandwich: {src: 'evidence/auto-3.png', aspect: 1.23},
  crap: {src: 'evidence/auto-5.png', aspect: 2.28},
  laugh: {src: 'evidence/auto-7.png', aspect: 1.54},
  paper: {src: 'evidence/auto-8.png', aspect: 1.54},
  loss: {src: 'evidence/auto-11.png', aspect: 1.23},
};
export type Shot = {src: string; aspect: number};

export const Print: React.FC<{shot: Shot; w: number; style?: React.CSSProperties; pin?: boolean; children?: React.ReactNode}> = ({shot, w, style, pin, children}) => (
  <div style={{position: 'absolute', width: w, height: w / shot.aspect, border: `14px solid ${PAPER}`, boxSizing: 'content-box', background: PAPER, boxShadow: '0 22px 50px rgba(0,0,0,0.55)', ...style}}>
    <Img src={staticFile(shot.src)} style={{width: w, height: w / shot.aspect, display: 'block'}} />
    {pin ? <Pin style={{left: '50%', marginLeft: -22, top: -30}} /> : null}
    {children}
  </div>
);

export const Pin: React.FC<{style?: React.CSSProperties}> = ({style}) => (
  <div style={{position: 'absolute', width: 44, height: 44, borderRadius: '50%', background: `radial-gradient(circle at 35% 30%, #F0705E 0%, ${RED} 45%, #7E1D10 100%)`, boxShadow: '5px 10px 9px rgba(0,0,0,0.45)', ...style}} />
);

const Chip: React.FC<{n: number; text: string}> = ({n, text}) => (
  <div style={{position: 'absolute', left: 0, width: W, top: 1770, display: 'flex', justifyContent: 'center'}}>
    <div style={{padding: '16px 34px', borderRadius: 60, background: 'rgba(12,11,10,0.86)', border: '3px solid rgba(244,238,225,0.35)', fontFamily: MONO, fontWeight: 700, fontSize: 38, letterSpacing: '0.05em', color: PAPER}}>
      <span style={{color: YELLOW}}>{n}/10</span> · {text}
    </div>
  </div>
);

/* ---------- 1. Paper cutout person ---------- */

const CutoutPerson: React.FC = () => {
  const frame = useCurrentFrame();
  const up = useSpring(8, {damping: 12, stiffness: 110, mass: 0.9});
  const arm = useSpring(42, {damping: 9, stiffness: 120, mass: 0.8});
  const tag = useSpring(66, {damping: 8, stiffness: 190, mass: 0.6});
  // Moved "on twos and threes", as a paper puppet is: it holds a pose for a few frames, then jumps.
  const step = Math.floor(frame / 3);
  const wobble = (rnd(step) - 0.5) * 2.2;
  const armAngle = 18 - 183 * arm + (arm > 0.9 ? Math.sin(frame / 3.2) * 7 : 0);
  const talk = frame > 50 ? Math.abs(Math.sin(frame / 2.3)) : 0;
  const cut = {stroke: PAPER, strokeWidth: 22, strokeLinejoin: 'round' as const, paintOrder: 'stroke' as const};
  return (
    <AbsoluteFill>
      <ArchiveBackdrop brand={archiveBrand} />
      <Print shot={EVIDENCE.crap} w={760} style={{left: 146, top: 150, transform: 'rotate(-1.6deg)'}} pin />
      <svg width={864} height={1040} viewBox="0 0 1080 1300" style={{position: 'absolute', left: 60, top: 590, overflow: 'visible', transform: `translateY(${(1 - up) * 1100}px) rotate(${wobble}deg)`, transformOrigin: '50% 100%', filter: 'drop-shadow(0 26px 30px rgba(0,0,0,0.6))'}}>
        {/* body */}
        <path d="M250 1300 L300 640 Q540 500 780 640 L830 1300 Z" fill="#27344E" {...cut} />
        <path d="M470 560 L540 760 L610 560 Z" fill={PAPER} stroke={PAPER} strokeWidth={6} />
        <path d="M520 600 L560 600 L575 780 L540 830 L505 780 Z" fill={RED} />
        {/* head */}
        <g transform={`rotate(${wobble * 1.5 + (arm > 0.5 ? -5 : 0)} 540 560)`}>
          <ellipse cx={540} cy={360} rx={165} ry={200} fill="#E8B88E" {...cut} />
          <path d="M378 330 Q370 130 540 140 Q720 130 704 340 Q650 230 540 236 Q430 230 378 330 Z" fill="#4A3526" />
          <ellipse cx={478} cy={360} rx={16} ry={arm > 0.5 ? 22 : 16} fill={INK} />
          <ellipse cx={604} cy={360} rx={16} ry={arm > 0.5 ? 22 : 16} fill={INK} />
          <path d="M440 310 Q478 286 512 308 M570 308 Q604 286 640 310" stroke={INK} strokeWidth={9} fill="none" strokeLinecap="round" />
          <ellipse cx={540} cy={462} rx={44} ry={8 + talk * 30} fill="#7A1F14" />
        </g>
        {/* the arm, hinged at the shoulder, holding the decanter */}
        <g transform={`translate(770 680) rotate(${armAngle})`}>
          <rect x={-48} y={-20} width={96} height={360} rx={48} fill="#27344E" {...cut} />
          <g transform="translate(0 360)">
            <rect x={-22} y={292} width={44} height={44} rx={10} fill="#8A5A3C" stroke={PAPER} strokeWidth={12} paintOrder="stroke" />
            <path d="M-66 50 Q-66 30 -46 30 L46 30 Q66 30 66 50 L66 190 L26 250 L26 300 L-26 300 L-26 250 L-66 190 Z" fill="#9FD3D9" stroke={PAPER} strokeWidth={16} strokeLinejoin="round" paintOrder="stroke" />
            <rect x={-56} y={46} width={112} height={110} fill="#B8792B" opacity={0.85} />
            <circle cx={0} cy={0} r={52} fill="#E8B88E" {...cut} />
          </g>
        </g>
        {/* podium */}
        <path d="M170 1300 L210 980 L690 980 L730 1300 Z" fill="#7A4F33" {...cut} />
        <rect x={190} y={950} width={520} height={46} rx={10} fill="#5E3B25" {...cut} />
        <path d="M450 950 L450 830" stroke={INK} strokeWidth={10} />
        <circle cx={450} cy={815} r={24} fill={INK} stroke={PAPER} strokeWidth={10} />
      </svg>
      <div style={{position: 'absolute', left: 70, top: 560, padding: '18px 34px 14px', background: PAPER, boxShadow: '0 14px 30px rgba(0,0,0,0.5)', fontFamily: SERIF, fontWeight: 700, fontSize: 92, color: RED, transform: `rotate(-6deg) scale(${tag})`, transformOrigin: '90% 100%', opacity: tag > 0.02 ? 1 : 0}}>
        “total crap”
      </div>
      <div style={{position: 'absolute', left: 0, width: W, top: 1668, textAlign: 'center', fontFamily: MONO, fontWeight: 700, fontSize: 34, letterSpacing: '0.06em', color: 'rgba(244,238,225,0.8)', opacity: interpolate(frame, [20, 30], [0, 1], clamp)}}>GERALD RATNER · LONDON · 23 APRIL 1991</div>
      <Chip n={1} text="PAPER CUTOUT PERSON" />
    </AbsoluteFill>
  );
};

/* ---------- 2. The chart that draws itself ---------- */

const CHART: [number, number][] = [
  [0, 470], [60, 440], [120, 452], [180, 400], [240, 372], [300, 384], [360, 318], [420, 286], [480, 240], [540, 196], [580, 150], [610, 132],
  [628, 420], [660, 520], [700, 548], [760, 566], [820, 578],
];
const CLIFF = 11;
const lengths = CHART.map((p, i) => (i ? Math.hypot(p[0] - CHART[i - 1][0], p[1] - CHART[i - 1][1]) : 0));
const total = lengths.reduce((a, b) => a + b, 0);
export const upTo = (share: number) => {
  let left = share * total;
  const pts: [number, number][] = [CHART[0]];
  for (let i = 1; i < CHART.length; i++) {
    if (left >= lengths[i]) {
      pts.push(CHART[i]);
      left -= lengths[i];
    } else {
      const t = left / lengths[i];
      pts.push([CHART[i - 1][0] + (CHART[i][0] - CHART[i - 1][0]) * t, CHART[i - 1][1] + (CHART[i][1] - CHART[i - 1][1]) * t]);
      break;
    }
  }
  return pts;
};
export const riseShare = lengths.slice(0, CLIFF + 1).reduce((a, b) => a + b, 0) / total;

const DrawnChart: React.FC = () => {
  const frame = useCurrentFrame();
  const land = useSpring(0);
  const share = frame < 74 ? interpolate(frame, [12, 68], [0, riseShare], {...clamp, easing: Easing.inOut(Easing.quad)}) : interpolate(frame, [76, 90], [riseShare, 1], {...clamp, easing: Easing.in(Easing.cubic)});
  const pts = upTo(share);
  const tip = pts[pts.length - 1];
  const shake = frame >= 88 && frame < 102 ? (rnd(frame) - 0.5) * 34 * (1 - (frame - 88) / 14) : 0;
  const stamp = interpolate(frame, [94, 99], [0, 1], clamp);
  return (
    <AbsoluteFill>
      <ArchiveBackdrop brand={archiveBrand} />
      <div style={{position: 'absolute', left: 80, top: 330, width: 920, height: 1080, background: PAPER, boxShadow: '0 26px 60px rgba(0,0,0,0.6)', backgroundImage: 'linear-gradient(rgba(27,26,23,0.1) 2px, transparent 2px), linear-gradient(90deg, rgba(27,26,23,0.1) 2px, transparent 2px)', backgroundSize: '46px 46px', transform: `translate(${shake}px, ${(1 - land) * -80 + shake * 0.6}px) rotate(${1.2 + shake * 0.05}deg)`, opacity: Math.min(1, land * 2)}}>
        <div style={{position: 'absolute', left: 50, top: 40, fontFamily: MONO, fontWeight: 700, fontSize: 34, letterSpacing: '0.05em', color: INK}}>RATNERS GROUP · MARKET VALUE</div>
        <svg width={820} height={640} viewBox="0 0 820 640" style={{position: 'absolute', left: 50, top: 170, overflow: 'visible'}}>
          <path d="M0 0 V620 H820" fill="none" stroke={INK} strokeWidth={6} />
          <polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke={RED} strokeWidth={13} strokeLinecap="round" strokeLinejoin="round" />
          <circle cx={tip[0]} cy={tip[1]} r={17} fill={RED} opacity={share > 0 && share < 1 ? 1 : 0} />
          <g opacity={interpolate(frame, [66, 72], [0, 1], clamp)}>
            <path d="M470 60 Q540 50 596 112" fill="none" stroke={INK} strokeWidth={6} strokeLinecap="round" />
            <path d="M596 112 L566 104 M596 112 L592 80" stroke={INK} strokeWidth={6} strokeLinecap="round" />
            <text x={250} y={74} fontFamily={HAND} fontSize={50} fill={INK}>the speech</text>
          </g>
        </svg>
        <div style={{position: 'absolute', left: 0, right: 0, top: 850, textAlign: 'center', fontFamily: SERIF, fontWeight: 700, fontSize: 110, lineHeight: 1, whiteSpace: 'nowrap', color: RED, opacity: stamp, transform: `rotate(-4deg) scale(${2.4 - 1.4 * stamp})`}}>−£500 million</div>
        <div style={{position: 'absolute', left: '40%', top: -26, width: 170, height: 52, background: 'rgba(232,217,160,0.82)', transform: 'rotate(2deg)'}} />
      </div>
      <Chip n={2} text="CHART THAT DRAWS ITSELF" />
    </AbsoluteFill>
  );
};

/* ---------- 3. Red string board ---------- */

const StringBoard: React.FC = () => {
  const frame = useCurrentFrame();
  const cards = [
    {shot: EVIDENCE.sandwich, w: 400, x: 60, y: 190, r: -4, at: 0},
    {shot: EVIDENCE.crap, w: 470, x: 560, y: 420, r: 3, at: 14},
    {shot: EVIDENCE.paper, w: 450, x: 70, y: 830, r: 2.5, at: 30},
  ];
  const pin = (c: {x: number; y: number; w: number}) => [c.x + c.w / 2 + 14, c.y - 6];
  const last = {x: 520, y: 1210, w: 480};
  const pins = [...cards.map(pin), pin(last)];
  const strings: [number, number, number][] = [[0, 1, 20], [1, 2, 36], [2, 3, 60], [0, 3, 68], [1, 3, 76]];
  const {fps} = useVideoConfig();
  const pop = (at: number) => spring({frame: frame - at, fps, config: {damping: 11, stiffness: 170, mass: 0.6}});
  const final = pop(52);
  return (
    <AbsoluteFill>
      <ArchiveBackdrop brand={archiveBrand} />
      {cards.map((c, i) => {
        const p = pop(c.at);
        return <Print key={i} shot={c.shot} w={c.w} pin style={{left: c.x, top: c.y, transform: `rotate(${c.r}deg) scale(${0.6 + 0.4 * p})`, opacity: Math.min(1, p * 3)}} />;
      })}
      <div style={{position: 'absolute', left: last.x, top: last.y, width: last.w, padding: '34px 20px 30px', background: PAPER, textAlign: 'center', boxShadow: '0 22px 50px rgba(0,0,0,0.55)', transform: `rotate(-3deg) scale(${0.5 + 0.5 * final})`, opacity: Math.min(1, final * 3)}}>
        <div style={{fontFamily: SERIF, fontWeight: 700, fontSize: 120, lineHeight: 1, color: RED}}>£500M</div>
        <div style={{fontFamily: MONO, fontWeight: 700, fontSize: 38, letterSpacing: '0.08em', color: INK, marginTop: 12}}>WIPED OFF</div>
        <Pin style={{left: '50%', marginLeft: -22, top: -30}} />
      </div>
      <svg width={W} height={H} style={{position: 'absolute', left: 0, top: 0, filter: 'drop-shadow(0 8px 6px rgba(0,0,0,0.5))'}}>
        {strings.map(([a, b, at], i) => {
          const [x1, y1] = pins[a];
          const [x2, y2] = pins[b];
          const drawn = interpolate(frame, [at, at + 10], [0, 1], {...clamp, easing: Easing.out(Easing.cubic)});
          // The string is thrown slack and pulled tight, with a twang as it catches.
          const sag = 90 * (1 - drawn) + 26 + (drawn >= 1 ? Math.sin((frame - at - 10) * 1.4) * 14 * Math.exp(-(frame - at - 10) / 6) : 0);
          return <path key={i} d={`M ${x1} ${y1} Q ${(x1 + x2) / 2} ${(y1 + y2) / 2 + sag} ${x2} ${y2}`} fill="none" stroke="#D2311F" strokeWidth={7} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - drawn} opacity={drawn > 0 ? 1 : 0} />;
        })}
      </svg>
      <Chip n={3} text="RED STRING BOARD" />
    </AbsoluteFill>
  );
};

/* ---------- 4. A map with a moving route ---------- */

const RouteMap: React.FC = () => {
  const frame = useCurrentFrame();
  const open = useSpring(0, {damping: 14, stiffness: 120, mass: 0.8});
  const pinDrop = useSpring(84, {damping: 9, stiffness: 200, mass: 0.6});
  const from = [730, 330];
  const to = [215, 520];
  const ctrl = [480, 110];
  const at = (t: number) => [(1 - t) ** 2 * from[0] + 2 * (1 - t) * t * ctrl[0] + t * t * to[0], (1 - t) ** 2 * from[1] + 2 * (1 - t) * t * ctrl[1] + t * t * to[1]];
  const p = interpolate(frame, [24, 82], [0, 1], {...clamp, easing: ease});
  const dots = Array.from({length: 34}, (_, i) => i / 33).filter((t) => t <= p);
  const tip = at(p);
  const ahead = at(Math.min(1, p + 0.02));
  const heading = (Math.atan2(ahead[1] - tip[1], ahead[0] - tip[0]) * 180) / Math.PI;
  const tag: React.CSSProperties = {position: 'absolute', padding: '10px 18px 8px', background: PAPER, border: `4px solid ${INK}`, fontFamily: MONO, fontWeight: 700, fontSize: 30, letterSpacing: '0.04em', color: INK, boxShadow: '0 8px 16px rgba(0,0,0,0.35)', whiteSpace: 'nowrap'};
  return (
    <AbsoluteFill>
      <ArchiveBackdrop brand={archiveBrand} />
      <div style={{position: 'absolute', left: 60, top: 380, width: 960, height: 1000, background: '#DCE7E4', boxShadow: '0 26px 60px rgba(0,0,0,0.6)', transformOrigin: '50% 0%', transform: `rotate(-1.5deg) scaleY(${0.1 + 0.9 * open})`, overflow: 'hidden', border: `14px solid ${PAPER}`}}>
        <svg width={960} height={1000} viewBox="0 0 960 1000" style={{position: 'absolute', left: 0, top: 0}}>
          {/* North America, Greenland, Europe and Africa, cut roughly from green paper */}
          <path d="M-20 160 L70 120 L150 150 L240 110 L330 170 L360 260 L310 330 L330 400 L270 470 L250 560 L200 600 L210 680 L150 640 L90 700 L40 660 L-20 690 Z" fill="#B7C79B" stroke="#7E8F63" strokeWidth={5} strokeLinejoin="round" />
          <path d="M380 40 L470 20 L520 70 L480 150 L410 130 Z" fill="#C9D5B4" stroke="#7E8F63" strokeWidth={5} strokeLinejoin="round" />
          <path d="M690 250 L730 230 L760 270 L748 330 L770 350 L720 372 L700 330 Z" fill="#B7C79B" stroke="#7E8F63" strokeWidth={5} strokeLinejoin="round" />
          <path d="M780 300 L850 240 L980 220 L980 520 L900 500 L850 540 L790 470 L820 400 Z" fill="#B7C79B" stroke="#7E8F63" strokeWidth={5} strokeLinejoin="round" />
          <path d="M800 600 L980 570 L980 1000 L860 1000 L790 800 Z" fill="#C9D5B4" stroke="#7E8F63" strokeWidth={5} strokeLinejoin="round" />
          {/* fold lines */}
          <path d="M320 0 V1000 M640 0 V1000 M0 500 H960" stroke="rgba(27,26,23,0.14)" strokeWidth={4} />
          <text x={390} y={640} fontFamily={SERIF} fontStyle="italic" fontSize={46} fill="rgba(27,26,23,0.4)">Atlantic Ocean</text>
          {dots.map((t, i) => {
            const [x, y] = at(t);
            return <circle key={i} cx={x} cy={y} r={7} fill={RED} />;
          })}
          <circle cx={from[0]} cy={from[1]} r={15} fill={INK} />
          <g transform={`translate(${tip[0]} ${tip[1]}) rotate(${heading})`} opacity={p > 0 && p < 1 ? 1 : 0}>
            <path d="M34 0 L-22 -22 L-10 0 L-22 22 Z" fill={INK} />
          </g>
        </svg>
        <div style={{...tag, left: 520, top: 380, opacity: interpolate(frame, [10, 16], [0, 1], clamp)}}>LONDON · THE SPEECH</div>
        <div style={{...tag, left: 60, top: 590, background: YELLOW, opacity: interpolate(frame, [90, 96], [0, 1], clamp)}}>KAY JEWELERS · NEARLY 500 STORES</div>
        <Pin style={{left: to[0] - 22, top: to[1] - 40 - (1 - pinDrop) * 500, opacity: frame >= 84 ? 1 : 0}} />
      </div>
      <Chip n={4} text="MAP WITH A MOVING ROUTE" />
    </AbsoluteFill>
  );
};

/* ---------- 5. Objects that land ---------- */

const Shops: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const cols = 5;
  const rows = 5;
  const cell = 196;
  const order = Array.from({length: cols * rows}, (_, i) => i).sort((a, b) => rnd(a + 3) - rnd(b + 3));
  const when = (i: number) => 22 + order.indexOf(i) * 2.6;
  const closed = order.filter((_, k) => frame >= 22 + k * 2.6 + 4).length;
  const count = Math.round((330 * closed) / (cols * rows));
  return (
    <AbsoluteFill>
      <ArchiveBackdrop brand={archiveBrand} />
      <div style={{position: 'absolute', left: 0, width: W, top: 150, textAlign: 'center', fontFamily: SERIF, fontWeight: 700, fontSize: 250, lineHeight: 1, color: count ? RED : PAPER, fontVariantNumeric: 'tabular-nums'}}>{count}</div>
      <div style={{position: 'absolute', left: 0, width: W, top: 420, textAlign: 'center', fontFamily: MONO, fontWeight: 700, fontSize: 44, letterSpacing: '0.06em', color: PAPER}}>STORES TO CLOSE · AUGUST 1992</div>
      {Array.from({length: cols * rows}, (_, i) => {
        const x = 50 + (i % cols) * cell;
        const y = 560 + Math.floor(i / cols) * 226;
        const swing = spring({frame: frame - when(i), fps, config: {damping: 6, stiffness: 160, mass: 0.5}});
        const shown = frame >= when(i);
        return (
          <div key={i} style={{position: 'absolute', left: x, top: y, width: 176, height: 196, transform: `rotate(${(rnd(i) - 0.5) * 5}deg)`}}>
            <div style={{position: 'absolute', inset: 0, background: PAPER, boxShadow: '0 10px 22px rgba(0,0,0,0.5)', filter: shown ? 'brightness(0.62)' : undefined}}>
              <div style={{height: 50, backgroundImage: `repeating-linear-gradient(90deg, ${RED} 0 22px, ${PAPER} 22px 44px)`, borderBottom: `5px solid ${INK}`}} />
              <div style={{position: 'absolute', left: 16, top: 70, width: 82, height: 80, background: '#BFD9DE', border: `5px solid ${INK}`}} />
              <div style={{position: 'absolute', right: 16, top: 70, width: 46, height: 126, background: '#8A5A3C', border: `5px solid ${INK}`, borderBottom: 'none'}} />
            </div>
            <div style={{position: 'absolute', left: 8, top: 78, width: 160, padding: '8px 0 6px', background: RED, border: `5px solid ${PAPER}`, textAlign: 'center', fontFamily: MONO, fontWeight: 700, fontSize: 32, letterSpacing: '0.04em', color: PAPER, transformOrigin: '50% -40px', transform: `rotate(${(1 - swing) * -70 + (rnd(i + 9) - 0.5) * 10}deg)`, opacity: shown ? 1 : 0, boxShadow: '0 6px 12px rgba(0,0,0,0.45)'}}>CLOSED</div>
          </div>
        );
      })}
      <Chip n={5} text="OBJECTS THAT LAND" />
    </AbsoluteFill>
  );
};

/* ---------- 6. Marker doodles over the take ---------- */

/** Redrawn every few frames with a different wobble, the way a hand-drawn line "boils". */
export const Boil: React.FC<{id: string}> = ({id}) => {
  const frame = useCurrentFrame();
  return (
    <filter id={id} x="-10%" y="-10%" width="120%" height="120%">
      <feTurbulence type="fractalNoise" baseFrequency={0.018} numOctaves={2} seed={Math.floor(frame / 4)} result="n" />
      <feDisplacementMap in="SourceGraphic" in2="n" scale={13} />
    </filter>
  );
};

export const draw = (frame: number, from: number, to: number) => {
  const p = interpolate(frame, [from, to], [0, 1], {...clamp, easing: Easing.out(Easing.quad)});
  return {pathLength: 1, strokeDasharray: 1, strokeDashoffset: 1 - p, opacity: p > 0 ? 1 : 0};
};

const Doodles: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const pop = (at: number) => spring({frame: frame - at, fps, config: {damping: 7, stiffness: 220, mass: 0.5}});
  const line = {fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const};
  const word = (text: string, x: number, y: number, size: number, at: number, fill = '#fff', rotate = 0) => (
    <text x={x} y={y} fontFamily={HAND} fontSize={size} fill={fill} stroke="#000" strokeWidth={16} paintOrder="stroke" strokeLinejoin="round" transform={`rotate(${rotate} ${x} ${y}) translate(${x} ${y}) scale(${pop(at)}) translate(${-x} ${-y})`} opacity={frame >= at ? 1 : 0}>
      {text}
    </text>
  );
  return (
    <AbsoluteFill style={{background: '#000'}}>
      <Video src={staticFile('cut.mp4')} muted trimBefore={672} style={{position: 'absolute', left: 0, top: 0, width: W, height: H}} />
      <svg width={W} height={H} style={{position: 'absolute', left: 0, top: 0}}>
        <defs>
          <Boil id="boil" />
        </defs>
        <g filter="url(#boil)">
          {/* a loop round the head */}
          <path d="M330 420 C 300 180, 900 150, 930 520 C 950 860, 420 960, 320 640 C 290 520, 330 380, 420 300" stroke="#000" strokeWidth={26} {...line} {...draw(frame, 6, 22)} />
          <path d="M330 420 C 300 180, 900 150, 930 520 C 950 860, 420 960, 320 640 C 290 520, 330 380, 420 300" stroke={YELLOW} strokeWidth={13} {...line} {...draw(frame, 6, 22)} />
          {/* the crown */}
          <path d="M440 250 L420 90 L520 180 L610 50 L700 180 L800 90 L780 250 Z" stroke="#000" strokeWidth={26} {...line} {...draw(frame, 70, 86)} />
          <path d="M440 250 L420 90 L520 180 L610 50 L700 180 L800 90 L780 250 Z" stroke={YELLOW} strokeWidth={13} {...line} {...draw(frame, 70, 86)} />
          {/* the arrow */}
          <path d="M150 1230 C 110 1060, 170 930, 300 870" stroke="#000" strokeWidth={26} {...line} {...draw(frame, 28, 40)} />
          <path d="M150 1230 C 110 1060, 170 930, 300 870" stroke="#fff" strokeWidth={13} {...line} {...draw(frame, 28, 40)} />
          <path d="M300 870 L214 876 M300 870 L270 950" stroke="#000" strokeWidth={26} {...line} {...draw(frame, 40, 45)} />
          <path d="M300 870 L214 876 M300 870 L270 950" stroke="#fff" strokeWidth={13} {...line} {...draw(frame, 40, 45)} />
          {word('the boss', 60, 1330, 96, 42)}
          {word('?', 940, 360, 210, 48, YELLOW, 14)}
          {word('?!', 90, 430, 170, 56, '#fff', -16)}
          {word('?', 960, 880, 150, 64, YELLOW, 8)}
          {word('out loud?!', 300, 1560, 124, 96, '#fff', -3)}
          <path d="M290 1600 C 420 1630, 560 1580, 700 1612 S 860 1590, 900 1606" stroke="#000" strokeWidth={26} {...line} {...draw(frame, 104, 114)} />
          <path d="M290 1600 C 420 1630, 560 1580, 700 1612 S 860 1590, 900 1606" stroke={RED} strokeWidth={13} {...line} {...draw(frame, 104, 114)} />
        </g>
      </svg>
      <Chip n={6} text="MARKER DOODLES ON YOU" />
    </AbsoluteFill>
  );
};

/* ---------- 7. A recurring character ---------- */

const Mascot: React.FC = () => {
  const frame = useCurrentFrame();
  const print = useSpring(6);
  const peek = useSpring(22, {damping: 10, stiffness: 120, mass: 0.8});
  const gasp = useSpring(78, {damping: 6, stiffness: 240, mass: 0.5});
  const point = interpolate(frame, [44, 54], [0, 1], {...clamp, easing: Easing.out(Easing.back(2))});
  const blink = (frame >= 62 && frame < 65) || (frame >= 108 && frame < 111) ? 0.1 : 1;
  const bob = Math.sin(frame / 7) * 14;
  const eye = 1 + 0.3 * gasp;
  const sticker = {stroke: PAPER, strokeWidth: 20, strokeLinejoin: 'round' as const, paintOrder: 'stroke' as const};
  return (
    <AbsoluteFill style={{background: '#000'}}>
      <Video src={staticFile('cut.mp4')} muted trimBefore={1092} style={{position: 'absolute', left: 0, top: 0, width: W, height: H}} />
      <Print shot={EVIDENCE.paper} w={500} style={{left: 40, top: 130, transform: `rotate(-3deg) translateY(${(1 - print) * -500}px)`}} pin />
      <svg width={620} height={760} viewBox="-310 -300 620 760" style={{position: 'absolute', left: 500 + (1 - peek) * 700, top: 620 + bob - gasp * 60, overflow: 'visible', transform: `rotate(${-8 + (1 - peek) * 30}deg)`, filter: 'drop-shadow(0 20px 24px rgba(0,0,0,0.6))'}}>
        {/* the pointing arm */}
        <g transform={`rotate(${-150 + (1 - point) * 110})`} opacity={point > 0 ? 1 : 0}>
          <path d="M0 0 L250 0" stroke={PAPER} strokeWidth={46} strokeLinecap="round" />
          <path d="M0 0 L250 0" stroke={INK} strokeWidth={22} strokeLinecap="round" />
          <circle cx={262} cy={0} r={40} fill="#fff" stroke={INK} strokeWidth={10} />
          <path d="M290 -8 L352 -8" stroke={INK} strokeWidth={26} strokeLinecap="round" />
          <path d="M290 -8 L352 -8" stroke="#fff" strokeWidth={12} strokeLinecap="round" />
        </g>
        {/* handle and lens */}
        <path d="M110 130 L250 400" stroke={PAPER} strokeWidth={92} strokeLinecap="round" />
        <path d="M110 130 L250 400" stroke="#8A5A3C" strokeWidth={56} strokeLinecap="round" />
        <circle cx={0} cy={0} r={190} fill="#CFE8EE" {...sticker} />
        <circle cx={0} cy={0} r={190} fill="none" stroke="#2B2420" strokeWidth={34} />
        <path d="M-120 -80 Q-70 -150 10 -150" fill="none" stroke="#fff" strokeWidth={16} strokeLinecap="round" opacity={0.8} />
        {/* the face, looking over at the evidence */}
        <g transform={`scale(${eye})`}>
          <ellipse cx={-62} cy={-18} rx={40} ry={54 * blink} fill="#fff" stroke={INK} strokeWidth={9} />
          <ellipse cx={52} cy={-18} rx={40} ry={54 * blink} fill="#fff" stroke={INK} strokeWidth={9} />
          <circle cx={-76} cy={-28} r={blink < 1 ? 0 : 18} fill={INK} />
          <circle cx={38} cy={-28} r={blink < 1 ? 0 : 18} fill={INK} />
          <path d={`M-104 ${-92 - gasp * 22} Q-64 ${-120 - gasp * 22} -24 ${-96 - gasp * 22} M14 ${-96 - gasp * 22} Q52 ${-120 - gasp * 22} 92 ${-92 - gasp * 22}`} fill="none" stroke={INK} strokeWidth={11} strokeLinecap="round" />
        </g>
        <ellipse cx={-6} cy={86} rx={22 + gasp * 14} ry={10 + gasp * 34} fill="#7A1F14" stroke={INK} strokeWidth={8} />
      </svg>
      <div style={{position: 'absolute', left: 560, top: 380, fontFamily: HAND, fontSize: 200, color: YELLOW, WebkitTextStroke: '16px #000', paintOrder: 'stroke fill', transform: `rotate(12deg) scale(${gasp})`, opacity: frame >= 78 ? 1 : 0}}>!!</div>
      <Chip n={7} text="A RECURRING CHARACTER" />
    </AbsoluteFill>
  );
};

/* ---------- 8. The case folder ---------- */

const Folder: React.FC = () => {
  const frame = useCurrentFrame();
  const land = useSpring(0, {damping: 12, stiffness: 140, mass: 0.8});
  const open = interpolate(frame, [22, 46], [0, 1], {...clamp, easing: ease});
  const out = interpolate(frame, [48, 78], [0, 1], {...clamp, easing: Easing.out(Easing.cubic)});
  const manila = '#D8B676';
  const panel: React.CSSProperties = {position: 'absolute', left: 0, top: 0, width: 860, height: 1080, borderRadius: '10px 26px 26px 10px'};
  return (
    <AbsoluteFill>
      <ArchiveBackdrop brand={archiveBrand} />
      <div style={{position: 'absolute', left: 150, top: 470, width: 860, height: 1080, transform: `rotate(-2deg) scale(${1.25 - 0.25 * land})`, opacity: Math.min(1, land * 2), perspective: 2600}}>
        <div style={{...panel, background: '#C9A562', boxShadow: '0 30px 70px rgba(0,0,0,0.65)'}} />
        <div style={{position: 'absolute', right: 40, top: -44, width: 260, height: 60, background: '#C9A562', borderRadius: '16px 16px 0 0'}} />
        <Print shot={EVIDENCE.sandwich} w={680} style={{left: 76, top: 250 - out * 560, transform: `rotate(${2 - out * 4}deg) scale(${1 + out * 0.22})`}} />
        {/* the cover, hinged on the spine */}
        <div style={{...panel, transformOrigin: '0% 50%', transform: `rotateY(${-open * 172}deg)`, transformStyle: 'preserve-3d'}}>
          <div style={{...panel, background: manila, backfaceVisibility: 'hidden', boxShadow: 'inset 0 0 0 4px rgba(27,26,23,0.12)'}}>
            <div style={{position: 'absolute', left: 90, top: 300, padding: '26px 40px', background: PAPER, border: `5px solid ${INK}`, fontFamily: MONO, fontWeight: 700, fontSize: 54, lineHeight: 1.3, color: INK}}>
              CASE FILE
              <br />
              RATNERS GROUP
              <br />
              LONDON, 1991
            </div>
            <div style={{position: 'absolute', left: 300, top: 700, padding: '10px 30px 6px', border: `9px solid ${RED}`, borderRadius: 12, fontFamily: MONO, fontWeight: 700, fontSize: 70, letterSpacing: '0.08em', color: RED, transform: 'rotate(-11deg)', opacity: 0.9}}>ON RECORD</div>
          </div>
          <div style={{...panel, background: '#BF9B58', transform: 'rotateY(180deg)', backfaceVisibility: 'hidden', borderRadius: '26px 10px 10px 26px'}} />
        </div>
      </div>
      <Chip n={8} text="THE CASE FOLDER OPENS" />
    </AbsoluteFill>
  );
};

/* ---------- 9. The tear ---------- */

const zig = Array.from({length: 13}, (_, i) => [50 + (i % 2 ? 3.4 : -3.4) + (rnd(i + 40) - 0.5) * 3, (i / 12) * 100]);
const leftClip = `polygon(0% 0%, ${zig.map(([x, y]) => `${x}% ${y}%`).join(', ')}, 0% 100%)`;
const rightClip = `polygon(100% 0%, ${zig.map(([x, y]) => `${x}% ${y}%`).join(', ')}, 100% 100%)`;

const Ledger: React.FC<{value: string; label: string; color: string; style?: React.CSSProperties}> = ({value, label, color, style}) => (
  <div style={{position: 'absolute', left: 90, top: 560, width: 900, height: 640, background: PAPER, backgroundImage: 'repeating-linear-gradient(to bottom, transparent 0 62px, rgba(27,26,23,0.11) 62px 64px)', textAlign: 'center', ...style}}>
    <div style={{position: 'absolute', left: 70, top: 0, bottom: 0, width: 4, background: 'rgba(200,50,31,0.4)'}} />
    <div style={{marginTop: 130, fontFamily: SERIF, fontWeight: 700, fontSize: 176, lineHeight: 1, whiteSpace: 'nowrap', color, letterSpacing: '-0.02em'}}>{value}</div>
    <div style={{height: 5, background: INK, margin: '36px auto 30px', width: 540}} />
    <div style={{fontFamily: MONO, fontWeight: 700, fontSize: 48, letterSpacing: '0.05em', color: INK}}>{label}</div>
  </div>
);

const Tear: React.FC = () => {
  const frame = useCurrentFrame();
  const land = useSpring(0);
  const strain = frame >= 40 && frame < 54 ? (rnd(frame) - 0.5) * 16 * ((frame - 40) / 14) : 0;
  const rip = interpolate(frame, [54, 84], [0, 1], {...clamp, easing: Easing.out(Easing.cubic)});
  const under = interpolate(frame, [54, 70], [0.55, 1], clamp);
  const half = (side: -1 | 1): React.CSSProperties => ({
    clipPath: side < 0 ? leftClip : rightClip,
    transformOrigin: side < 0 ? '20% 100%' : '80% 100%',
    transform: `translate(${side * rip * 330 + strain}px, ${rip * rip * 520}px) rotate(${side * rip * 24}deg)`,
    filter: 'drop-shadow(0 20px 30px rgba(0,0,0,0.55))',
  });
  return (
    <AbsoluteFill>
      <ArchiveBackdrop brand={archiveBrand} />
      <div style={{position: 'absolute', inset: 0, transform: `translateY(${(1 - land) * -70}px)`, opacity: Math.min(1, land * 2)}}>
        <Ledger value="−£122.3M" label="LOSS · THE YEAR AFTER" color={RED} style={{filter: `brightness(${under})`, boxShadow: '0 24px 60px rgba(0,0,0,0.55)', transform: `scale(${0.96 + 0.04 * rip})`}} />
        <Ledger value="£112.1M" label="PROFIT · THE YEAR BEFORE" color={INK} style={half(-1)} />
        <Ledger value="£112.1M" label="PROFIT · THE YEAR BEFORE" color={INK} style={half(1)} />
      </div>
      <Chip n={9} text="THE DOCUMENT TEARS" />
    </AbsoluteFill>
  );
};

/* ---------- 10. One long desk ---------- */

const LongDesk: React.FC = () => {
  const frame = useCurrentFrame();
  const stops = [0, 1, 2, 3];
  const keys = [0, 22, 40, 58, 76, 94, 112];
  const cam = interpolate(frame, keys, [0, 0, 1, 1, 2, 2, 3], {...clamp, easing: ease});
  const speed = Math.abs(cam - interpolate(frame - 1, keys, [0, 0, 1, 1, 2, 2, 3], {...clamp, easing: ease}));
  const drift = 1.03 + 0.025 * Math.sin(frame / 20) - speed * 1.1;
  const cards: {shot: Shot; w: number; y: number; r: number}[] = [
    {shot: EVIDENCE.sandwich, w: 800, y: 420, r: -3},
    {shot: EVIDENCE.crap, w: 900, y: 640, r: 2},
    {shot: EVIDENCE.paper, w: 860, y: 480, r: -1.5},
    {shot: EVIDENCE.loss, w: 780, y: 400, r: 3},
  ];
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: archiveBrand.bg}}>
      <div style={{position: 'absolute', left: 0, top: 0, width: W * stops.length, height: H, transformOrigin: `${cam * W + W / 2}px 50%`, transform: `translateX(${-cam * W}px) scale(${drift}) rotate(${Math.sin(frame / 26) * 0.6}deg)`, filter: `blur(${Math.min(14, speed * 260)}px)`}}>
        <div style={{position: 'absolute', inset: 0, background: `linear-gradient(90deg, ${archiveBrand.bg} 0%, ${archiveBrand.bg2} 50%, ${archiveBrand.bg} 100%)`, backgroundSize: `${W}px 100%`}} />
        <div style={{position: 'absolute', inset: 0, backgroundImage: 'linear-gradient(rgba(244,238,225,0.045) 2px, transparent 2px), linear-gradient(90deg, rgba(244,238,225,0.045) 2px, transparent 2px)', backgroundSize: '90px 90px'}} />
        {/* things left lying between the prints */}
        <div style={{position: 'absolute', left: 930, top: 1300, width: 260, height: 260, borderRadius: '50%', border: '14px solid rgba(120,80,40,0.35)'}} />
        <div style={{position: 'absolute', left: 1990, top: 1380, width: 420, height: 26, borderRadius: 13, background: `linear-gradient(90deg, ${RED} 0 82%, #D9D2C2 82% 94%, ${INK} 94%)`, transform: 'rotate(-18deg)', boxShadow: '0 10px 14px rgba(0,0,0,0.5)'}} />
        <div style={{position: 'absolute', left: 3050, top: 1250, width: 300, height: 200, background: YELLOW, transform: 'rotate(7deg)', boxShadow: '0 12px 22px rgba(0,0,0,0.5)', fontFamily: HAND, fontSize: 54, color: INK, padding: '30px 26px', boxSizing: 'border-box'}}>who fired him?</div>
        {cards.map((c, i) => (
          <Print key={i} shot={c.shot} w={c.w} pin style={{left: i * W + (W - c.w) / 2 - 14, top: c.y, transform: `rotate(${c.r}deg)`}} />
        ))}
      </div>
      <Chip n={10} text="CAMERA GLIDES ALONG THE DESK" />
    </AbsoluteFill>
  );
};

const SCENES = [CutoutPerson, DrawnChart, StringBoard, RouteMap, Shops, Doodles, Mascot, Folder, Tear, LongDesk];
export const IDEAS_TOTAL = SCENES.length * IDEA_FRAMES;

export const Ideas: React.FC = () => (
  <AbsoluteFill style={{background: '#000'}}>
    {SCENES.map((S, i) => (
      <Sequence key={i} from={i * IDEA_FRAMES} durationInFrames={IDEA_FRAMES}>
        <S />
      </Sequence>
    ))}
  </AbsoluteFill>
);
