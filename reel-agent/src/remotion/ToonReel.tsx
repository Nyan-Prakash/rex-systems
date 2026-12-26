import React, {useMemo} from 'react';
import {Video} from '@remotion/media';
import {AbsoluteFill, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {FILMS, type FaceCue, type Film} from '../films';
// @ts-ignore the film is plain JS, like the engine it draws with
import {autoFilm} from '../films/auto';
// @ts-ignore engine is plain JS
import {PAL} from '../toon/toon.js';
import type {ReelProps} from '../types';
import {ToonCaptions} from './Captions';
import {FACE, Layer, useFonts} from './FilmReel';

const RING = 12;

/**
 * The speaker in a round badge that moves to wherever the current scene wants it.
 * One badge for the whole reel: the take is decoded once, however many scenes show it.
 */
const Speaker: React.FC<{cues: FaceCue[]; props: ReelProps}> = ({cues, props}) => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const t = frame / fps;
  const cue = cues.find((c) => t >= c.from && t < c.to);
  // Between cues the badge keeps the last one's shape, out of sight, so its videos stay mounted.
  const shape = cue ?? [...cues].reverse().find((c) => t >= c.to) ?? cues[0];
  if (!shape) return null;
  const r = shape.r * width;
  const cutout = shape.mode === 'cutout';
  // Head and shoulders for the cutout, a tighter face for the take as filmed.
  const k = (r * 2) / (width * (cutout ? 0.92 : 0.7));
  // Pops in just after the wipe that opens its scene.
  const delay = shape.from < 0.1 ? 0 : 0.25;
  const popIn = cue ? spring({frame: frame - Math.round((cue.from + delay) * fps), fps, config: {damping: 11, stiffness: 170, mass: 0.6}}) : 0;
  const video: React.CSSProperties = {
    position: 'absolute',
    width: width * k,
    height: height * k,
    left: r - RING - FACE.x * width * k,
    top: r * (cutout ? 0.9 : 1) - RING - FACE.y * height * k,
  };
  return (
    <div
      style={{
        position: 'absolute',
        left: shape.cx * width - r,
        top: shape.cy * height - r,
        width: r * 2,
        height: r * 2,
        opacity: cue ? 1 : 0,
        transform: `scale(${popIn}) rotate(${(1 - popIn) * -8}deg)`,
      }}
    >
      <div style={{position: 'absolute', inset: 0, borderRadius: '50%', background: PAL.ink, opacity: 0.25, transform: 'translate(16px, 14px)'}} />
      <div style={{position: 'absolute', inset: 0, borderRadius: '50%', overflow: 'hidden', border: `${RING}px solid ${PAL.ink}`, background: shape.fill, boxSizing: 'border-box'}}>
        <Video src={staticFile(props.video)} muted style={{...video, opacity: cutout ? 0 : 1}} />
        <div style={{position: 'absolute', inset: 0, opacity: cutout ? 1 : 0}}>
          {props.cutouts ? (
            props.cutouts.map((c) => (
              <Sequence key={c.src} from={c.from} durationInFrames={c.frames} layout="none">
                <Video src={staticFile(c.src)} muted style={video} />
              </Sequence>
            ))
          ) : (
            <Video src={staticFile(props.foreground)} muted style={video} />
          )}
        </div>
      </div>
    </div>
  );
};

/**
 * The cartoon style: the Lemo-Opuscar Mid-century Cartoon film drawn from the timeline
 * (src/films/auto.ts) has the frame, and the speaker appears in a round badge.
 */
export const ToonReel: React.FC<ReelProps> = (props) => {
  const {height} = useVideoConfig();
  const ready = useFonts();
  // A film written for this take, or one drawn from the timeline.
  const film = useMemo(() => (props.film ? FILMS[props.film] : (autoFilm(props.scenes) as Film)), [props.film, props.scenes]);
  if (!film) throw new Error(`Unknown film "${props.film}"`);

  return (
    <AbsoluteFill style={{backgroundColor: PAL.paper}}>
      <Layer film={film} which="drawBack" ready={ready} />
      <Speaker cues={film.face} props={props} />
      {/* The take carries the sound. The badge is muted, so this plays it, out of sight. */}
      <Video src={staticFile(props.video)} style={{position: 'absolute', width: 2, height: 2, opacity: 0}} />
      <Layer film={film} which="drawFront" ready={ready} />
      {props.captions && ready ? <ToonCaptions words={props.words} centerY={height * 0.815} /> : null}
    </AbsoluteFill>
  );
};
