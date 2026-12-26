import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {Video} from '@remotion/media';
import {AbsoluteFill, continueRender, delayRender, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {FILMS, type FaceCue, type Film} from '../films';
// @ts-ignore engine is plain JS
import {PAL, paperFinish, textures} from '../toon/toon.js';
import type {ReelProps} from '../types';
import {ToonCaptions} from './Captions';

const FONTS: [string, string, FontFaceDescriptors][] = [
  ['Oleo', 'fonts/OleoScript-Regular.ttf', {weight: '400'}],
  ['Oleo', 'fonts/OleoScript-Bold.ttf', {weight: '700'}],
  ['Slab', 'fonts/AlfaSlabOne-Regular.ttf', {}],
  ['Jost', 'fonts/Jost.ttf', {weight: '100 900'}],
];

/** The canvas lettering needs its fonts before the first frame is drawn. */
export function useFonts() {
  const [ready, setReady] = useState(false);
  const [handle] = useState(() => delayRender('fonts'));
  useEffect(() => {
    Promise.all(
      FONTS.map(async ([family, file, desc]) => {
        const face = new FontFace(family, `url(${staticFile(file)})`, desc);
        document.fonts.add(await face.load());
      }),
    ).then(() => {
      textures();
      setReady(true);
    });
  }, []);
  // Release the frame only after the canvases have drawn with the fonts.
  useEffect(() => {
    if (ready) continueRender(handle);
  }, [ready, handle]);
  return ready;
}

export const Layer: React.FC<{film: Film; which: 'drawBack' | 'drawFront'; ready: boolean}> = ({film, which, ready}) => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx || !ready) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    film[which](ctx, frame / fps, width, height);
    if (which === 'drawBack') paperFinish(ctx, width, height, 1);
  }, [frame, fps, width, height, film, which, ready]);
  return <canvas ref={ref} width={width} height={height} style={{position: 'absolute', left: 0, top: 0}} />;
};

/** Where the face sits in the conformed take, as a share of the frame. */
export const FACE = {x: 0.5, y: 0.37};

/** The speaker in a round badge: ink ring, off-register colour disc, pop-in. */
const Badge: React.FC<{cue: FaceCue; props: ReelProps; active: boolean}> = ({cue, props, active}) => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const r = cue.r * width;
  const cutout = cue.mode === 'cutout';
  // Head and shoulders for the cutout, a tighter face for the take as filmed.
  const k = (r * 2) / (width * (cutout ? 0.92 : 0.7));
  const delay = cue.from < 0.1 ? 0 : 0.25;
  const popIn = spring({frame: frame - Math.round((cue.from + delay) * fps), fps, config: {damping: 11, stiffness: 170, mass: 0.6}});
  const ring = 12;
  return (
    <div
      style={{
        position: 'absolute',
        left: cue.cx * width - r,
        top: cue.cy * height - r,
        width: r * 2,
        height: r * 2,
        opacity: active ? 1 : 0,
        transform: `scale(${active ? popIn : 0}) rotate(${(1 - popIn) * -8}deg)`,
      }}
    >
      <div style={{position: 'absolute', inset: 0, borderRadius: '50%', background: PAL.ink, opacity: 0.25, transform: 'translate(16px, 14px)'}} />
      <div style={{position: 'absolute', inset: 0, borderRadius: '50%', overflow: 'hidden', border: `${ring}px solid ${PAL.ink}`, background: cue.fill, boxSizing: 'border-box'}}>
        <Video
          src={staticFile(cutout ? props.foreground : props.video)}
          muted={cutout}
          style={{position: 'absolute', width: width * k, height: height * k, left: r - ring - FACE.x * width * k, top: r * (cutout ? 0.9 : 1) - ring - FACE.y * height * k}}
        />
      </div>
    </div>
  );
};

/**
 * Animation-led edit. The film owns the frame; the speaker appears only where
 * the film's face cues say so, in a round badge.
 */
export const FilmReel: React.FC<ReelProps> = (props) => {
  const film = FILMS[props.film ?? ''];
  if (!film) throw new Error(`Unknown film "${props.film}"`);
  const frame = useCurrentFrame();
  const {fps, height} = useVideoConfig();
  const ready = useFonts();
  const t = frame / fps;
  const hasTake = film.face.some((c) => c.mode === 'circle');

  return (
    <AbsoluteFill style={{backgroundColor: PAL.paper}}>
      <Layer film={film} which="drawBack" ready={ready} />
      {film.face.map((cue, i) => (
        <Badge key={i} cue={cue} props={props} active={t >= cue.from && t < cue.to} />
      ))}
      {/* The take carries the audio. If no badge plays it, keep it mounted out of sight. */}
      {hasTake ? null : <Video src={staticFile(props.video)} style={{position: 'absolute', width: 2, height: 2, opacity: 0}} />}
      <Layer film={film} which="drawFront" ready={ready} />
      {props.captions && ready ? <ToonCaptions words={props.words} centerY={height * 0.815} /> : null}
    </AbsoluteFill>
  );
};
