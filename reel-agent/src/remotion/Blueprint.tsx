import React, {useMemo} from 'react';
import {createTikTokStyleCaptions, type Caption} from '@remotion/captions';
import {Video} from '@remotion/media';
import {AbsoluteFill, Sequence, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {FLECKS, GRAIN, MOTTLE} from '../blueprint/paper';
import {H, laid, plan, poseAt, speakerAt, SPEAKER_DROP, W, type Plan, type Pose} from '../blueprint/plan';
import type {Brand, ReelProps, Word} from '../types';
import {CardView, HeadlineLines, POSTER, snap, SWISS} from './BlueprintCards';

/**
 * The blueprint style. The story is laid out once on one sheet of dark blue paper, and nothing on it moves: the
 * camera does. It settles on each section of the story as its first line is said, creeps closer while it stays, and
 * glides to the next along a pinned thread, drawing back as it crosses and closing in again. While it stays, each
 * further card of the section is laid where it is looking, a print thrown onto the pile of the ones before. The speaker stands in front of the sheet,
 * outside the camera, and so do the captions, so both keep still enough to watch.
 */

const rnd = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

/** How far the paper lies behind what is drawn on it: it slides this much slower than the cards do. */
const PAPER_FAR = 0.86;

/** The paper, as the camera sees it. It is drawn to fit the frame, not the sheet, so a long story costs no more than a short one. */
const Paper: React.FC<{cam: Pose; brand: Brand}> = ({cam, brand}) => {
  const z = cam.z;
  // The paper overhangs the frame, so its edge never shows when the sheet leans.
  const over = 0.12;
  const [ox, oy] = [W * (0.5 + over) - cam.x * PAPER_FAR * z, H * (0.5 + over) - cam.y * PAPER_FAR * z];
  const rule = (alpha: number, px: number) => `linear-gradient(rgba(255,255,255,${alpha}) ${px}px, transparent ${px}px), linear-gradient(90deg, rgba(255,255,255,${alpha}) ${px}px, transparent ${px}px)`;
  // From far off the fine squares would close up into a haze, so they fade out as the camera draws back.
  const fine = 0.04 * clamp01((z - 0.3) / 0.4);
  const tiles = [700, 1200, 240, 240, 48, 48];
  const starts = [0, 0, 60, 60, 60, 60];
  return (
    <div
      style={{
        position: 'absolute',
        left: -W * over,
        top: -H * over,
        width: W * (1 + 2 * over),
        height: H * (1 + 2 * over),
        backgroundColor: brand.bg,
        backgroundImage: `${FLECKS}, ${MOTTLE}, ${rule(0.11, 2)}, ${rule(fine, 1)}`,
        backgroundSize: tiles.map((t) => `${(t * z).toFixed(2)}px ${(t * z).toFixed(2)}px`).join(', '),
        backgroundPosition: starts.map((s) => `${(ox + s * z).toFixed(2)}px ${(oy + s * z).toFixed(2)}px`).join(', '),
      }}
    />
  );
};

/**
 * A stretch of string, with the shadow it throws on the paper. `drawn` is how much of it has been run out. Once it is
 * all out its twist shows: short dark turns along it, and a thin light edge where the light catches it.
 */
const Thread: React.FC<{d: string; drawn: number; w: number; color: string}> = ({d, drawn, w, color}) => {
  if (drawn <= 0) return null;
  const run = {fill: 'none', strokeLinecap: 'round' as const, pathLength: 1, strokeDasharray: 1, strokeDashoffset: 1 - drawn};
  const twist = clamp01((drawn - 0.92) * 12);
  return (
    <>
      <path d={d} {...run} stroke="rgba(4,12,40,0.5)" strokeWidth={w + 2} transform={`translate(${(w * 1.3).toFixed(1)} ${(w * 2.2).toFixed(1)})`} style={{filter: 'blur(5px)'}} />
      <path d={d} {...run} stroke={color} strokeWidth={w} />
      {twist > 0 ? (
        <g opacity={twist}>
          <path d={d} fill="none" stroke="rgba(96,22,18,0.5)" strokeWidth={w * 0.92} strokeDasharray={`${(w * 0.42).toFixed(1)} ${(w * 0.95).toFixed(1)}`} />
          <path d={d} fill="none" stroke="rgba(255,236,226,0.5)" strokeWidth={w * 0.22} strokeDasharray={`${(w * 0.7).toFixed(1)} ${(w * 0.67).toFixed(1)}`} strokeDashoffset={w * 0.5} transform={`translate(0 ${(-w * 0.26).toFixed(1)})`} />
        </g>
      ) : null}
    </>
  );
};

/** A round-headed pin, pushed in: it lands a touch large and settles. */
const Pin: React.FC<{at: [number, number]; pop: number; big: number; color: string}> = ({at, pop, big, color}) =>
  pop <= 0 ? null : (
    <g transform={`translate(${at[0]} ${at[1]}) scale(${big * (1 + 0.6 * (1 - pop))})`} opacity={Math.min(1, pop * 3)}>
      <ellipse cx={9} cy={16} rx={24} ry={15} fill="rgba(4,12,40,0.5)" style={{filter: 'blur(6px)'}} />
      {/* The string, looped once round the pin under its head. */}
      <ellipse cx={3} cy={6} rx={28} ry={25} fill="none" stroke={color} strokeWidth={6} />
      <ellipse cx={3} cy={6} rx={28} ry={25} fill="none" stroke="rgba(96,22,18,0.5)" strokeWidth={5.5} strokeDasharray="2.5 5.5" />
      <circle r={24} fill="#E0604F" />
      <circle r={24} fill="url(#pin-shine)" />
      <circle cx={-8} cy={-9} r={6} fill="rgba(255,255,255,0.75)" />
    </g>
  );

/** Everything drawn on the sheet: the thread the camera follows and its pins, the cards, and the closing words. */
const Sheet: React.FC<{p: Plan; brand: Brand; frame: number; fps: number; z: number}> = ({p, brand, frame, fps, z}) => {
  const whole = p.map && frame >= p.map.go - 2;
  // The stop the camera is on, or on its way to.
  let now = 0;
  p.stops.forEach((s, k) => {
    if (frame >= s.go) now = k;
  });
  // Seen from far off the thread and pins are drawn heavier, or they would thin to nothing.
  const w = Math.max(6, 4.4 / z);
  const big = Math.max(1, 0.5 / z);
  // A stretch of string is run out only as the camera travels along it: nothing is strung ahead of the story.
  const drawn = (i: number) => {
    const l = p.lines[i];
    const own = clamp01((frame - l.from) / Math.max(1, l.to - l.from));
    return own < 0.5 ? 4 * own ** 3 : 1 - Math.pow(-2 * own + 2, 3) / 2;
  };
  // String that has just been run out swings a little and settles, and never hangs quite still after.
  const hung = (l: {d: string; a: [number, number]; b: [number, number]; c?: [number, number]}, i: number, since: number) => {
    if (!l.c) return l.d;
    const swing = since >= 0 ? 46 * Math.exp(-since / 18) * Math.cos(since / 3.4) : 0;
    const breath = 7 * Math.sin(frame / 23 + i * 1.7);
    // Slack hangs down, so the swing is mostly up and down; a stretch that runs down the sheet sways sideways instead.
    const upright = Math.abs(l.b[1] - l.a[1]) > Math.abs(l.b[0] - l.a[0]);
    return `M ${l.a[0]} ${l.a[1]} Q ${(l.c[0] + (upright ? swing + breath : breath * 0.4)).toFixed(1)} ${(l.c[1] + (upright ? 0 : swing + breath)).toFixed(1)} ${l.b[0]} ${l.b[1]}`;
  };
  const gone = p.home ? clamp01((frame - p.home.go) / 8) : 0;
  return (
    <>
      <svg width={1} height={1} style={{position: 'absolute', left: 0, top: 0, overflow: 'visible'}}>
        <defs>
          <radialGradient id="pin-shine" cx="35%" cy="30%" r="75%">
            <stop offset="0%" stopColor="rgba(255,255,255,0.5)" />
            <stop offset="60%" stopColor="rgba(255,255,255,0)" />
            <stop offset="100%" stopColor="rgba(0,0,0,0.28)" />
          </radialGradient>
        </defs>
        {/* On the way home the string is taken down with the first card, so the reel ends on the bare sheet it began on. */}
        <g opacity={1 - (p.home ? clamp01((frame - p.home.go) / 14) : 0)}>
        {p.lines.map((l, i) => (
          <Thread key={i} d={hung(l, i, frame - l.to)} drawn={drawn(i)} w={w} color={brand.accent} />
        ))}
        {p.lines.map((l, i) => (
          <React.Fragment key={i}>
            <Pin at={l.a} pop={clamp01(drawn(i) * 8)} big={big} color={brand.accent} />
            <Pin at={l.b} pop={clamp01((drawn(i) - 0.9) * 10)} big={big} color={brand.accent} />
          </React.Fragment>
        ))}
        </g>
      </svg>
      {p.lines.map((l, i) =>
        l.label ? (
          <div key={i} style={{position: 'absolute', left: l.label.x, top: l.label.y, fontFamily: POSTER, fontWeight: 900, fontSize: l.label.size, lineHeight: 1, letterSpacing: '-0.03em', whiteSpace: 'nowrap', color: brand.accent, transformOrigin: '0 60%', ...snap(frame, Math.round((l.from + l.to) / 2))}}>
            {l.label.text}
          </div>
        ) : null,
      )}
      {p.stops.map((s, k) => {
        // A card is not there until the camera sets off for it; once seen it stays, for the last look at the whole sheet.
        if (frame < s.go - 18 || (!whole && Math.abs(k - now) > 1)) return null;
        // The first card is stamped onto the sheet from far too close, and at the very end it is taken off again.
        const stamp = k === 0 && frame < 7 ? 1 - Math.pow(2, (-10 * frame) / 6) : 1;
        if (k === 0 && gone >= 1) return null;
        return s.layers.map((l, j) => {
          const lie = laid(s.layers, j, frame);
          if (!lie) return null;
          // A print laid on a pile is thrown down from close, a little crooked, and lands square. The print it covers
          // is knocked a little crooked itself and falls into shade, its edge left showing; the type it replaces goes.
          const print = l.card.type === 'evidence';
          const fall = print && lie.land < 1 ? 1 - Math.pow(2, -10 * lie.land) : 1;
          const side = j % 2 ? 1 : -1;
          const down = Math.min(1, lie.under);
          const moves = [
            stamp < 1 ? `scale(${(2.7 - 1.7 * stamp).toFixed(3)})` : '',
            fall < 1 ? `scale(${(1.4 - 0.4 * fall).toFixed(3)}) rotate(${(side * 3 * (1 - fall)).toFixed(2)}deg)` : '',
            down > 0 ? `translate(${(side * 14 * down).toFixed(1)}px, ${(-6 * down).toFixed(1)}px) rotate(${(side * 1.6 * down).toFixed(2)}deg)` : '',
            lie.gone > 0 ? `scale(${(1 - 0.06 * lie.gone).toFixed(3)})` : '',
          ].filter(Boolean);
          const soft = stamp < 1 ? 12 * (1 - stamp) : fall < 1 ? 7 * (1 - fall) : 0;
          const shade = 1 - 0.26 * down - 0.12 * clamp01(lie.under - 1);
          const filters = [soft > 0 ? `blur(${soft.toFixed(1)}px)` : '', shade < 1 ? `brightness(${shade.toFixed(3)})` : ''].filter(Boolean);
          const opacity = (k === 0 ? 1 - gone : 1) * (print ? Math.min(1, lie.land * 4) : 1) * (1 - lie.gone) * (1 - clamp01(lie.under - 2));
          return (
            <div key={`${k}.${j}`} style={{position: 'absolute', left: l.box.x, top: l.box.y, width: l.box.w, height: l.box.h, transformOrigin: '50% 45%', transform: moves.length ? moves.join(' ') : undefined, filter: filters.length ? filters.join(' ') : undefined, opacity}}>
              <CardView card={l.card} f={frame - l.at} frames={l.to - l.at} fps={fps} first={k === 0} hit={p.hit} shrink={p.shrink} top={l.box.y - s.y} speaker={l.speaker} under={lie.under} brand={brand} />
            </div>
          );
        });
      })}
      {p.map ? (
        <div style={{position: 'absolute', left: p.map.left, top: p.map.top}}>
          <HeadlineLines lines={p.map.lines} size={p.map.size} f={frame} at={p.map.at - 8} step={7} brand={brand} />
        </div>
      ) : null}
    </>
  );
};

/** Plain captions: sentence case, a few words at a time, the word being said in the accent and the words to come dimmed. */
const BlueprintCaptions: React.FC<{words: Word[]; brand: Brand}> = ({words, brand}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const pages = useMemo(() => {
    const captions: Caption[] = words.map((w) => ({text: ' ' + w.text, startMs: w.startMs, endMs: w.endMs, timestampMs: (w.startMs + w.endMs) / 2, confidence: null}));
    return createTikTokStyleCaptions({captions, combineTokensWithinMilliseconds: 900}).pages;
  }, [words]);
  const ms = (frame / fps) * 1000;
  const page = pages.find((q, i) => ms >= q.startMs && ms < Math.min(q.startMs + q.durationMs + 250, pages[i + 1]?.startMs ?? Infinity));
  if (!page) return null;
  return (
    <div style={{position: 'absolute', left: 70, width: W - 140, top: H * 0.86, transform: 'translateY(-50%)', textAlign: 'center', fontFamily: SWISS, fontWeight: 700, fontSize: 76, letterSpacing: '-0.035em', lineHeight: 1.2, color: brand.text, textShadow: '0 2px 5px rgba(4,12,40,0.8), 0 0 30px rgba(4,12,40,0.6)'}}>
      {page.tokens.map((t, i) => (
        <span key={i} style={{color: ms >= t.fromMs && ms < t.toMs ? brand.accent : brand.text, opacity: ms >= t.fromMs ? 1 : 0.42, whiteSpace: 'pre-wrap'}}>
          {i === 0 ? t.text.trimStart() : t.text}
        </span>
      ))}
    </div>
  );
};

export const BlueprintReel: React.FC<ReelProps> = (props) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const {brand} = props;
  const p = useMemo(() => plan(props), [props]);
  const cam = poseAt(p, frame);
  // How fast the camera is going, in frame pixels a frame: the sheet leans into the move, and smears a breath at its fastest.
  const [before, after] = [poseAt(p, frame - 0.5), poseAt(p, frame + 0.5)];
  const [vx, vy] = [(after.x - before.x) * cam.z, (after.y - before.y) * cam.z];
  const blur = [Math.min(9, Math.abs(vx) * 0.07), Math.min(9, Math.abs(vy) * 0.07)];
  const smeared = blur[0] + blur[1] > 0.5;
  const lean = (v: number, most: number) => Math.max(-most, Math.min(most, v * 0.045));

  const sp = speakerAt(p, frame);
  const speaker: React.CSSProperties = {
    position: 'absolute',
    left: 0,
    top: 0,
    width: W,
    height: H,
    transformOrigin: '50% 100%',
    transform: `translate(${sp.x.toFixed(1)}px, ${(H * SPEAKER_DROP + sp.y + sp.away * H * 0.8).toFixed(1)}px) rotate(${sp.rot.toFixed(2)}deg) scale(${((1 - 0.07 * sp.back) * sp.s).toFixed(4)})`,
    filter: `drop-shadow(0 0 34px rgba(4,12,40,0.55))${sp.back > 0.01 ? ` blur(${(3.5 * sp.back).toFixed(2)}px) brightness(${(1 - 0.14 * sp.back).toFixed(3)})` : ''}`,
  };
  // The grain is redrawn a few times a second, as film's is.
  const tick = Math.floor(frame / 3);
  return (
    <AbsoluteFill style={{backgroundColor: brand.bg, overflow: 'hidden'}}>
      <svg width={0} height={0} style={{position: 'absolute'}}>
        <filter id="sheet-smear" x="-5%" y="-5%" width="110%" height="110%" colorInterpolationFilters="sRGB">
          <feGaussianBlur stdDeviation={`${blur[0].toFixed(2)} ${blur[1].toFixed(2)}`} />
        </filter>
      </svg>
      <AbsoluteFill style={{filter: smeared ? 'url(#sheet-smear)' : undefined, perspective: 2200}}>
        <AbsoluteFill style={{transform: `rotateY(${lean(vx, 5).toFixed(3)}deg) rotateX(${(-lean(vy, 4)).toFixed(3)}deg)`}}>
          <Paper cam={cam} brand={brand} />
          <div style={{position: 'absolute', left: 0, top: 0, width: 0, height: 0, transform: `translate(${W / 2}px, ${H / 2}px) scale(${cam.z}) translate(${-cam.x}px, ${-cam.y}px)`}}>
            <Sheet p={p} brand={brand} frame={frame} fps={fps} z={cam.z} />
          </div>
        </AbsoluteFill>
      </AbsoluteFill>
      <AbsoluteFill style={{backgroundImage: GRAIN, backgroundPosition: `${Math.round(rnd(tick) * 400)}px ${Math.round(rnd(tick + 9) * 400)}px`, mixBlendMode: 'soft-light', opacity: 0.5}} />
      <AbsoluteFill style={{background: 'radial-gradient(120% 80% at 50% 18%, rgba(255,255,255,0.06), rgba(0,0,0,0.25))'}} />
      {sp.away < 0.999 ? (
        props.cutouts ? (
          props.cutouts.map((c) => (
            <Sequence key={c.src} from={c.from} durationInFrames={c.frames} layout="none">
              <Video src={staticFile(c.src)} muted style={speaker} />
            </Sequence>
          ))
        ) : (
          <Video src={staticFile(props.foreground)} muted style={speaker} />
        )
      ) : null}
      {/* The take is only heard: the speaker is always shown cut out, in front of the sheet. */}
      <Video src={staticFile(props.video)} style={{position: 'absolute', left: 0, top: 0, width: 2, height: 2, opacity: 0}} />
      {props.captions ? <BlueprintCaptions words={props.words} brand={brand} /> : null}
    </AbsoluteFill>
  );
};
