import React from 'react';
import {Video} from '@remotion/media';
import {AbsoluteFill, Composition, Easing, Img, interpolate, registerRoot, staticFile, useCurrentFrame} from 'remotion';
import {FLECKS, GRAIN, MOTTLE} from '../../src/blueprint/paper';

/**
 * A mock of one hook for the blueprint style, apart from the app. Four beats: the number is a wall behind the
 * speaker; it is struck and shrinks to a tenth of its size; the real page lands as proof; the camera rips back to the
 * whole sheet, every later card covered, and dives into the second. Then the mock skips to the end of the reel, where
 * the camera rides the line from the last card back up to the first frame, so the reel plays round.
 */

const POSTER = '"Avenir Next Condensed", "Helvetica Neue", Arial, sans-serif';
const SWISS = '"Helvetica Neue", Helvetica, Arial, sans-serif';
const BLUE = '#112B63';
const DARK = '#081737';
const WHITE = '#F3F1EA';
const CORAL = '#FF8A7A';
const W = 1080;
const H = 1920;
const END = 210; // where the mock skips to the end of the reel
export const TOTAL = 270;
const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const out = {...clamp, easing: Easing.out(Easing.cubic)};
const glide = {...clamp, easing: Easing.bezier(0.45, 0, 0.15, 1)};
const ip = (f: number, a: number, b: number, from = 0, to = 1, how: object = clamp) => interpolate(f, [a, b], [from, to], how);
const rnd = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const snap = (f: number, at: number, from = 1.09): React.CSSProperties => (f < at ? {opacity: 0} : {opacity: 1, transform: `scale(${ip(f, at, at + 5, from, 1, out)})`});
const poster = (size: number, color = WHITE): React.CSSProperties => ({fontFamily: POSTER, fontWeight: 900, fontSize: size, lineHeight: 0.92, letterSpacing: '-0.03em', whiteSpace: 'nowrap', color});
const small: React.CSSProperties = {fontFamily: SWISS, fontWeight: 700, fontSize: 30, letterSpacing: '0.1em', textTransform: 'uppercase', whiteSpace: 'nowrap', color: WHITE};
const Label: React.FC<{left: string; right?: string}> = ({left, right}) => (
  <div style={{...small, display: 'flex', justifyContent: 'space-between', paddingBottom: 14, borderBottom: `3px solid ${WHITE}`}}>
    <span>{left}</span>
    <span>{right}</span>
  </div>
);

// The sheet: six cards, three across, the second row read right to left, so the last sits under the first.
const CELLS: [number, number][] = [[0, 0], [2000, 0], [4000, 0], [4000, 2400], [2000, 2400], [0, 2400]];
const MAP = {x: 2540, y: 4546, z: 0.197};

const Paper: React.FC = () => {
  const grid = 'linear-gradient(rgba(255,255,255,.11) 2px, transparent 2px), linear-gradient(90deg, rgba(255,255,255,.11) 2px, transparent 2px), linear-gradient(rgba(255,255,255,.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.04) 1px, transparent 1px)';
  return <div style={{position: 'absolute', left: -6000, top: -5000, width: 17000, height: 18000, backgroundColor: BLUE, backgroundImage: `${FLECKS}, ${MOTTLE}, ${grid}`, backgroundSize: 'auto, auto, 240px 240px, 240px 240px, 48px 48px, 48px 48px', backgroundPosition: '0 0, 0 0, 60px 60px, 60px 60px, 60px 60px, 60px 60px'}} />;
};

const Page: React.FC<{f: number; marks: number; style?: React.CSSProperties}> = ({f, marks, style}) => (
  <div style={{position: 'relative', width: 960, height: 587, outline: `3px solid ${WHITE}`, boxShadow: '0 24px 60px rgba(4,12,40,.5)', ...style}}>
    <Img src={staticFile('auto-1.png')} style={{width: 960, height: 587, display: 'block'}} />
    {[[0.431, 0.5, 0.514, 0.125], [0.067, 0.625, 0.307, 0.125]].map((m, i) => (
      <div key={i} style={{position: 'absolute', left: m[0] * 960, top: m[1] * 587, width: m[2] * 960 * ip(f, marks + i * 7, marks + 9 + i * 7, 0, 1, out), height: m[3] * 587, background: CORAL, mixBlendMode: 'multiply'}} />
    ))}
  </div>
);

/** The first card, which is the hook: the wall of type, the strike, the tenth, the proof. `f` past the hook's end leaves it as it began. */
const Hook: React.FC<{f: number}> = ({f}) => {
  const struck = ip(f, 36, 39);
  const fall = ip(f, 62, 74, 0, 1, out);
  const s = 1 - (1 - 0.316) * fall;
  const value = 44.6 + (4.48 - 44.6) * fall;
  // How it gets there: the figure is stamped onto the sheet from far too close, and its unit is thrown in from the side.
  const stamp = ip(f, 0, 6, 0, 1, {...clamp, easing: Easing.out(Easing.exp)});
  const thrown = ip(f, 4, 12, 0, 1, {...clamp, easing: Easing.out(Easing.back(1.6))});
  return (
    <div style={{position: 'absolute', left: 0, top: 0, width: W, height: H}}>
      <div style={{position: 'absolute', left: 60, top: 96, width: 960, clipPath: `inset(0 ${(1 - ip(f, 8, 18, 0, 1, out)) * 100}% 0 0)`}}>
        <Label left={fall > 0.5 ? 'What Verizon paid' : "Microsoft's offer for Yahoo"} right={fall > 0.5 ? '2017' : 'Feb 2008'} />
      </div>
      {/* Where the offer stood, left behind as a ghost when it shrinks. */}
      {fall > 0 ? (
        <div style={{position: 'absolute', left: 48, top: 178, opacity: 0.13}}>
          <div style={poster(410)}>$44.6</div>
          <div style={{...poster(292), marginTop: -6}}>BILLION</div>
          <div style={{position: 'absolute', left: -20, width: 1024, top: 170, height: 26, background: WHITE}} />
        </div>
      ) : null}
      <div style={{position: 'absolute', left: 48, top: 178, transformOrigin: '0 0', transform: `scale(${s})`}}>
        <div style={{...poster(410, fall > 0.5 ? CORAL : WHITE), fontVariantNumeric: 'tabular-nums', opacity: 1 - 0.45 * struck * (1 - fall), transformOrigin: '48% 55%', transform: `scale(${2.7 - 1.7 * stamp})`, filter: stamp < 1 ? `blur(${(12 * (1 - stamp)).toFixed(1)}px)` : undefined}}>${value.toFixed(fall >= 1 ? 2 : 1)}</div>
        <div style={{...poster(292, fall > 0.5 ? CORAL : WHITE), marginTop: -6, opacity: (f < 4 ? 0 : 1) * (1 - 0.45 * struck * (1 - fall)), transform: `translateX(${(-1150 * (1 - thrown)).toFixed(1)}px)`}}>BILLION</div>
        <div style={{position: 'absolute', left: -20, width: 1024, top: 170, height: 26, background: CORAL, transformOrigin: '0 50%', transform: `scaleX(${struck})`, opacity: 1 - fall}} />
      </div>
      <div style={{position: 'absolute', left: 400, top: 196, fontFamily: SWISS, fontWeight: 700, fontSize: 84, lineHeight: 1.02, letterSpacing: '-0.04em', color: WHITE, transformOrigin: '0 50%', ...snap(f, 76)}}>
        A tenth
        <br />
        of the offer.
      </div>
      <div style={{position: 'absolute', left: 60, top: 452, transformOrigin: '50% 40%', ...snap(f, 96, 1.22)}}>
        <Page f={f} marks={103} />
        <div style={{...small, fontSize: 24, marginTop: 14, opacity: 0.8}}>The Herald · 4 May 2008</div>
      </div>
    </div>
  );
};

/** A card still to come: covered, with its number, until the camera reaches it. The last one is the answer held back. */
const Cover: React.FC<{n: number; last?: boolean; lift: number}> = ({n, last, lift}) => (
  <div style={{position: 'absolute', left: 60, top: 108, width: 960, height: 1560, background: DARK, outline: `${last ? 10 : 4}px solid ${last ? CORAL : 'rgba(243,241,234,.55)'}`, clipPath: `inset(0 0 ${lift * 100}% 0)`, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
    <div style={poster(520, last ? CORAL : 'rgba(243,241,234,.5)')}>{last ? '?' : `0${n}`}</div>
  </div>
);

const Cards: React.FC<{f: number}> = ({f}) => {
  const ending = f >= END;
  return (
    <>
      {CELLS.map(([x, y], k) => (
        <div key={k} style={{position: 'absolute', left: x, top: y, width: W, height: H}}>
          {k === 0 && !ending ? <Hook f={f} /> : null}
          {k === 1 ? (
            <div style={{position: 'absolute', left: 60, top: 108, width: 960}}>
              <Label left="What the board wanted" right="Per share" />
              <div style={{...poster(520), marginTop: 26, transformOrigin: '0 60%', ...(ending ? {} : snap(f, 186))}}>$37</div>
              <div style={{fontFamily: SWISS, fontWeight: 700, fontSize: 76, letterSpacing: '-0.04em', color: CORAL, ...(ending ? {} : snap(f, 194))}}>Microsoft offered $33.</div>
            </div>
          ) : null}
          {k > 1 && k < 5 ? (
            <div style={{position: 'absolute', left: 60, top: 108, width: 960}}>
              <Label left={['', '', 'The Herald · 2008', 'Reuters · 2016', 'Verizon · 2017'][k]} right="Source" />
              <Page f={999} marks={0} style={{marginTop: 26}} />
            </div>
          ) : null}
          {k === 5 && ending ? (
            <div style={{position: 'absolute', left: 60, top: 420, width: 960}}>
              <div style={{...poster(300), textTransform: 'uppercase'}}>A tenth of</div>
              <div style={{...poster(300, CORAL), textTransform: 'uppercase'}}>the offer</div>
            </div>
          ) : null}
          {k > 0 && !ending ? <Cover n={k + 1} last={k === 5} lift={k === 1 ? ip(f, 172, 186, 0, 1, out) : 0} /> : null}
        </div>
      ))}
    </>
  );
};

// The thread through the story: pinned at the top corners of each card, hanging slack between them.
const PIN_L = (k: number): [number, number] => [CELLS[k][0] + 44, CELLS[k][1] + 50];
const PIN_R = (k: number): [number, number] => [CELLS[k][0] + 1036, CELLS[k][1] + 50];
const hang = (a: [number, number], b: [number, number], sag: number, side = 0) => `M ${a[0]} ${a[1]} Q ${(a[0] + b[0]) / 2 + side} ${(a[1] + b[1]) / 2 + sag} ${b[0]} ${b[1]}`;
/** Each stretch of thread, in the order the story runs, and the last one, which leads back up to the start. */
const THREADS = [hang(PIN_R(0), PIN_L(1), 210), hang(PIN_R(1), PIN_L(2), 210), hang(PIN_R(2), PIN_R(3), 0, 190), hang(PIN_L(3), PIN_R(4), 210), hang(PIN_L(4), PIN_R(5), 210)];
const HOME = hang(PIN_L(5), PIN_L(0), 0, -120);
const PINS: [number, number, number][] = [[...PIN_L(0), 0], [...PIN_R(0), 0], [...PIN_L(1), 1], [...PIN_R(1), 1], [...PIN_L(2), 2], [...PIN_R(2), 2], [...PIN_R(3), 3], [...PIN_L(3), 3], [...PIN_R(4), 4], [...PIN_L(4), 4], [...PIN_R(5), 5], [...PIN_L(5), 5]];
const Thread: React.FC<{d: string; p: number; w: number}> = ({d, p, w}) =>
  p <= 0 ? null : (
    <>
      <path d={d} fill="none" stroke="rgba(4,12,40,.45)" strokeWidth={w + 2} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} transform="translate(7 12)" style={{filter: 'blur(5px)'}} />
      <path d={d} fill="none" stroke={CORAL} strokeWidth={w} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} />
      <path d={d} fill="none" stroke="rgba(255,255,255,.35)" strokeWidth={w * 0.28} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} transform="translate(0 -2)" />
    </>
  );
const Pin: React.FC<{x: number; y: number; pop: number; big: number}> = ({x, y, pop, big}) =>
  pop <= 0 ? null : (
    <g transform={`translate(${x} ${y}) scale(${big * (1 + 0.6 * (1 - pop))})`} opacity={Math.min(1, pop * 3)}>
      <ellipse cx={9} cy={16} rx={24} ry={15} fill="rgba(4,12,40,.5)" style={{filter: 'blur(6px)'}} />
      <circle r={24} fill="#E0604F" />
      <circle r={24} fill="url(#pinShine)" />
      <circle cx={-8} cy={-9} r={6} fill="rgba(255,255,255,.75)" />
    </g>
  );
/** The first card's pins and the thread home are there from the first frame, as the last frame leaves them; the rest is run out across the sheet when the camera draws back. */
const Rule: React.FC<{f: number; z: number}> = ({f, z}) => {
  // Seen from far off the thread and pins are drawn heavier, or they would thin to nothing.
  const w = Math.max(7, 4.4 / z);
  const big = Math.max(1, 0.5 / z);
  const run = f >= END ? 5 : ip(f, 124, 150, 1, 5, glide);
  return (
    <svg width={1} height={1} style={{position: 'absolute', left: 0, top: 0, overflow: 'visible'}}>
      <defs>
        <radialGradient id="pinShine" cx="35%" cy="30%" r="75%">
          <stop offset="0%" stopColor="rgba(255,255,255,.5)" />
          <stop offset="60%" stopColor="rgba(255,255,255,0)" />
          <stop offset="100%" stopColor="rgba(0,0,0,.28)" />
        </radialGradient>
      </defs>
      <Thread d={HOME} p={1} w={w} />
      {THREADS.map((d, i) => (
        <Thread key={i} d={d} w={w} p={Math.max(0, Math.min(1, i === 0 ? 1 : run - i))} />
      ))}
      {PINS.map(([x, y, k], i) => (
        <Pin key={i} x={x} y={y} big={big} pop={k === 0 ? 1 : Math.max(0, Math.min(1, (run - k + 0.15) * 4))} />
      ))}
    </svg>
  );
};

const PAGES: [number, number, string[]][] = [
  [0, 34, ['Microsoft', 'offered', '$44.6', 'billion.']],
  [36, 58, ["Yahoo's", 'board', 'said', 'no.']],
  [62, 92, ['It', 'sold', 'for', 'a', 'tenth.']],
  [96, 122, ["Here's", 'the', 'proof.']],
  [126, 200, ['And', 'this', 'is', 'how', 'it', 'happened.']],
  [214, 262, ['a', 'tenth', 'of', 'the', 'offer.']],
];
const Captions: React.FC = () => {
  const frame = useCurrentFrame();
  const page = PAGES.find(([a, b]) => frame >= a && frame <= b);
  if (!page) return null;
  const [a, b, words] = page;
  const now = Math.min(words.length - 1, Math.floor((frame - a) / ((b - a) / words.length)));
  return (
    <div style={{position: 'absolute', left: 70, width: 940, top: H * 0.86, transform: 'translateY(-50%)', textAlign: 'center', fontFamily: SWISS, fontWeight: 700, fontSize: 76, letterSpacing: '-0.035em', lineHeight: 1.2, color: WHITE, textShadow: '0 2px 5px rgba(4,12,40,.8), 0 0 30px rgba(4,12,40,.6)'}}>
      {words.map((w, i) => (
        <span key={i} style={{color: i === now ? CORAL : WHITE, opacity: i <= now ? 1 : 0.42}}>{w} </span>
      ))}
    </div>
  );
};

type Pose = {x: number; y: number; z: number};
const pose = (f: number): Pose => {
  if (f >= END) {
    // The end of the reel: from the last card, up the line, to the first frame.
    const t = ip(f, 222, 262, 0, 1, glide);
    return {x: 540, y: 3360 + (960 - 3360) * t, z: (0.93 + 0.07 * t) * (1 - 0.22 * Math.sin(Math.PI * t))};
  }
  const jolt = f >= 36 && f < 47 ? 1 - (f - 36) / 11 : 0;
  const thud = (f >= 96 && f < 103 ? 1 - (f - 96) / 7 : 0) + (f >= 5 && f < 12 ? 1.6 * (1 - (f - 5) / 7) : 0);
  const hook = {x: 540 + (rnd(f) - 0.5) * 34 * jolt, y: 960 + (rnd(f + 50) - 0.5) * 26 * jolt + 9 * thud * Math.cos((f - 5) * 1.9), z: 1 + 0.06 * ip(f, 12, 36) + 0.05 * ip(f, 36, 39, 0, 1, out) - 0.05 * ip(f, 62, 74, 0, 1, out) + 0.03 * ip(f, 74, 126) + 0.012 * thud};
  const back = ip(f, 126, 142, 0, 1, {...clamp, easing: Easing.out(Easing.exp)});
  const drift = ip(f, 126, 160);
  const dive = ip(f, 154, 186, 0, 1, glide);
  const far = {x: hook.x + (MAP.x - hook.x) * back, y: hook.y + (MAP.y - 90 * drift - hook.y) * back, z: hook.z + (MAP.z * (1 + 0.05 * drift) - hook.z) * back};
  return {x: far.x + (2540 - far.x) * dive, y: far.y + (960 - far.y) * dive, z: far.z + (0.93 + 0.04 * ip(f, 186, END) - far.z) * dive};
};
/** How far the speaker stands back: while the camera is away from a card. */
const standBack = (f: number) => (f >= END ? 0 : ip(f, 126, 134) * (1 - ip(f, 176, 190)));

/** A value that moves between set frames, easing out into each. */
const key = (f: number, pts: [number, number][]) => {
  if (f <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (f <= pts[i][0]) return ip(f, pts[i - 1][0], pts[i][0], pts[i - 1][1], pts[i][1], out);
  return pts[pts.length - 1][1];
};
/**
 * The speaker's own moves, on top of the camera's: they punch in on the strike, sink as the number shrinks, lean in
 * beside the proof, duck out of the way of the map and rise back for the next card. Never smaller than life, so the
 * edges of the cutout stay off screen.
 */
const speakerAt = (f: number) => {
  if (f >= END) {
    // At the end they slide out the way they came in, and the camera goes home without them.
    const gone = ip(f, 218, 234, 0, 1, {...clamp, easing: Easing.in(Easing.cubic)});
    return {x: 1250 * gone, y: 0, s: 1, rot: 5 * gone};
  }
  const jolt = f >= 36 && f < 47 ? 1 - (f - 36) / 11 : 0;
  return {
    x: key(f, [[2, 1250], [13, -38], [20, 0]]) + (rnd(f + 7) - 0.5) * 30 * jolt + Math.sin(f / 23) * 5,
    y: key(f, [[0, 0], [62, 0], [74, 46], [96, 46], [101, 150], [126, 120], [138, 580], [158, 580], [186, -14], [198, 0]]) + (rnd(f + 90) - 0.5) * 22 * jolt,
    s: key(f, [[0, 1], [36, 1.06], [39, 1.2], [52, 1.12], [62, 1.12], [74, 1], [96, 1.04], [101, 1], [126, 1.03], [138, 1], [156, 1], [186, 1.08], [198, 1]]),
    rot: key(f, [[2, 6], [13, -1.5], [20, 0], [36, 0], [39, -2], [52, 0], [96, 0], [101, -2.5], [126, -1.5], [138, 0], [160, 0], [180, 2], [198, 0]]),
  };
};

const Reel: React.FC = () => {
  const frame = useCurrentFrame();
  const p = pose(frame);
  const cut = frame === END;
  const [p0, p1] = cut ? [p, p] : [pose(frame - 0.5), pose(frame + 0.5)];
  const [vx, vy] = [(p1.x - p0.x) * p.z, (p1.y - p0.y) * p.z];
  const dz = Math.abs(p1.z - p0.z) * 900;
  const blur = [Math.min(9, Math.abs(vx) * 0.06 + dz * 0.04), Math.min(9, Math.abs(vy) * 0.06 + dz * 0.04)];
  const lean = (v: number, most: number) => Math.max(-most, Math.min(most, v * 0.045));
  const back = standBack(frame);
  const sp = speakerAt(frame);
  const tick = Math.floor(frame / 3);
  return (
    <AbsoluteFill style={{backgroundColor: BLUE, overflow: 'hidden'}}>
      <svg width={0} height={0} style={{position: 'absolute'}}>
        <filter id="smear" x="-5%" y="-5%" width="110%" height="110%" colorInterpolationFilters="sRGB">
          <feGaussianBlur stdDeviation={`${blur[0].toFixed(2)} ${blur[1].toFixed(2)}`} />
        </filter>
      </svg>
      <AbsoluteFill style={{filter: blur[0] + blur[1] > 0.5 ? 'url(#smear)' : undefined, perspective: 2200}}>
        <AbsoluteFill style={{transform: `rotateY(${lean(vx, 5)}deg) rotateX(${-lean(vy, 4)}deg)`}}>
          <div style={{position: 'absolute', left: 0, top: 0, width: 0, height: 0, transform: `translate(${W / 2}px, ${H / 2}px) scale(${p.z}) translate(${-p.x}px, ${-p.y}px)`}}>
            <Paper />
            <Rule f={frame} z={p.z} />
            <Cards f={frame} />
          </div>
        </AbsoluteFill>
      </AbsoluteFill>
      <AbsoluteFill style={{backgroundImage: GRAIN, backgroundPosition: `${Math.round(rnd(tick) * 400)}px ${Math.round(rnd(tick + 9) * 400)}px`, mixBlendMode: 'soft-light', opacity: 0.5}} />
      <AbsoluteFill style={{background: 'radial-gradient(120% 80% at 50% 18%, rgba(255,255,255,.06), rgba(0,0,0,.25))'}} />
      <Video src={staticFile('speaker.webm')} muted style={{position: 'absolute', left: 0, top: 0, width: W, height: H, transformOrigin: '50% 100%', transform: `translate(${sp.x.toFixed(1)}px, ${(H * 0.3 + sp.y).toFixed(1)}px) rotate(${sp.rot.toFixed(2)}deg) scale(${sp.s.toFixed(4)})`, filter: `drop-shadow(0 0 34px rgba(4,12,40,.55)) blur(${(3.5 * back).toFixed(2)}px) brightness(${1 - 0.14 * back})`}} />
      <Captions />
      {frame >= END - 6 && frame < END + 34 ? (
        <div style={{position: 'absolute', left: 0, right: 0, top: 40, textAlign: 'center', opacity: ip(frame, END - 6, END) * (1 - ip(frame, END + 26, END + 34))}}>
          <span style={{...small, fontSize: 26, background: 'rgba(0,0,0,.6)', padding: '10px 22px', borderRadius: 30}}>Mock skips to the end of the reel</span>
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

registerRoot(() => <Composition id="Hook" component={Reel} durationInFrames={TOTAL} fps={30} width={W} height={H} />);
