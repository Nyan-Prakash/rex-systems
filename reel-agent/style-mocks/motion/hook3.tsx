import React from 'react';
import {Video} from '@remotion/media';
import {AbsoluteFill, Composition, Easing, Img, interpolate, registerRoot, staticFile, useCurrentFrame} from 'remotion';
import {FLECKS, GRAIN, MOTTLE} from '../../src/blueprint/paper';

/**
 * A mock of three openings that lead with a photo and never hold still, apart from the app. Each is a template:
 * one photo of the subject, two short lines, one figure, and optionally one page of proof. All of it sits above
 * the speaker's head. The story here is Pets.com; nothing in src/ uses this.
 */

const POSTER = '"Avenir Next Condensed", "Helvetica Neue", Arial, sans-serif';
const SWISS = '"Helvetica Neue", Helvetica, Arial, sans-serif';
const BLUE = '#112B63';
const DEEP = '#081737';
const WHITE = '#F3F1EA';
const CORAL = '#FF8A7A';
const W = 1080;
const H = 1920;
/** The words the picture moves on, in frames: the setup, the turn, the figure, and the way out. */
const SAY = 40;
const TURN = 82;
const HIT = 146;
const OUT = 186;
export const TOTAL = 198;
const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const out = {...clamp, easing: Easing.out(Easing.cubic)};
const ip = (f: number, a: number, b: number, from = 0, to = 1, how: object = clamp) => interpolate(f, [a, b], [from, to], how);
const rnd = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const snap = (f: number, at: number, from = 1.12): React.CSSProperties => (f < at ? {opacity: 0} : {opacity: 1, transform: `scale(${ip(f, at, at + 5, from, 1, out)})`});
const shake = (f: number, at: number, size = 22) => (f >= at && f < at + 10 ? (rnd(f) - 0.5) * size * (1 - (f - at) / 10) : 0);
const poster = (size: number, color = WHITE): React.CSSProperties => ({fontFamily: POSTER, fontWeight: 900, fontSize: size, lineHeight: 0.9, letterSpacing: '-0.03em', whiteSpace: 'nowrap', textTransform: 'uppercase', color});
const small: React.CSSProperties = {fontFamily: SWISS, fontWeight: 700, fontSize: 26, letterSpacing: '0.1em', textTransform: 'uppercase', whiteSpace: 'nowrap', color: WHITE};
/** The figure, counted up over a few frames from `at`. */
const counted = (f: number, at: number) => `$${Math.round(82 * ip(f, at, at + 9, 0.35, 1, out))}`;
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
 * A · The wall. The photo is the whole top of the frame, bled to its edges, and the camera never stops closing on it.
 * The lines are set over it as they are said; on the figure the photo jumps closer and the number is stamped across it.
 */
const Wall: React.FC<{f: number}> = ({f}) => {
  const tall = 800;
  const punch = f >= HIT ? 0.1 * (1 - ip(f, HIT, HIT + 14, 0, 0.45, out)) : 0;
  const z = 1.06 + 0.2 * (f / TOTAL) + (f >= TURN ? 0.05 : 0) + punch;
  const lines = ip(f, HIT - 4, HIT, 1, 0);
  return (
    <div style={{position: 'absolute', inset: 0, ...thrown(f)}}>
      <div style={{position: 'absolute', left: 0, top: 0, width: W, height: tall, overflow: 'hidden', transform: `translate(${shake(f, HIT)}px, ${shake(f + 3, HIT)}px)`}}>
        <Img src={staticFile('puppet.png')} style={{position: 'absolute', left: 0, top: 0, width: W, height: tall, objectFit: 'cover', transformOrigin: '62% 42%', transform: `scale(${z}) translateX(${-30 * (f / TOTAL)}px)`}} />
        <div style={{position: 'absolute', inset: 0, background: `linear-gradient(rgba(8,23,55,.15), rgba(8,23,55,${0.2 + 0.35 * ip(f, SAY - 6, SAY)}) 45%, ${BLUE} 97%)`}} />
        {f >= HIT && f < HIT + 3 ? <div style={{position: 'absolute', inset: 0, background: WHITE, opacity: 0.55}} /> : null}
      </div>
      <div style={{...small, position: 'absolute', left: 44, top: 40, opacity: 0.85}}>Pets.com · 2000</div>
      <div style={{...small, position: 'absolute', right: 44, top: 40, opacity: 0.6, fontSize: 20}}>Bob Riha / Getty</div>
      <div style={{position: 'absolute', left: 48, top: 372, opacity: lines}}>
        <div style={{...poster(176), transformOrigin: '0 60%', ...snap(f, SAY)}}>Lose money</div>
        <div style={{...poster(176, CORAL), transformOrigin: '0 60%', ...snap(f, TURN)}}>for 4 years</div>
      </div>
      {f >= HIT ? (
        <div style={{position: 'absolute', left: 40, top: 300, transformOrigin: '30% 55%', transform: `scale(${ip(f, HIT, HIT + 6, 1.9, 1, {...clamp, easing: Easing.out(Easing.exp)})}) rotate(-3deg)`}}>
          <div style={{...poster(430), fontVariantNumeric: 'tabular-nums', textShadow: '0 10px 50px rgba(4,12,40,.7)'}}>{counted(f, HIT)}</div>
          <div style={{...poster(200, CORAL), marginTop: -8, ...snap(f, HIT + 8)}}>million</div>
        </div>
      ) : null}
    </div>
  );
};

/**
 * B · Three looks. The same photo, cut to on the beat three times, each time closer and on a different part of it,
 * and drifting between cuts. A coral band under it carries the line, and the figure wipes across it.
 */
const LOOKS: [number, string, number, string][] = [
  [0, '50% 45%', 1.04, 'Pets.com · 2000'],
  [SAY, '12% 14%', 2.5, 'Told investors'],
  [TURN, '60% 44%', 2.05, '4 years of losses'],
  [HIT, '58% 50%', 1.25, 'They got'],
];
const Looks: React.FC<{f: number}> = ({f}) => {
  const k = LOOKS.reduce((best, l, i) => (f >= l[0] ? i : best), 0);
  const [at, origin, zoom, line] = LOOKS[k];
  const tall = 560;
  const drift = 1 + 0.07 * ((f - at) / 45);
  const band = ip(f, HIT, HIT + 7, 0, 1, out);
  return (
    <div style={{position: 'absolute', inset: 0, ...thrown(f)}}>
      <div style={{position: 'absolute', left: 60, top: 88, width: 960, display: 'flex', justifyContent: 'space-between', paddingBottom: 12, borderBottom: `3px solid ${WHITE}`, ...small}}>
        <span>The sock puppet</span>
        <span style={{opacity: 0.7}}>0{Math.min(3, k + 1)} / 03</span>
      </div>
      <div style={{position: 'absolute', left: 60, top: 150, width: 960, height: tall, overflow: 'hidden', outline: `3px solid ${WHITE}`, boxShadow: '0 24px 60px rgba(4,12,40,.5)', transform: `translate(${shake(f, at, 14)}px, ${shake(f + 5, at, 14)}px)`}}>
        <Img src={staticFile('puppet.png')} style={{width: 960, height: tall, objectFit: 'cover', transformOrigin: origin, transform: `scale(${zoom * drift})`}} />
        {f - at < 2 ? <div style={{position: 'absolute', inset: 0, background: WHITE, opacity: 0.7}} /> : null}
      </div>
      <div style={{position: 'absolute', left: 60, top: 150 + tall - 4, width: 960, height: 150, background: DEEP, outline: `3px solid ${WHITE}`, overflow: 'hidden'}}>
        <div style={{position: 'absolute', inset: 0, background: CORAL, transformOrigin: '0 50%', transform: `scaleX(${band})`}} />
        <div key={k} style={{position: 'absolute', left: 26, top: 12, ...poster(k === 3 ? 132 : 112, k === 3 ? DEEP : k === 2 ? CORAL : WHITE), transformOrigin: '0 50%', ...snap(f, at + 1)}}>{k === 3 ? `${counted(f, HIT)} million` : line}</div>
      </div>
    </div>
  );
};

/**
 * C · The pile. The photo lands on the sheet as a print; the page that proves the line is thrown down over its corner
 * and marked; the figure is stamped over both. The camera closes on the pile from the first frame to the last.
 */
const MARKS = [[0.423, 0.454, 0.25, 0.049], [0.006, 0.497, 0.137, 0.049]];
const Pile: React.FC<{f: number}> = ({f}) => {
  const cam = 1 + 0.13 * (f / TOTAL);
  const drop = ip(f, 0, 7, 0, 1, {...clamp, easing: Easing.out(Easing.exp)});
  const page = ip(f, SAY, SAY + 9, 0, 1, {...clamp, easing: Easing.out(Easing.back(1.3))});
  const back = ip(f, HIT, HIT + 6, 0, 1, out);
  const [pw, ph] = [1500, 577];
  return (
    <div style={{position: 'absolute', inset: 0, ...thrown(f)}}>
      <div style={{position: 'absolute', left: 0, top: 0, width: W, height: 760, transformOrigin: '50% 45%', transform: `scale(${cam}) translate(${shake(f, HIT)}px, ${shake(f + 3, HIT)}px)`}}>
        <div style={{position: 'absolute', left: 70, top: 92, width: 800, padding: 14, paddingBottom: 54, background: WHITE, boxShadow: '0 30px 70px rgba(4,12,40,.6)', transformOrigin: '40% 50%', transform: `rotate(${-5 + 1.2 * (f / TOTAL)}deg) scale(${(2.2 - 1.2 * drop) * (1 - 0.05 * back)})`, filter: `brightness(${1 - 0.3 * back})`}}>
          <Img src={staticFile('puppet.png')} style={{width: 772, height: 434, objectFit: 'cover', display: 'block'}} />
          <div style={{position: 'absolute', left: 18, bottom: 14, fontFamily: SWISS, fontWeight: 700, fontSize: 22, letterSpacing: '0.08em', color: DEEP}}>PETS.COM · 2000 · GETTY</div>
        </div>
        <div style={{position: 'absolute', left: 250, top: 400, width: 780, height: 300, overflow: 'hidden', background: '#fff', outline: `3px solid ${WHITE}`, boxShadow: '0 30px 70px rgba(4,12,40,.6)', transformOrigin: '60% 50%', opacity: page > 0 ? 1 : 0, transform: `translateX(${(1 - page) * 900}px) rotate(${4 - 1.5 * page - 0.8 * (f / TOTAL)}deg) scale(${1 - 0.05 * back})`, filter: `brightness(${1 - 0.3 * back})`}}>
          <div style={{position: 'absolute', left: -470 - 40 * ip(f, TURN, TURN + 20, 0, 1, out), top: -150, width: pw, height: ph}}>
            <Img src={staticFile('filing.png')} style={{width: pw, height: ph, display: 'block'}} />
            {MARKS.map((m, i) => (
              <div key={i} style={{position: 'absolute', left: m[0] * pw, top: m[1] * ph, width: m[2] * pw * ip(f, TURN + i * 7, TURN + 9 + i * 7, 0, 1, out), height: m[3] * ph, background: CORAL, mixBlendMode: 'multiply'}} />
            ))}
          </div>
          <div style={{position: 'absolute', left: 0, right: 0, bottom: 0, padding: '8px 14px', background: DEEP, ...small, fontSize: 20}}>SEC filing · February 2000</div>
        </div>
        {f >= HIT ? (
          <div style={{position: 'absolute', left: 50, top: 210, transformOrigin: '40% 55%', transform: `scale(${ip(f, HIT, HIT + 6, 2.1, 1, {...clamp, easing: Easing.out(Easing.exp)})}) rotate(-4deg)`}}>
            <div style={{...poster(350, CORAL), fontVariantNumeric: 'tabular-nums', textShadow: '0 12px 60px rgba(4,12,40,.85)'}}>{counted(f, HIT)}M</div>
            <div style={{...poster(104), marginTop: -6, textShadow: '0 8px 30px rgba(4,12,40,.85)', ...snap(f, HIT + 8)}}>They got it anyway</div>
          </div>
        ) : null}
      </div>
    </div>
  );
};

const PAGES: [number, number, string[]][] = [
  [0, SAY - 2, ['This', 'company', 'told', 'investors']],
  [SAY, TURN - 2, ["that", "they'd", 'lose', 'money']],
  [TURN, 108, ['for', 'four', 'years,']],
  [110, HIT - 2, ['and', 'the', 'investors', 'still']],
  [HIT, OUT + 6, ['gave', 'them', '$82', 'million', 'anyway.']],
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
        <span key={i} style={{color: i === now ? CORAL : WHITE, opacity: i <= now ? 1 : 0.42}}>
          {w}{' '}
        </span>
      ))}
    </div>
  );
};

const VIEWS = {wall: Wall, looks: Looks, pile: Pile};
const Panel: React.FC<{kind: keyof typeof VIEWS}> = ({kind}) => {
  const frame = useCurrentFrame();
  const View = VIEWS[kind];
  // The speaker takes the figure too: a small punch-in on the word.
  const punch = 1 + 0.05 * ip(frame, HIT, HIT + 4, 0, 1, out) * ip(frame, HIT + 20, HIT + 34, 1, 0);
  return (
    <AbsoluteFill style={{overflow: 'hidden'}}>
      <Paper />
      <View f={frame} />
      <Video src={staticFile('speaker.webm')} muted style={{position: 'absolute', left: 0, top: 0, width: W, height: H, transformOrigin: '50% 60%', transform: `translateY(${H * 0.3}px) scale(${punch})`, filter: 'drop-shadow(0 0 34px rgba(4,12,40,.55))'}} />
      <Captions />
    </AbsoluteFill>
  );
};

const OPTIONS: [string, string, keyof typeof VIEWS][] = [
  ['A · The wall', 'Photo fills the top and never stops closing in. The figure is stamped across it.', 'wall'],
  ['B · Three looks', 'One photo, cut to three times on the beat, each closer. The line runs in a band under it.', 'looks'],
  ['C · The pile', 'Photo lands as a print, the proof is thrown over it and marked, the figure hits both.', 'pile'],
];
const SCALE = 0.5;
const GAP = 30;
const SHEET_W = GAP + OPTIONS.length * (W * SCALE + GAP);
const SHEET_H = 120 + H * SCALE + GAP;

const Sheet: React.FC = () => (
  <AbsoluteFill style={{background: '#1c1c1f'}}>
    {OPTIONS.map(([title, note, kind], i) => (
      <div key={i} style={{position: 'absolute', left: GAP + i * (W * SCALE + GAP), top: 0, width: W * SCALE}}>
        <div style={{height: 120, display: 'flex', flexDirection: 'column', justifyContent: 'center', fontFamily: SWISS, color: '#fff'}}>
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

registerRoot(() => <Composition id="Hook3" component={Sheet} durationInFrames={TOTAL} fps={30} width={SHEET_W} height={SHEET_H} />);
