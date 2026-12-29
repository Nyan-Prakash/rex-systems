import React from 'react';
import {Video} from '@remotion/media';
import {AbsoluteFill, Composition, Easing, Img, interpolate, registerRoot, staticFile, useCurrentFrame} from 'remotion';
import {FLECKS, GRAIN, MOTTLE} from './paper';

/**
 * A motion mock, apart from the app: the agreed look (blue paper, poster and Swiss type, coral) moving three ways,
 * side by side, so the way things move can be chosen by eye. Nothing in src/ uses this.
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

type Mode = 'slide' | 'cut' | 'snap';
export type Variant = {mode: Mode; paper: boolean};

/** The three scenes, in frames: a number, a screenshot behind the speaker, a headline with no camera. */
const S2 = 78;
const S3 = 150;
export const TOTAL = 222;

const rnd = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** How a piece of type arrives at `at`: slid in and eased, cut in on the frame, or cut in a touch large and settling. */
const arrive = (frame: number, at: number, mode: Mode): React.CSSProperties => {
  if (mode === 'slide') {
    const p = interpolate(frame, [at, at + 10], [0, 1], out);
    return {opacity: p, transform: `translateY(${(1 - p) * 44}px)`};
  }
  if (frame < at) return {opacity: 0};
  if (mode === 'cut') return {opacity: 1};
  return {opacity: 1, transform: `scale(${interpolate(frame, [at, at + 5], [1.09, 1], out)})`};
};
/** How a scene's type leaves by `at`: slid away, or simply gone. */
const leave = (frame: number, at: number, mode: Mode) => (mode === 'slide' ? interpolate(frame, [at - 6, at], [1, 0], clamp) : frame < at ? 1 : 0);

const Paper: React.FC<{moving: boolean}> = ({moving}) => {
  const frame = useCurrentFrame();
  // Living paper: the grain changes every other frame and the light wavers a little, as paper filmed under a lamp does.
  const tick = Math.floor(frame / 2);
  const shift = moving ? `${Math.round(rnd(tick) * 400)}px ${Math.round(rnd(tick + 9) * 400)}px` : '0 0';
  const grid = 'linear-gradient(rgba(255,255,255,.11) 2px, transparent 2px), linear-gradient(90deg, rgba(255,255,255,.11) 2px, transparent 2px), linear-gradient(rgba(255,255,255,.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.04) 1px, transparent 1px)';
  return (
    <AbsoluteFill style={{backgroundColor: BLUE, filter: moving ? `brightness(${1 + (rnd(tick + 40) - 0.5) * 0.035})` : undefined}}>
      <AbsoluteFill style={{backgroundImage: `${FLECKS}, ${MOTTLE}, ${grid}`, backgroundSize: 'auto, auto, 240px 240px, 240px 240px, 48px 48px, 48px 48px', backgroundPosition: '0 0, 0 0, 60px 60px, 60px 60px, 60px 60px, 60px 60px'}} />
      <AbsoluteFill style={{backgroundImage: GRAIN, backgroundPosition: shift, mixBlendMode: 'soft-light'}} />
      <AbsoluteFill style={{background: 'radial-gradient(120% 80% at 50% 18%, rgba(255,255,255,.06), rgba(0,0,0,.25))'}} />
    </AbsoluteFill>
  );
};

const label: React.CSSProperties = {display: 'flex', justifyContent: 'space-between', paddingBottom: 14, borderBottom: `3px solid ${WHITE}`, fontFamily: SWISS, fontWeight: 700, fontSize: 30, letterSpacing: '0.1em', textTransform: 'uppercase', color: WHITE};
const top: React.CSSProperties = {position: 'absolute', left: 60, width: 960, top: 108};

const NumberScene: React.FC<{mode: Mode}> = ({mode}) => {
  const frame = useCurrentFrame();
  if (frame >= S2) return null;
  const counted = interpolate(frame, [0, 22], [0.3, 1], out);
  const hit = 42;
  const struck = mode === 'slide' ? interpolate(frame, [hit, hit + 8], [0, 1], out) : interpolate(frame, [hit, hit + 3], [0, 1], clamp);
  return (
    <div style={{...top, opacity: leave(frame, S2, mode)}}>
      <div style={label}>
        <span>Microsoft&apos;s offer for Yahoo</span>
        <span>FEB 2008</span>
      </div>
      <div style={{position: 'relative', display: 'inline-block', marginTop: 30, fontFamily: POSTER, fontWeight: 900, fontSize: 380, lineHeight: 0.9, letterSpacing: '-0.03em', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', color: WHITE}}>
        <span style={{opacity: 1 - 0.5 * struck}}>${(44.6 * counted).toFixed(1)}</span>
        <div style={{position: 'absolute', left: '-3%', right: '-3%', top: '46%', height: 18, background: CORAL, transformOrigin: '0 50%', transform: `scaleX(${struck})`}} />
      </div>
      <div style={{fontFamily: SWISS, fontWeight: 700, fontSize: 96, letterSpacing: '-0.04em', color: WHITE, ...arrive(frame, 6, mode)}}>billion</div>
      <div style={{marginTop: 18, fontFamily: SWISS, fontWeight: 700, fontSize: 96, letterSpacing: '-0.04em', color: CORAL, transformOrigin: '0 50%', ...arrive(frame, hit + 5, mode)}}>Rejected.</div>
    </div>
  );
};

const MARKS = [
  [0.431, 0.5, 0.514, 0.125],
  [0.067, 0.625, 0.307, 0.125],
];

/** Screenshots slide up in every option: only the type differs. */
const ShotScene: React.FC<{mode: Mode}> = ({mode}) => {
  const frame = useCurrentFrame();
  if (frame < S2 || frame >= S3) return null;
  const f = frame - S2;
  const up = interpolate(f, [0, 12], [0, 1], out);
  const gone = interpolate(frame, [S3 - 6, S3], [1, 0], clamp);
  const push = interpolate(f, [16, S3 - S2], [1, 1.07], inOut);
  const [w, h] = [960, 587];
  return (
    <div style={{...top, opacity: Math.min(1, up * 2) * gone, transform: `translateY(${(1 - up) * 90}px)`}}>
      <div style={{...label, marginBottom: 26, ...arrive(f, 0, mode === 'slide' ? 'slide' : 'cut')}}>
        <span>The Herald · 4 May 2008</span>
        <span>SOURCE</span>
      </div>
      <div style={{position: 'relative', width: w, height: h, overflow: 'hidden', outline: `3px solid ${WHITE}`, boxShadow: '0 24px 60px rgba(4,12,40,.5)'}}>
        <div style={{position: 'absolute', inset: 0, transformOrigin: '40% 62%', transform: `scale(${push})`}}>
          <Img src={staticFile('auto-1.png')} style={{width: w, height: h, display: 'block'}} />
          {MARKS.map((m, i) => (
            <div key={i} style={{position: 'absolute', left: m[0] * w, top: m[1] * h, width: m[2] * w * interpolate(f, [14 + i * 8, 24 + i * 8], [0, 1], out), height: m[3] * h, background: CORAL, mixBlendMode: 'multiply'}} />
          ))}
        </div>
      </div>
    </div>
  );
};

const HeadScene: React.FC<{mode: Mode}> = ({mode}) => {
  const frame = useCurrentFrame();
  if (frame < S3) return null;
  const f = frame - S3;
  const lines = ['Sometimes', "you're", 'lucky.'];
  return (
    <div style={{...top, top: 388}}>
      {lines.map((l, i) => (
        <div key={i} style={{fontFamily: POSTER, fontWeight: 900, fontSize: 212, lineHeight: 0.88, letterSpacing: '-0.03em', textTransform: 'uppercase', color: i === 2 ? CORAL : WHITE, transformOrigin: '0 60%', ...arrive(f, 4 + i * (mode === 'slide' ? 4 : 7), mode)}}>
          {l}
        </div>
      ))}
      <div style={{marginTop: 40, height: 3, background: WHITE, transformOrigin: '0 50%', transform: `scaleX(${interpolate(f, [26, 38], [0, 1], out)})`}} />
      <div style={{paddingTop: 16, fontFamily: SWISS, fontWeight: 700, fontSize: 30, letterSpacing: '0.1em', textTransform: 'uppercase', color: WHITE, opacity: interpolate(f, [30, 38], [0, 1], clamp)}}>Microsoft&apos;s CEO, on not buying Yahoo</div>
    </div>
  );
};

/** Caption pages: first frame, last frame, words. The words are spread evenly over the page. */
const PAGES: [number, number, string[]][] = [
  [0, 38, ['Microsoft', 'offered', '$44.6', 'billion.']],
  [40, 76, ["Yahoo's", 'board', 'said', 'no.']],
  [80, 112, ['They', 'saw', 'that', 'price']],
  [114, 148, ['and', 'decided', 'it', 'was', 'too', 'low.']],
  [152, 182, ['And', 'he', 'says,']],
  [184, 220, ['"Sometimes', "you're", 'lucky."']],
];

const Captions: React.FC = () => {
  const frame = useCurrentFrame();
  const page = PAGES.find(([a, b]) => frame >= a && frame <= b);
  if (!page) return null;
  const [a, b, words] = page;
  const each = (b - a) / words.length;
  const now = Math.min(words.length - 1, Math.floor((frame - a) / each));
  const y = interpolate(frame, [S3, S3 + 10], [0.86, 0.8], inOut);
  return (
    <div style={{position: 'absolute', left: 70, width: 940, top: H * y, transform: 'translateY(-50%)', textAlign: 'center', fontFamily: SWISS, fontWeight: 700, fontSize: 76, letterSpacing: '-0.035em', lineHeight: 1.2, color: WHITE, textShadow: '0 2px 5px rgba(4,12,40,.8), 0 0 30px rgba(4,12,40,.6)'}}>
      {words.map((w, i) => (
        <span key={i} style={{color: i === now ? CORAL : WHITE, opacity: i <= now ? 1 : 0.42}}>
          {w}{' '}
        </span>
      ))}
    </div>
  );
};

const Panel: React.FC<{variant: Variant}> = ({variant}) => {
  const frame = useCurrentFrame();
  // With no camera the speaker leaves by the foot of the frame, as in the app now.
  const speakerY = H * (0.3 + 0.7 * interpolate(frame, [S3 - 2, S3 + 9], [0, 1], inOut));
  return (
    <AbsoluteFill style={{overflow: 'hidden'}}>
      <Paper moving={variant.paper} />
      <NumberScene mode={variant.mode} />
      <ShotScene mode={variant.mode} />
      <HeadScene mode={variant.mode} />
      <Video src={staticFile('speaker.webm')} muted style={{position: 'absolute', left: 0, top: 0, width: W, height: H, transform: `translateY(${speakerY}px)`, filter: 'drop-shadow(0 0 34px rgba(4,12,40,.55))'}} />
      <Captions />
    </AbsoluteFill>
  );
};

const OPTIONS: [string, string, Variant][] = [
  ['A · Slides', 'Everything eases in. Paper is still.', {mode: 'slide', paper: false}],
  ['B · Hard cuts', 'Type appears on the beat. Paper is still.', {mode: 'cut', paper: false}],
  ['C · Snap + living paper', 'Type cuts in large and settles. Paper grain moves.', {mode: 'snap', paper: true}],
];
const SCALE = 0.5;
const GAP = 30;
export const SHEET_W = GAP + OPTIONS.length * (W * SCALE + GAP);
export const SHEET_H = 110 + H * SCALE + GAP;

const Sheet: React.FC = () => (
  <AbsoluteFill style={{background: '#1c1c1f'}}>
    {OPTIONS.map(([title, note, variant], i) => (
      <div key={i} style={{position: 'absolute', left: GAP + i * (W * SCALE + GAP), top: 0, width: W * SCALE}}>
        <div style={{height: 110, display: 'flex', flexDirection: 'column', justifyContent: 'center', fontFamily: SWISS, color: '#fff'}}>
          <div style={{fontWeight: 700, fontSize: 30}}>{title}</div>
          <div style={{fontSize: 19, color: '#b9b9bf', marginTop: 4}}>{note}</div>
        </div>
        <div style={{position: 'relative', width: W * SCALE, height: H * SCALE, overflow: 'hidden', borderRadius: 12}}>
          <div style={{position: 'absolute', left: 0, top: 0, width: W, height: H, transformOrigin: '0 0', transform: `scale(${SCALE})`}}>
            <Panel variant={variant} />
          </div>
        </div>
      </div>
    ))}
  </AbsoluteFill>
);

registerRoot(() => <Composition id="Motion" component={Sheet} durationInFrames={TOTAL} fps={30} width={SHEET_W} height={SHEET_H} />);
