import React from 'react';
import {Audio, Video} from '@remotion/media';
import {AbsoluteFill, Composition, Easing, Img, interpolate, registerRoot, staticFile, useCurrentFrame} from 'remotion';
import {FLECKS, GRAIN, MOTTLE} from '../../src/blueprint/paper';

/**
 * A mock of one opening in which nothing holds still, apart from the app. The speaker slams in first, every piece
 * slams in on its own word, and the camera itself punches, whips and jumps to a close-up. The take is the Pepsi 349
 * one, with its own voice and word timings. Nothing in src/ uses this.
 *   npx tsx style-mocks/motion/render.mts hook5.tsx Hook5 hook-kinetic.mp4
 */

const POSTER = '"Avenir Next Condensed", "Helvetica Neue", Arial, sans-serif';
const SWISS = '"Helvetica Neue", Helvetica, Arial, sans-serif';
const BLUE = '#112B63';
const DEEP = '#081737';
const WHITE = '#F3F1EA';
const CORAL = '#FF8A7A';
const W = 1080;
const H = 1920;
/** The words the picture moves on, in frames, as the take says them. */
const IN = 5; // the speaker lands
const LOGO = 9; // "Pepsi once put"
const N40 = 26; // "$40,000"
const PRIZES = 65; // "prizes"
const CAPS = 81; // "bottle caps,"
const ONCE = 97; // "and once someone"
const WON = 123; // "won,"
const THEY = 147; // "they"
const ONLY = 153; // "only"
const GIVEN = 164; // "given"
const HIT = 181; // "$20."
const OUT = 206;
export const TOTAL = 216;
const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const out = {...clamp, easing: Easing.out(Easing.cubic)};
const exp = {...clamp, easing: Easing.out(Easing.exp)};
const ip = (f: number, a: number, b: number, from = 0, to = 1, how: object = clamp) => interpolate(f, [a, b], [from, to], how);
const rnd = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
/** Something thrown at the sheet: it arrives far too big and blurred, and is its own size five frames later. */
const slam = (f: number, at: number, from = 2.6, rot = 0): React.CSSProperties => {
  if (f < at) return {opacity: 0};
  const p = ip(f, at, at + 5, 0, 1, exp);
  return {opacity: Math.min(1, (f - at + 1) / 2), transform: `scale(${1 + (from - 1) * 0.55 * (1 - p)}) rotate(${rot + (1 - p) * 3}deg)`, filter: p < 1 ? `blur(${(5 * (1 - p)).toFixed(1)}px)` : undefined};
};
/** A zoom that jumps on a frame and falls back over the next few. */
const kick = (f: number, at: number, size: number, len = 12) => (f >= at ? size * (1 - ip(f, at, at + len, 0, 1, out)) : 0);
const poster = (size: number, color = WHITE): React.CSSProperties => ({fontFamily: POSTER, fontWeight: 900, fontSize: size, lineHeight: 0.9, letterSpacing: '-0.03em', whiteSpace: 'nowrap', textTransform: 'uppercase', color});
const small: React.CSSProperties = {fontFamily: SWISS, fontWeight: 700, fontSize: 22, letterSpacing: '0.1em', textTransform: 'uppercase', whiteSpace: 'nowrap', color: WHITE};
const print: React.CSSProperties = {position: 'absolute', background: WHITE, padding: 12, boxShadow: '0 30px 70px rgba(4,12,40,.65)'};

const Paper: React.FC = () => {
  const frame = useCurrentFrame();
  const tick = Math.floor(frame / 2);
  const grid = 'linear-gradient(rgba(255,255,255,.11) 2px, transparent 2px), linear-gradient(90deg, rgba(255,255,255,.11) 2px, transparent 2px), linear-gradient(rgba(255,255,255,.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.04) 1px, transparent 1px)';
  // Bigger than the frame, so the camera can be thrown about without showing an edge.
  return (
    <div style={{position: 'absolute', left: -900, top: -900, width: W + 1800, height: H + 1800, backgroundColor: BLUE}}>
      <AbsoluteFill style={{backgroundImage: `${FLECKS}, ${MOTTLE}, ${grid}`, backgroundSize: 'auto, auto, 240px 240px, 240px 240px, 48px 48px, 48px 48px', backgroundPosition: '0 0, 0 0, 60px 60px, 60px 60px, 60px 60px, 60px 60px'}} />
      <AbsoluteFill style={{backgroundImage: GRAIN, backgroundPosition: `${Math.round(rnd(tick) * 400)}px ${Math.round(rnd(tick + 9) * 400)}px`, mixBlendMode: 'soft-light'}} />
    </div>
  );
};

/** The first pile: the logo, the prize thrown over it, the advertisement thrown over that. It is whipped off as the line turns. */
const Pile: React.FC<{f: number}> = ({f}) => {
  const off = ip(f, ONCE - 2, ONCE + 5, 0, 1, {...clamp, easing: Easing.in(Easing.quad)});
  if (off >= 1) return null;
  const pushed = ip(f, N40, N40 + 5, 0, 1, exp);
  const count = Math.round((40000 * ip(f, N40, N40 + 9, 0.55, 1, out)) / 100) * 100;
  return (
    <div style={{position: 'absolute', inset: 0, transform: `translateX(${-1500 * off}px) skewX(${14 * off}deg)`, filter: off > 0 ? `blur(${18 * off}px)` : undefined}}>
      <div style={{position: 'absolute', left: 305, top: 230, width: 470, height: 470, transformOrigin: '50% 50%', transform: `translate(${-150 * pushed}px, ${-70 * pushed}px) scale(${1 - 0.14 * pushed})`, filter: `brightness(${1 - 0.4 * pushed})`}}>
        <div style={{...print, left: 0, top: 0, width: 470, height: 470, transformOrigin: '50% 50%', ...slam(f, LOGO, 3, -7)}}>
          <Img src={staticFile('pepsi-logo.jpg')} style={{width: 446, height: 446, display: 'block', objectFit: 'cover'}} />
        </div>
      </div>
      <div style={{position: 'absolute', left: 0, width: W, top: 420, textAlign: 'center', transformOrigin: '50% 50%', ...slam(f, N40, 3.2, -4)}}>
        <div style={{...poster(246), fontVariantNumeric: 'tabular-nums', textShadow: '0 14px 60px rgba(4,12,40,.85)'}}>${count.toLocaleString('en-US')}</div>
      </div>
      <div style={{position: 'absolute', left: 0, width: W, top: 652, textAlign: 'center', transformOrigin: '50% 50%', ...slam(f, PRIZES, 1.8, -4)}}>
        <div style={{...poster(150, CORAL), textShadow: '0 8px 30px rgba(4,12,40,.8)'}}>in prizes</div>
      </div>
      <div style={{...print, left: 580, top: 150, width: 440, height: 262, transformOrigin: '50% 50%', ...slam(f, CAPS, 2.8, 6)}}>
        <div style={{position: 'relative', width: 416, height: 204, overflow: 'hidden'}}>
          <Video src={staticFile('pepsi-ad.mp4')} muted loop trimBefore={22} objectFit="cover" style={{position: 'absolute', inset: 0, width: '100%', height: '100%'}} />
        </div>
        <div style={{...small, color: DEEP, fontSize: 18, marginTop: 8}}>Pepsi's own ad · 1992</div>
      </div>
    </div>
  );
};

/** The turn: the camera is in the speaker's face, and the word is stamped over their head. */
const Stamp: React.FC<{f: number}> = ({f}) => {
  if (f < WON || f >= HIT) return null;
  const gone = ip(f, THEY - 2, THEY + 4, 0, 1, {...clamp, easing: Easing.in(Easing.quad)});
  return (
    <div style={{position: 'absolute', left: 0, width: W, top: 250, display: 'flex', justifyContent: 'center', transform: `translateY(${-900 * gone}px)`}}>
      <div style={{transformOrigin: '50% 50%', ...slam(f, WON, 3.4, -9)}}>
        <div style={{...poster(200, CORAL), padding: '16px 30px 4px', border: `14px solid ${CORAL}`, textShadow: '0 10px 40px rgba(4,12,40,.7)'}}>Winner</div>
      </div>
    </div>
  );
};

/** The answer: three words thrown down one at a time, then the figure under them. */
const Answer: React.FC<{f: number}> = ({f}) => {
  if (f < THEY) return null;
  const hit = ip(f, HIT, HIT + 5, 0, 1, exp);
  return (
    <div style={{position: 'absolute', inset: 0}}>
      <div style={{position: 'absolute', left: 0, width: W, top: 250, display: 'flex', justifyContent: 'center', gap: 30, transformOrigin: '50% 0', transform: `scale(${1 - 0.3 * hit})`}}>
        {([['They', THEY], ['only', ONLY], ['got', GIVEN]] as [string, number][]).map(([w, at]) => (
          <div key={w} style={{transformOrigin: '50% 60%', ...slam(f, at, 2.4, -3)}}>
            <div style={{...poster(152, w === 'only' ? CORAL : WHITE), textShadow: '0 8px 30px rgba(4,12,40,.8)'}}>{w}</div>
          </div>
        ))}
      </div>
      <div style={{position: 'absolute', left: 0, width: W, top: 340, textAlign: 'center', transformOrigin: '50% 55%', ...slam(f, HIT, 4, -5)}}>
        <div style={{...poster(560, CORAL), textShadow: '0 16px 70px rgba(4,12,40,.8)'}}>$20</div>
      </div>
    </div>
  );
};

/** The captions, a clause at a time, each word at the frame it is said. */
const PAGES: [string, number][][] = [
  [['Pepsi', 2], ['once', 9], ['put', 17], ['$40,000', 26]],
  [['in', 35], ['prizes', 65], ['on', 73], ['bottle', 81], ['caps,', 89]],
  [['and', 97], ['once', 105], ['someone', 113], ['won,', 123]],
  [['they', 147], ['were', 150], ['only', 153], ['given', 164], ['$20.', 181]],
];
const Captions: React.FC = () => {
  const frame = useCurrentFrame();
  const k = PAGES.reduce((best, p, i) => (frame >= p[0][1] - 2 ? i : best), 0);
  return (
    <div style={{position: 'absolute', left: 70, width: 940, top: H * 0.875, transform: 'translateY(-50%)', textAlign: 'center', fontFamily: SWISS, fontWeight: 700, fontSize: 76, letterSpacing: '-0.035em', lineHeight: 1.2, color: WHITE, textShadow: '0 2px 5px rgba(4,12,40,.8), 0 0 30px rgba(4,12,40,.6)'}}>
      {PAGES[k].map(([w, at], i) => {
        const next = PAGES[k][i + 1]?.[1] ?? Infinity;
        return (
          <span key={i} style={{color: frame >= at && frame < next ? CORAL : WHITE, opacity: frame >= at ? 1 : 0.42}}>
            {w}{' '}
          </span>
        );
      })}
    </div>
  );
};

const Reel: React.FC = () => {
  const f = useCurrentFrame();
  const hard = {...clamp, easing: Easing.out(Easing.exp)};
  // The speaker: thrown in from far too close, ducked under the prize, pulled up into a close-up for the turn, set back for the answer.
  const s = interpolate(f, [0, IN, N40, N40 + 5, ONCE, ONCE + 6, THEY, THEY + 6, TOTAL], [1.8, 1, 1, 1, 1, 1.14, 1.14, 1, 1], hard) + kick(f, HIT, 0.05, 16);
  const y = interpolate(f, [0, IN, N40, N40 + 5, ONCE, ONCE + 6, THEY, THEY + 6, TOTAL], [-120, 0, 0, 120, 120, -90, -90, 120, 120], hard);
  const rot = interpolate(f, [0, IN, ONCE, ONCE + 6, THEY, THEY + 6], [-5, 0, 0, 1.5, 1.5, 0], hard);
  // The camera over all of it: always closing a little, kicked on every hit, tilted by them, and thrown sideways on the turn.
  const z = 1 + 0.07 * ip(f, IN, ONCE, 0, 1) + 0.06 * ip(f, HIT, TOTAL, 0, 1) + kick(f, N40, 0.05) + kick(f, WON, 0.04) + kick(f, HIT, 0.09, 14);
  const tilt = 0;
  const whip = kick(f, ONCE, 120, 7) - kick(f, THEY, 120, 7);
  // No shake: the camera only pushes in and slides.
  const cx = whip;
  const cy = 0;
  const smear = Math.abs(whip) > 30 ? Math.min(6, Math.abs(whip) / 18) : 0;
  const leave = ip(f, OUT, TOTAL, 0, 1, {...clamp, easing: Easing.in(Easing.cubic)});
  return (
    <AbsoluteFill style={{overflow: 'hidden', backgroundColor: BLUE}}>
      <div style={{position: 'absolute', inset: 0, transformOrigin: '50% 42%', transform: `translate(${cx.toFixed(1)}px, ${cy.toFixed(1)}px) scale(${z.toFixed(4)}) rotate(${tilt.toFixed(2)}deg)`, filter: smear ? `blur(${smear.toFixed(1)}px)` : undefined}}>
        <Paper />
        <div style={{position: 'absolute', inset: 0, transform: leave ? `translateX(${-1300 * leave}px)` : undefined, filter: leave ? `blur(${14 * leave}px)` : undefined}}>
          <Pile f={f} />
          <Answer f={f} />
        </div>
        <Video src={staticFile('pepsi-speaker.webm')} muted style={{position: 'absolute', left: 0, top: 0, width: W, height: H, transformOrigin: '50% 58%', transform: `translateY(${(H * 0.3 + y).toFixed(1)}px) rotate(${rot.toFixed(2)}deg) scale(${s.toFixed(4)})`, filter: `drop-shadow(0 0 34px rgba(4,12,40,.55))${f < IN ? ` blur(${(3 * (IN - f)).toFixed(0)}px)` : ''}`}} />
        <Stamp f={f} />
      </div>
      <Captions />
      <Audio src={staticFile('pepsi-voice.wav')} />
    </AbsoluteFill>
  );
};

registerRoot(() => <Composition id="Hook5" component={Reel} durationInFrames={TOTAL} fps={30} width={W} height={H} />);
