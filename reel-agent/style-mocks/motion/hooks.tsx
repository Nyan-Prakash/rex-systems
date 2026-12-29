import React from 'react';
import {Video} from '@remotion/media';
import {AbsoluteFill, Composition, Easing, Img, interpolate, registerRoot, staticFile, useCurrentFrame} from 'remotion';
import {FLECKS, GRAIN, MOTTLE} from '../../src/blueprint/paper';

/**
 * Three ways the blueprint style could open, side by side, apart from the app. Each puts the camera to work in the
 * first second: A starts far off on the whole sheet and dives in, B starts inside the number and bursts back out of
 * it, C drops down the sheet while the number runs down with it. Nothing in src/ uses this.
 */

const POSTER = '"Avenir Next Condensed", "Helvetica Neue", Arial, sans-serif';
const SWISS = '"Helvetica Neue", Helvetica, Arial, sans-serif';
const BLUE = '#112B63';
const WHITE = '#F3F1EA';
const CORAL = '#FF8A7A';
const W = 1080;
const H = 1920;
export const TOTAL = 180;
const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const out = {...clamp, easing: Easing.out(Easing.cubic)};
const glide = {...clamp, easing: Easing.bezier(0.45, 0, 0.15, 1)};
const ip = (f: number, a: number, b: number, from = 0, to = 1, how: object = clamp) => interpolate(f, [a, b], [from, to], how);
const rnd = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const snap = (f: number, at: number): React.CSSProperties => (f < at ? {opacity: 0} : {opacity: 1, transform: `scale(${ip(f, at, at + 5, 1.09, 1, out)})`});
const poster = (size: number, color = WHITE): React.CSSProperties => ({fontFamily: POSTER, fontWeight: 900, fontSize: size, lineHeight: 0.92, letterSpacing: '-0.03em', whiteSpace: 'nowrap', color});
const small: React.CSSProperties = {fontFamily: SWISS, fontWeight: 700, fontSize: 30, letterSpacing: '0.1em', textTransform: 'uppercase', whiteSpace: 'nowrap', color: WHITE};
const Label: React.FC<{left: string; right?: string}> = ({left, right}) => (
  <div style={{...small, display: 'flex', justifyContent: 'space-between', paddingBottom: 14, borderBottom: `3px solid ${WHITE}`, marginBottom: 26}}>
    <span>{left}</span>
    <span>{right}</span>
  </div>
);
const box = (x: number, y: number): React.CSSProperties => ({position: 'absolute', left: x + 60, top: y + 108, width: 960});

type Pose = {x: number; y: number; z: number};
type Speaker = {y: number; back: number};

const Paper: React.FC = () => {
  const grid = 'linear-gradient(rgba(255,255,255,.11) 2px, transparent 2px), linear-gradient(90deg, rgba(255,255,255,.11) 2px, transparent 2px), linear-gradient(rgba(255,255,255,.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.04) 1px, transparent 1px)';
  return <div style={{position: 'absolute', left: -6000, top: -5000, width: 15000, height: 16000, backgroundColor: BLUE, backgroundImage: `${FLECKS}, ${MOTTLE}, ${grid}`, backgroundSize: 'auto, auto, 240px 240px, 240px 240px, 48px 48px, 48px 48px', backgroundPosition: '0 0, 0 0, 60px 60px, 60px 60px, 60px 60px, 60px 60px'}} />;
};

/** The offer, and the answer to it. */
const Offer: React.FC<{f: number; x?: number; y?: number; count: [number, number]; strike: number}> = ({f, x = 0, y = 0, count, strike}) => {
  const struck = ip(f, strike, strike + 3);
  return (
    <div style={box(x, y)}>
      <Label left="Microsoft's offer for Yahoo" right="Feb 2008" />
      <div style={{position: 'relative', display: 'inline-block', ...poster(380), fontVariantNumeric: 'tabular-nums'}}>
        <span style={{opacity: 1 - 0.5 * struck}}>${(44.6 * ip(f, count[0], count[1], 0.3, 1, out)).toFixed(1)}</span>
        <div style={{position: 'absolute', left: '-3%', right: '-3%', top: '46%', height: 18, background: CORAL, transformOrigin: '0 50%', transform: `scaleX(${struck})`}} />
      </div>
      <div style={{fontFamily: SWISS, fontWeight: 700, fontSize: 92, letterSpacing: '-0.04em', color: WHITE}}>billion</div>
      <div style={{fontFamily: SWISS, fontWeight: 700, fontSize: 92, letterSpacing: '-0.04em', color: CORAL, transformOrigin: '0 50%', ...snap(f, strike + 5)}}>Rejected.</div>
    </div>
  );
};

const Article: React.FC<{f: number; x: number; y: number; marks: number}> = ({f, x, y, marks}) => (
  <div style={box(x, y)}>
    <Label left="The Herald · 4 May 2008" right="Source" />
    <div style={{position: 'relative', width: 960, height: 587, outline: `3px solid ${WHITE}`, boxShadow: '0 24px 60px rgba(4,12,40,.5)'}}>
      <Img src={staticFile('auto-1.png')} style={{width: 960, height: 587, display: 'block'}} />
      {[[0.431, 0.5, 0.514, 0.125], [0.067, 0.625, 0.307, 0.125]].map((m, i) => (
        <div key={i} style={{position: 'absolute', left: m[0] * 960, top: m[1] * 587, width: m[2] * 960 * ip(f, marks + i * 8, marks + 10 + i * 8, 0, 1, out), height: m[3] * 587, background: CORAL, mixBlendMode: 'multiply'}} />
      ))}
    </div>
  </div>
);

const Rule: React.FC<{d: string; p: number; a: [number, number]; b: [number, number]}> = ({d, p, a, b}) => (
  <svg width={1} height={1} style={{position: 'absolute', left: 0, top: 0, overflow: 'visible'}}>
    <path d={d} fill="none" stroke={CORAL} strokeWidth={8} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} />
    {p > 0 ? <circle cx={a[0]} cy={a[1]} r={15} fill={CORAL} /> : null}
    {p >= 1 ? <circle cx={b[0]} cy={b[1]} r={15} fill={CORAL} /> : null}
  </svg>
);

const PAGES: [number, number, string[]][] = [
  [0, 44, ['Microsoft', 'offered', '$44.6', 'billion.']],
  [48, 92, ["Yahoo's", 'board', 'said', 'no.']],
  [98, 136, ['Nine', 'years', 'later']],
  [138, 179, ['it', 'sold', 'for', 'a', 'tenth.']],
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

/** One version: a sheet, a camera over it, the speaker in front, and whatever is fixed to the screen. */
const Shot: React.FC<{pose: (f: number) => Pose; speaker: (f: number) => Speaker; sheet: (f: number) => React.ReactNode; fixed?: (f: number) => React.ReactNode}> = ({pose, speaker, sheet, fixed}) => {
  const frame = useCurrentFrame();
  const p = pose(frame);
  const [p0, p1] = [pose(frame - 0.5), pose(frame + 0.5)];
  const [vx, vy] = [(p1.x - p0.x) * p.z, (p1.y - p0.y) * p.z];
  const dz = Math.abs(p1.z - p0.z) * 900;
  const blur = [Math.min(10, Math.abs(vx) * 0.07 + dz * 0.05), Math.min(10, Math.abs(vy) * 0.07 + dz * 0.05)];
  const lean = (v: number, most: number) => Math.max(-most, Math.min(most, v * 0.045));
  const sp = speaker(frame);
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
            {sheet(frame)}
          </div>
        </AbsoluteFill>
      </AbsoluteFill>
      <AbsoluteFill style={{backgroundImage: GRAIN, backgroundPosition: `${Math.round(rnd(tick) * 400)}px ${Math.round(rnd(tick + 9) * 400)}px`, mixBlendMode: 'soft-light', opacity: 0.5}} />
      <AbsoluteFill style={{background: 'radial-gradient(120% 80% at 50% 18%, rgba(255,255,255,.06), rgba(0,0,0,.25))'}} />
      {fixed ? fixed(frame) : null}
      <Video src={staticFile('speaker.webm')} muted style={{position: 'absolute', left: 0, top: 0, width: W, height: H, transformOrigin: '50% 100%', transform: `translateY(${H * 0.3 + sp.y}px) scale(${1 - 0.07 * sp.back})`, filter: `drop-shadow(0 0 34px rgba(4,12,40,.55)) blur(${(3.5 * sp.back).toFixed(2)}px) brightness(${1 - 0.14 * sp.back})`}} />
      <Captions />
    </AbsoluteFill>
  );
};

const float = (f: number): [number, number] => [Math.sin(f / 37) * 9, Math.cos(f / 45) * 11];
const R1 = {d: 'M 1048 500 H 1524 V 480 H 2032', a: [1048, 500] as [number, number], b: [2032, 480] as [number, number]};
const R2 = {d: 'M 2200 820 V 2740', a: [2200, 820] as [number, number], b: [2200, 2740] as [number, number]};

/** A. It starts far off, on the whole story, with the claim set large under it; then it dives into the first card. */
const Dive: React.FC = () => {
  const MAP = {x: 1540, y: 3150, z: 0.27};
  const pose = (f: number): Pose => {
    const d = ip(f, 20, 56, 0, 1, glide);
    const g = ip(f, 118, 160, 0, 1, glide);
    const [fx, fy] = float(f);
    const z = MAP.z * (1 + 0.05 * ip(f, 0, 20)) + (0.93 + 0.045 * ip(f, 56, 118) - 0.045 * g + 0.04 * ip(f, 160, 180) - MAP.z * 1.05) * d;
    return {x: MAP.x + (540 - MAP.x) * d + 2000 * g + fx * d, y: MAP.y - 80 * ip(f, 0, 20) + (960 - MAP.y + 80) * d + fy * d, z: z * (1 - 0.2 * Math.sin(Math.PI * g))};
  };
  return (
    <Shot
      pose={pose}
      speaker={(f) => ({y: H * 0.8 * (1 - ip(f, 38, 58, 0, 1, out)), back: Math.max(Math.sin(Math.PI * ip(f, 118, 160, 0, 1, glide)), 1 - ip(f, 46, 62))})}
      sheet={(f) => (
        <>
          <Rule {...R1} p={f < 60 ? ip(f, 0, 12, 0, 1, glide) : 1} />
          <Rule {...R2} p={ip(f, 8, 22, 0, 1, glide)} />
          <Offer f={f} count={[-10, -5]} strike={70} />
          <Article f={f} x={2000} y={0} marks={150} />
          <div style={{...box(2000, 2400), top: 2400 + 372}}>
            <div style={poster(340)}>$4.48B</div>
            <div style={{...small, marginTop: 18, paddingTop: 16, borderTop: `3px solid ${WHITE}`}}>Verizon pays · 2017</div>
          </div>
          <div style={{position: 'absolute', left: -200, top: 3560}}>
            {['They said no', 'to $44.6B'].map((l, i) => (
              <div key={i} style={{...poster(560, i ? CORAL : WHITE), textTransform: 'uppercase', transformOrigin: '0 60%', ...snap(f, i * 5 - 20)}}>{l}</div>
            ))}
          </div>
        </>
      )}
    />
  );
};

/** B. It starts inside the number, too close to read, and bursts back out of it; the answer lands with a jolt. */
const Burst: React.FC = () => {
  const pose = (f: number): Pose => {
    const b = ip(f, 0, 22, 0, 1, {...clamp, easing: Easing.out(Easing.exp)});
    const g = ip(f, 96, 138, 0, 1, glide);
    const jolt = f >= 40 && f < 50 ? 1 - (f - 40) / 10 : 0;
    const [fx, fy] = float(f);
    const z = 3.1 + (0.9 - 3.1) * b + 0.07 * ip(f, 22, 96) + 0.06 * ip(f, 40, 43, 0, 1, out) - 0.1 * g + 0.04 * ip(f, 138, 180);
    return {x: 470 + 70 * b + 2000 * g + fx * b + (rnd(f) - 0.5) * 26 * jolt, y: 370 + 590 * b + fy * b + (rnd(f + 50) - 0.5) * 20 * jolt, z: z * (1 - 0.2 * Math.sin(Math.PI * g))};
  };
  return (
    <Shot
      pose={pose}
      speaker={(f) => ({y: H * 0.8 * (1 - ip(f, 4, 24, 0, 1, out)), back: Math.max(Math.sin(Math.PI * ip(f, 96, 138, 0, 1, glide)), 1 - ip(f, 10, 28))})}
      sheet={(f) => (
        <>
          <Rule {...R1} p={ip(f, 78, 126, 0, 1, glide)} />
          <Offer f={f} count={[0, 24]} strike={40} />
          <Article f={f} x={2000} y={0} marks={128} />
        </>
      )}
    />
  );
};

/** C. The number stays where it is and the sheet drops away under it: nine years go by on the line as it runs down. */
const Drop: React.FC = () => {
  const FAR = 5200;
  const fall = (f: number) => ip(f, 12, 92, 0, 1, {...clamp, easing: Easing.bezier(0.5, 0, 0.12, 1)});
  const pose = (f: number): Pose => {
    const d = fall(f);
    const [fx, fy] = float(f);
    return {x: 540 + fx, y: 960 + FAR * d + fy + 30 * ip(f, 0, 12), z: (0.93 + 0.03 * ip(f, 0, 12) - 0.03 * d + 0.05 * ip(f, 92, 180)) * (1 - 0.16 * Math.sin(Math.PI * d))};
  };
  const years = Array.from({length: 10}, (_, i) => 2008 + i);
  return (
    <Shot
      pose={pose}
      speaker={(f) => ({y: 40 * Math.sin(Math.PI * fall(f)), back: Math.sin(Math.PI * fall(f))})}
      sheet={(f) => (
        <>
          <Rule d={`M 1000 300 V ${FAR + 700}`} a={[1000, 300]} b={[1000, FAR + 700]} p={ip(f, 4, 86, 0, 1, glide)} />
          {years.map((y, i) => {
            const at = 900 + (i / 9) * (FAR - 300);
            return (
              <div key={y} style={{position: 'absolute', left: 560, width: 440, top: at, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 26}}>
                <div style={{...poster(150), opacity: 0.3}}>{y}</div>
                <div style={{width: 90, height: 6, background: CORAL}} />
              </div>
            );
          })}
        </>
      )}
      fixed={(f) => {
        const d = fall(f);
        const landed = f >= 92;
        return (
          <div style={{position: 'absolute', left: 90, width: 900, top: 150}}>
            <Label left={landed ? 'Verizon pays' : d > 0 ? "Yahoo's price" : "Microsoft's offer for Yahoo"} right={String(Math.round(2008 + 9 * d))} />
            <div style={{...poster(380, landed ? CORAL : WHITE), fontVariantNumeric: 'tabular-nums', transformOrigin: '0 60%', transform: `scale(${landed ? ip(f, 92, 97, 1.09, 1, out) : 1})`}}>${(44.6 + (4.48 - 44.6) * d).toFixed(d >= 1 ? 2 : 1)}</div>
            <div style={{fontFamily: SWISS, fontWeight: 700, fontSize: 92, letterSpacing: '-0.04em', color: WHITE}}>billion</div>
            <div style={{fontFamily: SWISS, fontWeight: 700, fontSize: 92, letterSpacing: '-0.04em', color: CORAL, transformOrigin: '0 50%', ...snap(f, 100)}}>A tenth of the offer.</div>
          </div>
        );
      }}
    />
  );
};

const PANELS: [string, string, React.FC][] = [
  ['A · Dive in', 'Starts on the whole story, then dives into the first card.', Dive],
  ['B · Burst out', 'Starts inside the number and bursts back out of it.', Burst],
  ['C · The drop', 'The number stays put while nine years fall past it.', Drop],
];
const Sheet: React.FC = () => (
  <AbsoluteFill style={{background: '#1b1b1d', fontFamily: SWISS}}>
    {PANELS.map(([title, note, Option], i) => (
      <div key={title} style={{position: 'absolute', left: 30 + i * 570, top: 24}}>
        <div style={{color: '#fff', fontWeight: 700, fontSize: 28}}>{title}</div>
        <div style={{color: '#bbb', fontSize: 18, marginTop: 6, height: 50}}>{note}</div>
        <div style={{position: 'relative', width: 540, height: 960, overflow: 'hidden', borderRadius: 14}}>
          <div style={{position: 'absolute', left: 0, top: 0, width: W, height: H, transformOrigin: '0 0', transform: 'scale(0.5)'}}>
            <Option />
          </div>
        </div>
      </div>
    ))}
  </AbsoluteFill>
);

registerRoot(() => <Composition id="Hooks" component={Sheet} durationInFrames={TOTAL} fps={30} width={1740} height={1100} />);
