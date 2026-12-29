import React from 'react';
import {Audio, Video} from '@remotion/media';
import {AbsoluteFill, Composition, Easing, Img, interpolate, registerRoot, staticFile, useCurrentFrame} from 'remotion';
import {FLECKS, GRAIN, MOTTLE} from '../../src/blueprint/paper';

/**
 * A mock of three openings that are large and moving from the first frame, apart from the app. The take is the
 * Pepsi 349 one, with its own voice and its own word timings. Nothing in src/ uses this.
 *   npx tsx style-mocks/motion/render.mts hook4.tsx Hook4 hook-big-options.mp4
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
const N40 = 26; // "$40,000"
const PRIZES = 65; // "prizes"
const CAPS = 81; // "bottle caps,"
const ONCE = 97; // "and once someone"
const WON = 123; // "won,"
const THEY = 150; // "they were only given"
const HIT = 181; // "$20."
const OUT = 204;
export const TOTAL = 216;
const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const out = {...clamp, easing: Easing.out(Easing.cubic)};
const exp = {...clamp, easing: Easing.out(Easing.exp)};
const ip = (f: number, a: number, b: number, from = 0, to = 1, how: object = clamp) => interpolate(f, [a, b], [from, to], how);
const rnd = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const snap = (f: number, at: number, from = 1.14): React.CSSProperties => (f < at ? {opacity: 0} : {opacity: 1, transform: `scale(${ip(f, at, at + 5, from, 1, out)})`});
const shake = (f: number, at: number, size = 22) => (f >= at && f < at + 10 ? (rnd(f) - 0.5) * size * (1 - (f - at) / 10) : 0);
const poster = (size: number, color = WHITE): React.CSSProperties => ({fontFamily: POSTER, fontWeight: 900, fontSize: size, lineHeight: 0.9, letterSpacing: '-0.03em', whiteSpace: 'nowrap', textTransform: 'uppercase', color});
const small: React.CSSProperties = {fontFamily: SWISS, fontWeight: 700, fontSize: 26, letterSpacing: '0.1em', textTransform: 'uppercase', whiteSpace: 'nowrap', color: WHITE};
const flash = (f: number, at: number, strength = 0.55) => (f >= at && f < at + 3 ? <div style={{position: 'absolute', inset: 0, background: WHITE, opacity: strength}} /> : null);
/** How the whole opening leaves: thrown off to the left as the first scene comes in. */
const thrown = (f: number): React.CSSProperties => {
  const p = ip(f, OUT, TOTAL, 0, 1, {...clamp, easing: Easing.in(Easing.cubic)});
  return p > 0 ? {transform: `translateX(${-1300 * p}px)`, filter: `blur(${14 * p}px)`} : {};
};

const Paper: React.FC = () => {
  const frame = useCurrentFrame();
  const tick = Math.floor(frame / 2);
  const grid = 'linear-gradient(rgba(255,255,255,.11) 2px, transparent 2px), linear-gradient(90deg, rgba(255,255,255,.11) 2px, transparent 2px), linear-gradient(rgba(255,255,255,.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.04) 1px, transparent 1px)';
  return (
    <AbsoluteFill style={{backgroundColor: BLUE}}>
      <AbsoluteFill style={{backgroundImage: `${FLECKS}, ${MOTTLE}, ${grid}`, backgroundSize: 'auto, auto, 240px 240px, 240px 240px, 48px 48px, 48px 48px', backgroundPosition: '0 0, 0 0, 60px 60px, 60px 60px, 60px 60px, 60px 60px'}} />
      <AbsoluteFill style={{backgroundImage: GRAIN, backgroundPosition: `${Math.round(rnd(tick) * 400)}px ${Math.round(rnd(tick + 9) * 400)}px`, mixBlendMode: 'soft-light'}} />
    </AbsoluteFill>
  );
};

/**
 * A · The slam. The prize is counting up across the whole width from the first frame, and what was paid sits
 * under it behind a bar: the question is on screen before a word is said. On "$20" the bar bursts, the prize
 * is struck out and thrown small, and the $20 takes the frame.
 */
const Slam: React.FC<{f: number}> = ({f}) => {
  const count = Math.round((40000 * ip(f, 0, N40, 0.08, 1, out)) / 100) * 100;
  const hit = ip(f, HIT, HIT + 6, 0, 1, exp);
  const sx = shake(f, N40, 16) + shake(f, HIT, 34);
  const sy = shake(f + 3, N40, 16) + shake(f + 3, HIT, 34);
  return (
    <div style={{position: 'absolute', inset: 0, ...thrown(f)}}>
      <div style={{position: 'absolute', inset: 0, transform: `translate(${sx}px, ${sy}px)`}}>
        <div style={{...small, position: 'absolute', left: 50, top: 66, opacity: 0.85}}>Pepsi · The Philippines · 1992</div>
        <div style={{position: 'absolute', left: 44, top: 112, transformOrigin: '0 0', transform: `scale(${1 - 0.56 * hit}) translateY(${-8 * hit}px)`, opacity: 1 - 0.45 * hit}}>
          <div style={{position: 'relative', display: 'inline-block'}}>
            <div style={{...poster(264), fontVariantNumeric: 'tabular-nums', transformOrigin: '0 60%', transform: `scale(${f < N40 ? 0.96 : ip(f, N40, N40 + 5, 1.1, 1, out)})`}}>${count.toLocaleString('en-US')}</div>
            <div style={{position: 'absolute', left: -10, right: -10, top: '44%', height: 22, background: CORAL, transformOrigin: '0 50%', transform: `scaleX(${ip(f, HIT, HIT + 5, 0, 1, out)}) rotate(-2deg)`}} />
          </div>
          <div style={{...poster(150, CORAL), marginTop: 6, transformOrigin: '0 60%', ...snap(f, PRIZES)}}>on a bottle cap</div>
        </div>
        <div style={{position: 'absolute', left: 48, top: 520, display: 'flex', alignItems: 'center', gap: 26, opacity: 1 - hit}}>
          <div style={{...poster(150)}}>They paid</div>
          <div style={{width: 330, height: 138, background: CORAL, transform: `rotate(-1.5deg) scale(${f >= WON && f < WON + 8 ? ip(f, WON, WON + 8, 1.14, 1, out) : 1})`, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
            <div style={{...poster(124, DEEP)}}>?</div>
          </div>
        </div>
        {f >= HIT ? (
          <div style={{position: 'absolute', left: 30, top: 214, transformOrigin: '36% 55%', transform: `scale(${ip(f, HIT, HIT + 6, 2.3, 1, exp)}) rotate(-3deg)`}}>
            <div style={{...poster(540, CORAL), textShadow: '0 14px 60px rgba(4,12,40,.75)'}}>$20</div>
            <div style={{...poster(120), marginTop: -24, marginLeft: 12, textShadow: '0 8px 30px rgba(4,12,40,.8)', ...snap(f, HIT + 8)}}>what they got</div>
          </div>
        ) : null}
      </div>
      {flash(f, N40, 0.25)}
      {flash(f, HIT)}
    </div>
  );
};

/**
 * B · Footage first. The reel opens inside Pepsi's own advertisement: it fills the whole frame behind the speaker,
 * with the prize set across it. As the line turns the camera pulls back, the footage becomes a print on the
 * sheet, and the $20 is stamped over it.
 */
const Footage: React.FC<{f: number}> = ({f}) => {
  const back = ip(f, ONCE, ONCE + 18, 0, 1, {...clamp, easing: Easing.inOut(Easing.cubic)});
  const box = {left: 60 * back, top: 132 * back, width: W - 120 * back, height: H - (H - 560) * back};
  const hit = ip(f, HIT, HIT + 6, 0, 1, out);
  return (
    <div style={{position: 'absolute', inset: 0, ...thrown(f)}}>
      <div style={{position: 'absolute', ...box, overflow: 'hidden', outline: back > 0.02 ? `3px solid ${WHITE}` : undefined, boxShadow: back > 0.02 ? '0 26px 70px rgba(4,12,40,.6)' : undefined, transform: `rotate(${-2 * back}deg) translate(${shake(f, HIT)}px, ${shake(f + 3, HIT)}px)`}}>
        <Video src={staticFile('pepsi-ad.mp4')} muted loop trimBefore={18} objectFit="cover" style={{position: 'absolute', inset: 0, width: '100%', height: '100%', transform: `scale(${1.02 + 0.1 * (f / TOTAL) + (f >= N40 ? 0.04 : 0)})`, filter: `saturate(1.15) contrast(1.08) brightness(${1 - 0.28 * hit})`}} />
        <div style={{position: 'absolute', inset: 0, background: `linear-gradient(rgba(8,23,55,${0.42 * (1 - back)}), rgba(8,23,55,${0.2 * (1 - back)}) 34%, rgba(8,23,55,${0.55 * (1 - back)}) 62%, rgba(8,23,55,${0.9 * (1 - back)}))`}} />
        {flash(f, 0, 0.5)}
        {flash(f, N40, 0.3)}
        {flash(f, HIT)}
        <div style={{position: 'absolute', left: 0, right: 0, bottom: 0, padding: '8px 14px', background: DEEP, ...small, fontSize: 20, opacity: back}}>Pepsi TV advertisement · 1992</div>
      </div>
      <div style={{position: 'absolute', left: 44, top: 96, opacity: 1 - ip(f, ONCE - 2, ONCE + 6)}}>
        <div style={{...small, marginBottom: 14, marginLeft: 6}}>Pepsi's own ad · 1992</div>
        <div style={{...poster(264), textShadow: '0 10px 50px rgba(4,12,40,.7)', transformOrigin: '0 60%', transform: `scale(${f < N40 ? ip(f, 0, 6, 1.5, 1, exp) : ip(f, N40, N40 + 5, 1.1, 1, out)})`}}>$40,000</div>
        <div style={{...poster(150, CORAL), marginTop: 4, textShadow: '0 8px 30px rgba(4,12,40,.7)', transformOrigin: '0 60%', ...snap(f, PRIZES)}}>on a bottle cap</div>
      </div>
      {f >= HIT ? (
        <div style={{position: 'absolute', left: 60, top: 206, transformOrigin: '36% 55%', transform: `scale(${ip(f, HIT, HIT + 6, 2.2, 1, exp)}) rotate(-4deg)`}}>
          <div style={{...poster(520, CORAL), textShadow: '0 14px 60px rgba(4,12,40,.85)'}}>$20</div>
          <div style={{...poster(120), marginTop: -22, marginLeft: 10, textShadow: '0 8px 30px rgba(4,12,40,.85)', ...snap(f, HIT + 8)}}>what they got</div>
        </div>
      ) : null}
    </div>
  );
};

/**
 * C · The receipt. The page is the picture: the headline runs across the frame large enough to read, and the
 * camera reads along it. On the turn the paragraph that settles it is thrown over the top, a pen runs along the
 * sentence as it is said, and on "$20" the camera jumps into the figure itself.
 */
const HEAD_MARK = [0.3305, 0.2514, 0.2933, 0.1073];
const PASS_MARKS = [[0.0683, 0.7095, 0.8248, 0.0905], [0.0159, 0.7952, 0.0898, 0.0905]];
const Receipt: React.FC<{f: number}> = ({f}) => {
  // The headline, 1800 by 708 as captured, set at 1.3 times its size: its capitals are about 60 px tall.
  const [hw, hh] = [1800 * 1.3, 708 * 1.3];
  const read = ip(f, 4, ONCE, 0, 1, {...clamp, easing: Easing.inOut(Easing.quad)});
  const page = ip(f, ONCE, ONCE + 9, 0, 1, {...clamp, easing: Easing.out(Easing.back(1.2))});
  // The paragraph, 628 by 420 as captured, set a little wider than its window: its right margin is bare.
  const [pw, ph] = [1120, 749];
  const jump = ip(f, HIT, HIT + 6, 0, 1, exp);
  const zoom = 1 + 0.06 * ip(f, ONCE, HIT, 0, 1) + 1.5 * jump;
  return (
    <div style={{position: 'absolute', inset: 0, ...thrown(f)}}>
      <div style={{position: 'absolute', left: -20, top: 84, width: W + 40, height: 380, overflow: 'hidden', background: '#fff', boxShadow: '0 26px 70px rgba(4,12,40,.6)', transform: `rotate(-1.6deg) scale(${ip(f, 0, 7, 1.25, 1, exp) * (1 - 0.06 * page)})`, filter: `brightness(${1 - 0.45 * page})`}}>
        <div style={{position: 'absolute', left: 30 - (hw - W - 260) * read, top: -150, width: hw, height: hh}}>
          <Img src={staticFile('pepsi-headline.png')} style={{width: hw, height: hh, display: 'block'}} />
          <div style={{position: 'absolute', left: HEAD_MARK[0] * hw, top: HEAD_MARK[1] * hh, width: HEAD_MARK[2] * hw * ip(f, N40 - 6, N40 + 6, 0, 1, out), height: HEAD_MARK[3] * hh, background: CORAL, mixBlendMode: 'multiply'}} />
        </div>
        <div style={{position: 'absolute', left: 20, right: 20, bottom: 0, padding: '8px 14px', background: DEEP, ...small, fontSize: 20}}>The Seattle Times · 26 July 1993</div>
      </div>
      <div style={{position: 'absolute', left: 48, top: 500, opacity: 1 - page}}>
        <div style={{...poster(170), transformOrigin: '0 60%', ...snap(f, N40)}}>$40,000 prize</div>
      </div>
      <div style={{position: 'absolute', left: 40, top: 150, width: 1000, height: 470, overflow: 'hidden', background: '#fff', outline: `3px solid ${WHITE}`, boxShadow: '0 30px 80px rgba(4,12,40,.7)', opacity: page > 0 ? 1 : 0, transform: `translateX(${(1 - page) * 1100}px) rotate(${3 - 2 * page}deg) translate(${shake(f, HIT, 26)}px, ${shake(f + 3, HIT, 26)}px)`}}>
        <div style={{position: 'absolute', left: -20, top: -309, width: pw, height: ph, transformOrigin: '27% 76%', transform: `scale(${zoom})`}}>
          <Img src={staticFile('pepsi-passage.png')} style={{width: pw, height: ph, display: 'block'}} />
          {PASS_MARKS.map((m, i) => (
            <div key={i} style={{position: 'absolute', left: m[0] * pw, top: m[1] * ph, width: m[2] * pw * ip(f, THEY + i * 22, (i ? HIT + 4 : HIT - 6), 0, 1, out), height: m[3] * ph, background: CORAL, mixBlendMode: 'multiply'}} />
          ))}
        </div>
        {flash(f, HIT, 0.4)}
        <div style={{position: 'absolute', left: 0, right: 0, bottom: 0, padding: '8px 14px', background: DEEP, ...small, fontSize: 20}}>The Seattle Times · 26 July 1993</div>
      </div>
      {f >= HIT + 6 ? <div style={{position: 'absolute', left: 48, top: 632, ...poster(104, CORAL), textShadow: '0 8px 30px rgba(4,12,40,.8)', transformOrigin: '0 60%', ...snap(f, HIT + 6)}}>what they got</div> : null}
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
  if (frame > OUT + 8) return null;
  return (
    <div style={{position: 'absolute', left: 70, width: 940, top: H * 0.78, transform: 'translateY(-50%)', textAlign: 'center', fontFamily: SWISS, fontWeight: 700, fontSize: 76, letterSpacing: '-0.035em', lineHeight: 1.2, color: WHITE, textShadow: '0 2px 5px rgba(4,12,40,.8), 0 0 30px rgba(4,12,40,.6)'}}>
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

const VIEWS = {slam: Slam, footage: Footage, receipt: Receipt};
const Panel: React.FC<{kind: keyof typeof VIEWS}> = ({kind}) => {
  const frame = useCurrentFrame();
  const View = VIEWS[kind];
  // The speaker takes the big moments too: a small push on the first figure, a harder one on the second.
  const punch = 1 + 0.03 * ip(frame, N40, N40 + 4, 0, 1, out) * ip(frame, N40 + 14, N40 + 26, 1, 0) + 0.08 * ip(frame, HIT, HIT + 4, 0, 1, out) * ip(frame, HIT + 22, HIT + 36, 1, 0.4);
  return (
    <AbsoluteFill style={{overflow: 'hidden'}}>
      <Paper />
      <View f={frame} />
      <Video src={staticFile('pepsi-speaker.webm')} muted style={{position: 'absolute', left: 0, top: 0, width: W, height: H, transformOrigin: '50% 60%', transform: `translateY(${H * 0.3}px) scale(${punch})`, filter: 'drop-shadow(0 0 34px rgba(4,12,40,.55))'}} />
      <Captions />
    </AbsoluteFill>
  );
};

const OPTIONS: [string, string, keyof typeof VIEWS][] = [
  ['A · The slam', 'The prize counts up across the frame from frame one, what they paid is hidden. On "$20" it takes over.', 'slam'],
  ['B · Footage first', "Opens inside Pepsi's own ad, full frame. The camera pulls back, it becomes a print, $20 is stamped on it.", 'footage'],
  ['C · The receipt', 'The page is the picture: the camera reads the headline, the proof is thrown over it, then jumps into the $20.', 'receipt'],
];
const SCALE = 0.5;
const GAP = 30;
const SHEET_W = GAP + OPTIONS.length * (W * SCALE + GAP);
const SHEET_H = 130 + H * SCALE + GAP;

const Sheet: React.FC = () => (
  <AbsoluteFill style={{background: '#1c1c1f'}}>
    <Audio src={staticFile('pepsi-voice.wav')} />
    {OPTIONS.map(([title, note, kind], i) => (
      <div key={i} style={{position: 'absolute', left: GAP + i * (W * SCALE + GAP), top: 0, width: W * SCALE}}>
        <div style={{height: 130, display: 'flex', flexDirection: 'column', justifyContent: 'center', fontFamily: SWISS, color: '#fff'}}>
          <div style={{fontWeight: 700, fontSize: 30}}>{title}</div>
          <div style={{fontSize: 18, color: '#b9b9bf', marginTop: 4, lineHeight: 1.25}}>{note}</div>
        </div>
        <div style={{position: 'relative', width: W * SCALE, height: H * SCALE, overflow: 'hidden', borderRadius: 12}}>
          <div style={{position: 'absolute', left: 0, top: 0, width: W, height: H, transformOrigin: '0 0', transform: `scale(${SCALE})`}}>
            <Panel kind={kind} />
          </div>
        </div>
      </div>
    ))}
  </AbsoluteFill>
);

/** One opening on its own, at full size. */
const solo = (kind: keyof typeof VIEWS): React.FC => () => (
  <AbsoluteFill>
    <Audio src={staticFile('pepsi-voice.wav')} />
    <Panel kind={kind} />
  </AbsoluteFill>
);

registerRoot(() => (
  <>
    <Composition id="Hook4" component={Sheet} durationInFrames={TOTAL} fps={30} width={SHEET_W} height={SHEET_H} />
    <Composition id="Slam" component={solo('slam')} durationInFrames={TOTAL} fps={30} width={W} height={H} />
    <Composition id="Footage" component={solo('footage')} durationInFrames={TOTAL} fps={30} width={W} height={H} />
    <Composition id="Receipt" component={solo('receipt')} durationInFrames={TOTAL} fps={30} width={W} height={H} />
  </>
));
