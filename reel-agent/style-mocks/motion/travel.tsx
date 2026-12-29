import React from 'react';
import {Video} from '@remotion/media';
import {AbsoluteFill, Composition, Easing, Img, interpolate, registerRoot, staticFile, useCurrentFrame} from 'remotion';
import {FLECKS, GRAIN, MOTTLE} from './paper';

/**
 * A second motion mock, apart from the app: the story laid out on one big sheet of blue paper, and a camera that
 * travels over it. It whips right along a line to the next piece of evidence, drops down a line for the fall in
 * price, then rises until the whole sheet shows. The speaker is swept out by each move and comes back at each stop.
 * Nothing in src/ uses this.
 */

const POSTER = '"Avenir Next Condensed", "Helvetica Neue", Arial, sans-serif';
const SWISS = '"Helvetica Neue", Helvetica, Arial, sans-serif';
const BLUE = '#112B63';
const WHITE = '#F3F1EA';
const CORAL = '#FF8A7A';
const W = 1080;
const H = 1920;
const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const out = {...clamp, easing: Easing.out(Easing.cubic)};
const inOut = {...clamp, easing: Easing.inOut(Easing.cubic)};
const whip = {...clamp, easing: Easing.bezier(0.7, 0, 0.2, 1)};

export const TOTAL = 372;
/** Where each stop's frame sits on the sheet (its top left corner), and when the camera leaves for and reaches the next. */
const O2 = {x: 2500, y: 0};
const O3 = {x: 2500, y: 2700};
const GO1 = 78, AT2 = 96, GO2 = 180, AT3 = 204, GO3 = 276, AT4 = 302;
const MAP = {x: 1790, y: 2420, z: 0.292};

type Pose = {x: number; y: number; z: number};
/** The middle of what the camera sees, on the sheet, and how close it is. */
const pose = (f: number): Pose => {
  const a = interpolate(f, [GO1, AT2], [0, 1], whip);
  const b = interpolate(f, [GO2, AT3], [0, 1], whip);
  const c = interpolate(f, [GO3, AT4], [0, 1], inOut);
  // At each stop it keeps creeping in, so a held frame is never dead still.
  const creep = 1 + 0.03 * (interpolate(f, [0, GO1], [0, 1], clamp) - a + interpolate(f, [AT2, GO2], [0, 1], clamp) - b + interpolate(f, [AT3, GO3], [0, 1], clamp));
  const x = 540 + O2.x * a;
  const y = 960 + O3.y * b;
  return {x: x + (MAP.x - x) * c, y: y + (MAP.y - y) * c - 60 * interpolate(f, [AT4, TOTAL], [0, 1], clamp), z: creep + (MAP.z - creep) * c};
};

const rnd = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** Type cuts in a touch large and settles: the move chosen from the first motion mock. */
const snap = (frame: number, at: number): React.CSSProperties => (frame < at ? {opacity: 0} : {opacity: 1, transform: `scale(${interpolate(frame, [at, at + 5], [1.09, 1], out)})`});

const label: React.CSSProperties = {display: 'flex', justifyContent: 'space-between', paddingBottom: 14, borderBottom: `3px solid ${WHITE}`, fontFamily: SWISS, fontWeight: 700, fontSize: 30, letterSpacing: '0.1em', textTransform: 'uppercase', color: WHITE};
const at = (o: {x: number; y: number}, top = 108): React.CSSProperties => ({position: 'absolute', left: o.x + 60, width: 960, top: o.y + top});
const poster = (size: number): React.CSSProperties => ({fontFamily: POSTER, fontWeight: 900, fontSize: size, lineHeight: 0.9, letterSpacing: '-0.03em', whiteSpace: 'nowrap', color: WHITE});

const MARKS = [
  [0.431, 0.5, 0.514, 0.125],
  [0.067, 0.625, 0.307, 0.125],
];

/** The sheet and everything drawn on it. It is laid out once; only the camera moves. */
const Sheet: React.FC = () => {
  const frame = useCurrentFrame();
  const counted = interpolate(frame, [0, 22], [0.3, 1], out);
  const struck = interpolate(frame, [42, 45], [0, 1], clamp);
  const grid = 'linear-gradient(rgba(255,255,255,.11) 2px, transparent 2px), linear-gradient(90deg, rgba(255,255,255,.11) 2px, transparent 2px), linear-gradient(rgba(255,255,255,.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.04) 1px, transparent 1px)';
  // The lines are drawn a little ahead of the camera, so it is seen to follow them.
  const line1 = interpolate(frame, [60, AT2 - 4], [0, 1], inOut);
  const line2 = interpolate(frame, [GO2 - 22, AT3 - 4], [0, 1], inOut);
  const [w, h] = [960, 587];
  const dot = (x: number, y: number, on: boolean) => <circle cx={x} cy={y} r={15} fill={CORAL} opacity={on ? 1 : 0} />;
  return (
    <>
      <div style={{position: 'absolute', left: -3000, top: -3000, width: 10000, height: 11000, backgroundColor: BLUE, backgroundImage: `${FLECKS}, ${MOTTLE}, ${grid}`, backgroundSize: 'auto, auto, 240px 240px, 240px 240px, 48px 48px, 48px 48px', backgroundPosition: '0 0, 0 0, 60px 60px, 60px 60px, 60px 60px, 60px 60px'}} />

      {/* Stop one: the offer, and the answer to it. */}
      <div style={at({x: 0, y: 0})}>
        <div style={label}>
          <span>Microsoft&apos;s offer for Yahoo</span>
          <span>FEB 2008</span>
        </div>
        <div style={{position: 'relative', display: 'inline-block', marginTop: 30, ...poster(380), fontVariantNumeric: 'tabular-nums'}}>
          <span style={{opacity: 1 - 0.5 * struck}}>${(44.6 * counted).toFixed(1)}</span>
          <div style={{position: 'absolute', left: '-3%', right: '-3%', top: '46%', height: 18, background: CORAL, transformOrigin: '0 50%', transform: `scaleX(${struck})`}} />
        </div>
        <div style={{fontFamily: SWISS, fontWeight: 700, fontSize: 96, letterSpacing: '-0.04em', color: WHITE}}>billion</div>
        <div style={{marginTop: 18, fontFamily: SWISS, fontWeight: 700, fontSize: 96, letterSpacing: '-0.04em', color: CORAL, transformOrigin: '0 50%', ...snap(frame, 47)}}>Rejected.</div>
      </div>

      {/* The lines the camera follows: across to the reason, then down to what it cost. */}
      <svg width={1} height={1} style={{position: 'absolute', left: 0, top: 0, overflow: 'visible'}}>
        <path d="M 600 712 H 2400 V 588 H 2548" fill="none" stroke={CORAL} strokeWidth={8} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - line1} />
        {dot(600, 712, frame >= 60)}
        {dot(2548, 588, line1 >= 1)}
        <path d="M 2700 792 V 3040" fill="none" stroke={CORAL} strokeWidth={8} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - line2} />
        {dot(2700, 792, frame >= GO2 - 22)}
        {dot(2700, 3040, line2 >= 1)}
      </svg>

      {/* Stop two: the page that says why. */}
      <div style={at(O2)}>
        <div style={{...label, marginBottom: 26}}>
          <span>The Herald · 4 May 2008</span>
          <span>SOURCE</span>
        </div>
        <div style={{position: 'relative', width: w, height: h, overflow: 'hidden', outline: `3px solid ${WHITE}`, boxShadow: '0 24px 60px rgba(4,12,40,.5)'}}>
          <Img src={staticFile('auto-1.png')} style={{width: w, height: h, display: 'block'}} />
          {MARKS.map((m, i) => (
            <div key={i} style={{position: 'absolute', left: m[0] * w, top: m[1] * h, width: m[2] * w * interpolate(frame, [AT2 + 6 + i * 8, AT2 + 16 + i * 8], [0, 1], out), height: m[3] * h, background: CORAL, mixBlendMode: 'multiply'}} />
          ))}
        </div>
      </div>

      {/* On the way down: how far it fell. */}
      <div style={{position: 'absolute', left: 2780, top: 2010, ...poster(300), color: CORAL}}>−90%</div>

      {/* Stop three: what it sold for in the end. */}
      <div style={at(O3, 372)}>
        <div style={{...poster(340), transformOrigin: '0 60%', ...snap(frame, AT3 + 1)}}>$4.48B</div>
        <div style={{marginTop: 18, paddingTop: 16, borderTop: `3px solid ${WHITE}`, fontFamily: SWISS, fontWeight: 700, fontSize: 30, letterSpacing: '0.1em', textTransform: 'uppercase', color: WHITE, opacity: frame >= AT3 + 6 ? 1 : 0}}>Verizon pays · 2017</div>
      </div>

      {/* Seen only from far off: the whole story in a line. */}
      <div style={{position: 'absolute', left: 60, top: 2520}}>
        {['A tenth', 'of the', 'price.'].map((l, i) => (
          <div key={i} style={{...poster(620), textTransform: 'uppercase', color: i === 2 ? CORAL : WHITE, transformOrigin: '0 60%', ...snap(frame, AT4 + 4 + i * 7)}}>
            {l}
          </div>
        ))}
      </div>
    </>
  );
};

const PAGES: [number, number, string[]][] = [
  [0, 38, ['Microsoft', 'offered', '$44.6', 'billion.']],
  [40, 76, ["Yahoo's", 'board', 'said', 'no.']],
  [98, 134, ['They', 'thought', 'it', 'was']],
  [136, 178, ['worth', 'more', 'than', '$47.5', 'billion.']],
  [206, 240, ['Nine', 'years', 'later']],
  [242, 274, ['Verizon', 'paid', '$4.48', 'billion.']],
  [304, 336, ['About', 'a', 'tenth']],
  [338, 371, ['of', 'what', 'Microsoft', 'offered.']],
];

/** Captions are outside the camera: they keep still whatever it does. */
const Captions: React.FC = () => {
  const frame = useCurrentFrame();
  const page = PAGES.find(([a, b]) => frame >= a && frame <= b);
  if (!page) return null;
  const [a, b, words] = page;
  const now = Math.min(words.length - 1, Math.floor((frame - a) / ((b - a) / words.length)));
  return (
    <div style={{position: 'absolute', left: 70, width: 940, top: H * 0.86, transform: 'translateY(-50%)', textAlign: 'center', fontFamily: SWISS, fontWeight: 700, fontSize: 76, letterSpacing: '-0.035em', lineHeight: 1.2, color: WHITE, textShadow: '0 2px 5px rgba(4,12,40,.8), 0 0 30px rgba(4,12,40,.6)'}}>
      {words.map((w, i) => (
        <span key={i} style={{color: i === now ? CORAL : WHITE, opacity: i <= now ? 1 : 0.42}}>
          {w}{' '}
        </span>
      ))}
    </div>
  );
};

const Travel: React.FC = () => {
  const frame = useCurrentFrame();
  const p = pose(frame);
  // The picture smears as far as the camera travels while the shutter is open: about half a frame.
  const [p0, p1] = [pose(frame - 0.5), pose(frame + 0.5)];
  const blur = [Math.min(46, Math.abs(p1.x - p0.x) * p.z * 0.34), Math.min(46, Math.abs(p1.y - p0.y) * p.z * 0.34)];
  const smeared = blur[0] + blur[1] > 0.6;

  // The speaker is swept out the way the sheet goes (left, then up), and rises back in from the foot of the frame at each stop.
  const outLeft = interpolate(frame, [GO1 - 1, GO1 + 9], [0, 1], {...clamp, easing: Easing.in(Easing.cubic)});
  const back2 = interpolate(frame, [AT2 + 1, AT2 + 13], [0, 1], out);
  const outUp = interpolate(frame, [GO2 - 1, GO2 + 9], [0, 1], {...clamp, easing: Easing.in(Easing.cubic)});
  const back3 = interpolate(frame, [AT3 + 2, AT3 + 14], [0, 1], out);
  const outDown = interpolate(frame, [GO3 - 6, GO3 + 6], [0, 1], inOut);
  let sx = 0, sy = H * 0.3;
  if (frame < AT2) sx = -outLeft * W * 1.3;
  else if (frame < GO2 - 1) sy = H * (1 - 0.7 * back2);
  else if (frame < AT3) sy = H * 0.3 - outUp * H * 1.4;
  else sy = H * (1 - 0.7 * back3) + outDown * H * 0.8;
  const leaving = (frame >= GO1 - 1 && frame < AT2) || (frame >= GO2 - 1 && frame < AT3);

  const tick = Math.floor(frame / 2);
  return (
    <AbsoluteFill style={{backgroundColor: BLUE, overflow: 'hidden', filter: `brightness(${1 + (rnd(tick + 40) - 0.5) * 0.035})`}}>
      <svg width={0} height={0} style={{position: 'absolute'}}>
        <filter id="smear" x="-10%" y="-10%" width="120%" height="120%" colorInterpolationFilters="sRGB">
          <feGaussianBlur stdDeviation={`${blur[0].toFixed(2)} ${blur[1].toFixed(2)}`} />
        </filter>
        <filter id="swept" x="-30%" y="-30%" width="160%" height="160%" colorInterpolationFilters="sRGB">
          <feGaussianBlur stdDeviation={frame < AT2 ? '34 0' : '0 34'} />
        </filter>
      </svg>
      <AbsoluteFill style={{filter: smeared ? 'url(#smear)' : undefined}}>
        <div style={{position: 'absolute', left: 0, top: 0, width: 0, height: 0, transform: `translate(${W / 2}px, ${H / 2}px) scale(${p.z}) translate(${-p.x}px, ${-p.y}px)`}}>
          <Sheet />
        </div>
      </AbsoluteFill>
      <AbsoluteFill style={{backgroundImage: GRAIN, backgroundPosition: `${Math.round(rnd(tick) * 400)}px ${Math.round(rnd(tick + 9) * 400)}px`, mixBlendMode: 'soft-light'}} />
      <AbsoluteFill style={{background: 'radial-gradient(120% 80% at 50% 18%, rgba(255,255,255,.06), rgba(0,0,0,.25))'}} />
      <Video src={staticFile('speaker.webm')} muted style={{position: 'absolute', left: 0, top: 0, width: W, height: H, transform: `translate(${sx}px, ${sy}px)`, filter: leaving ? 'url(#swept)' : 'drop-shadow(0 0 34px rgba(4,12,40,.55))'}} />
      <Captions />
    </AbsoluteFill>
  );
};

registerRoot(() => <Composition id="Travel" component={Travel} durationInFrames={TOTAL} fps={30} width={W} height={H} />);
