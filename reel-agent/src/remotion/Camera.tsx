import React, {createContext, useContext} from 'react';
import {AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import type {Opening} from '../types';

/**
 * The camera of an animated opening. Nothing is filmed twice: the whole picture (desk, opening, speaker)
 * is moved as one shot, and layers at different distances move by different amounts, so it reads as a
 * camera travelling through a room. Every move eases in and out. While the camera moves fast the picture
 * smears along the move (motion blur), and what is not in focus is soft (depth of field).
 * After the opening has gone the camera eases back to rest, and the rest of the reel is untouched.
 */

type Pose = {z: number; x: number; y: number; roll: number};
type Ease = (t: number) => number;
type Key = [frame: number, value: number, ease?: Ease];

const io = Easing.inOut(Easing.sin);
const ioc = Easing.inOut(Easing.cubic);
const out = Easing.out(Easing.exp);
const outc = Easing.out(Easing.cubic);
/** The swing in: it starts from rest, so the first frame is sharp, then moves fast and settles slowly. */
const swing = Easing.bezier(0.3, 0, 0.12, 1);

/** The value at `frame` on a line of keys; each key says how the move that arrives at it is eased. */
const track = (frame: number, keys: Key[]) => {
  if (frame <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [f1, v1, ease = io] = keys[i];
    const [f0, v0] = keys[i - 1];
    if (frame <= f1) return f1 <= f0 ? v1 : v0 + (v1 - v0) * ease((frame - f0) / (f1 - f0));
  }
  return keys[keys.length - 1][1];
};

const rnd = (n: number) => {
  const x = Math.sin(n * 91.7 + 13.3) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * Where the camera is, without the jolt of the hit. The shot, in order: it swings in and settles, creeps
 * closer, draws back a breath before the hit, punches in on it, drifts, then follows the opening as it is
 * thrown off and comes to rest on the speaker.
 */
const path = (f: number, hit: number, end: number): Pose => {
  const a = Math.min(18, hit - 12);
  const live = 1 - interpolate(f, [end, end + 14], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  return {
    z: track(f, [[0, 1.07], [a, 1.02, swing], [hit - 7, 1.065], [hit - 1, 1.035, Easing.inOut(Easing.quad)], [hit + 3, 1.12, out], [hit + 16, 1.085], [end - 10, 1.105], [end + 14, 1, ioc]]),
    x: track(f, [[0, -24], [a, 0, swing], [hit - 7, 14], [hit - 1, 8], [hit + 3, -4, out], [hit + 16, -8], [end - 10, -18], [end + 14, 0, ioc]]) + (Math.sin(f / 23) * 5 + Math.sin(f / 9.1) * 1.5) * live,
    y: track(f, [[0, 34], [a, 0, swing], [hit - 7, -8], [hit - 1, -2], [hit + 3, 10, out], [hit + 16, 4], [end - 10, -6], [end + 2, 30, ioc], [end + 14, 0, outc]]) + Math.cos(f / 17) * 4 * live,
    roll: track(f, [[0, -1.2], [a, 0.3, swing], [hit - 7, -0.5], [hit - 1, -0.8], [hit + 3, 0.9, out], [hit + 16, 0.35], [end - 10, -0.45], [end + 14, 0, ioc]]) + Math.sin(f / 29) * 0.25 * live,
  };
};

export type Cam = {
  /** 1 while the opening plays, easing to 0 as the camera comes to rest after it. */
  live: number;
  pose: Pose;
  /** How far the picture smears this frame, in pixels, across and down. */
  smear: [number, number];
  /** How soft the speaker is: the shot starts focused on the opening and pulls to the speaker. */
  speakerSoft: number;
};
const REST: Cam = {live: 0, pose: {z: 1, x: 0, y: 0, roll: 0}, smear: [0, 0], speakerSoft: 0};
const CamContext = createContext<Cam>(REST);
export const useCam = () => useContext(CamContext);

/** The camera at this frame for an opening, or at rest without one. */
const useCamera = (opening?: Opening): Cam => {
  const frame = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  if (!opening) return REST;
  const f = (ms: number) => Math.round((ms / 1000) * fps);
  const hit = f(opening.hitMs), end = f(opening.endMs);
  if (frame > end + 14) return REST;
  const live = 1 - interpolate(frame, [end, end + 14], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: ioc});
  const p = path(frame, hit, end);
  // The smear is as long as the camera travels while the shutter is open: about half a frame.
  const before = path(Math.max(0, frame - 0.5), hit, end), after = path(frame + 0.5, hit, end);
  const dz = Math.abs(after.z - before.z), turn = Math.abs(after.roll - before.roll) * (Math.PI / 180);
  const smear: [number, number] = [Math.min(8, 0.32 * (Math.abs(after.x - before.x) + dz * W * 0.4 + turn * 500)), Math.min(9, 0.32 * (Math.abs(after.y - before.y) + dz * H * 0.35 + turn * 300))];
  // The hit knocks the camera, and it rings for a third of a second.
  const k = frame >= hit && frame < hit + 10 ? 1 - (frame - hit) / 10 : 0;
  const pose = {z: p.z, x: p.x + (rnd(frame) - 0.5) * 30 * k, y: p.y + (rnd(frame + 50) - 0.5) * 22 * k, roll: p.roll + (rnd(frame + 90) - 0.5) * 0.9 * k};
  // Never closer than it takes for the moved picture to still fill the frame, with room for the smear.
  const pad = 1.5 * Math.max(smear[0], smear[1]) + 2;
  const ox = W / 2, oy = H * ORIGIN_Y;
  const r = (-pose.roll * Math.PI) / 180;
  let need = 1;
  for (const [cx, cy] of [[0, 0], [W, 0], [0, H], [W, H]]) {
    const dx = cx - ox - pose.x, dy = cy - oy - pose.y;
    const qx = dx * Math.cos(r) - dy * Math.sin(r), qy = dx * Math.sin(r) + dy * Math.cos(r);
    need = Math.max(need, qx > 0 ? qx / (W - ox - pad) : -qx / (ox - pad), qy > 0 ? qy / (H - oy - pad) : -qy / (oy - pad));
  }
  pose.z = Math.max(pose.z, need);
  const speakerSoft = interpolate(frame, [0, 12], [3.5, 0], {extrapolateRight: 'clamp', easing: ioc});
  return {live, pose, smear, speakerSoft};
};

/** The point the camera closes in on, as a share of frame height: the line where the speaker's hair begins. */
const ORIGIN_Y = 0.38;

/** Everything the camera films. Captions are kept outside it, so they stay still enough to read. */
export const CameraWorld: React.FC<{opening?: Opening; children: React.ReactNode}> = ({opening, children}) => {
  const cam = useCamera(opening);
  if (!cam.live) return <CamContext.Provider value={REST}>{children}</CamContext.Provider>;
  const {pose, smear} = cam;
  const smeared = smear[0] + smear[1] > 0.7;
  return (
    <CamContext.Provider value={cam}>
      {smeared ? (
        <svg width={0} height={0} style={{position: 'absolute'}}>
          <filter id="cam-smear" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
            <feGaussianBlur stdDeviation={`${smear[0].toFixed(2)} ${smear[1].toFixed(2)}`} />
          </filter>
        </svg>
      ) : null}
      <AbsoluteFill style={{transformOrigin: `50% ${ORIGIN_Y * 100}%`, transform: `translate(${pose.x}px, ${pose.y}px) rotate(${pose.roll}deg) scale(${pose.z})`, filter: smeared ? 'url(#cam-smear)' : undefined}}>{children}</AbsoluteFill>
    </CamContext.Provider>
  );
};

/** Something far behind the speaker (the desk): it moves less than the camera does, and is out of focus. */
export const Far: React.FC<{children: React.ReactNode}> = ({children}) => {
  const {live, pose} = useCam();
  if (!live) return <>{children}</>;
  return <AbsoluteFill style={{transform: `translate(${-pose.x * 0.5}px, ${-pose.y * 0.5}px) scale(${(1 + 0.12 * live) / (1 + 0.4 * (pose.z - 1))})`, filter: `blur(${2.2 * live}px)`}}>{children}</AbsoluteFill>;
};

/** The frame on which the speaker passes the opening: before it they are behind it, from it on in front. */
export const STEP_SWAP = 18;
/** How far the opening hangs below its place while the speaker is still behind it. */
export const STEP_DROP = 540;
/**
 * The speaker's own move at the start of an opening. They rise in from the foot of the frame, small and dim,
 * behind the opening, which hangs low over their head; then they step forward through it to full size, and it
 * is knocked up into its place above them. `rise` and `step` go from 0 to 1, each with a little overshoot.
 */
export const stepThrough = (frame: number, fps: number) => ({
  rise: spring({frame, fps, config: {damping: 15, stiffness: 150, mass: 0.7}}),
  step: spring({frame: frame - 12, fps, config: {damping: 9.5, stiffness: 150, mass: 0.7}}),
  front: frame >= STEP_SWAP,
});

/** The speaker: nearer than anything else, so the camera's push grows them more. Scaled from the hair line, so they never rise into the opening once they are in front of it. */
export const Near: React.FC<{style?: React.CSSProperties; children: React.ReactNode}> = ({style, children}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const {live, pose} = useCam();
  if (!live) return <AbsoluteFill style={style}>{children}</AbsoluteFill>;
  const {rise, step} = stepThrough(frame, fps);
  const back = Math.max(0, 1 - step);
  // Standing back they are smaller than the frame, so their cut-off sides fade out until they fill it again.
  const fade = (back * 16).toFixed(2);
  const mask = back > 0.01 ? `linear-gradient(to right, transparent 0%, #000 ${fade}%, #000 ${100 - Number(fade)}%, transparent 100%)` : undefined;
  const moving = Math.abs(stepThrough(frame + 0.5, fps).step - stepThrough(frame - 0.5, fps).step);
  return (
    <AbsoluteFill style={{...style, transformOrigin: `50% ${ORIGIN_Y * 100}%`, transform: `scale(${1 + 0.5 * (pose.z - 1)})`}}>
      <AbsoluteFill style={{transformOrigin: '50% 100%', transform: `translateY(${(1 - rise) * 560}px) scale(${0.8 + 0.2 * step})`, filter: back > 0.01 || moving > 0.004 ? `brightness(${1 - 0.42 * back}) blur(${Math.min(4.5, back * 2 + moving * 22).toFixed(2)}px)` : undefined, maskImage: mask, WebkitMaskImage: mask}}>{children}</AbsoluteFill>
    </AbsoluteFill>
  );
};

/**
 * How the opening's own layer sits in the shot: a little behind the speaker, turning slightly as the camera passes it.
 * It grows only a quarter as much as the camera closes in, so what is written near its edges stays in the frame.
 */
export const cardTransform = ({live, pose}: Cam, frame: number) => (live ? `translateX(${-pose.x * 0.3}px) perspective(1700px) rotateY(${(pose.x * 0.16 + Math.sin(frame / 26) * 1.2) * live}deg) rotateX(${(pose.z - 1.02) * 22 * live}deg) scale(${1 / (1 + 0.75 * (pose.z - 1))})` : '');

/**
 * Lights out of focus: soft discs that drift, far behind the desk (`depth` below 1) or close to the lens
 * (above 1). They move against the camera by their depth, which is most of what makes the move read as real.
 */
export const Bokeh: React.FC<{depth: number}> = ({depth}) => {
  const frame = useCurrentFrame();
  const {width: W, height: H} = useVideoConfig();
  const {live, pose} = useCam();
  if (!live) return null;
  const near = depth > 1;
  const n = near ? 5 : 9;
  return (
    <AbsoluteFill style={{opacity: live, transform: `translate(${pose.x * (depth - 1)}px, ${pose.y * (depth - 1)}px) scale(${1 + (pose.z - 1) * (depth - 1)})`, filter: `blur(${near ? 18 : 6}px)`, mixBlendMode: 'screen', pointerEvents: 'none'}}>
      {Array.from({length: n}, (_, i) => {
        const s = i + (near ? 40 : 0);
        const size = near ? 120 + rnd(s) * 100 : 28 + rnd(s) * 52;
        // Close to the lens they keep to the edges, clear of the face and of the opening.
        const x = near ? (i % 2 ? W * (0.86 + rnd(s + 1) * 0.16) : W * (-0.04 + rnd(s + 1) * 0.16)) : rnd(s + 1) * W;
        const y = near ? H * (0.42 + rnd(s + 2) * 0.55) : rnd(s + 2) * H * 0.9;
        const drift = near ? 0.9 : 0.35;
        return <div key={i} style={{position: 'absolute', left: x + Math.sin(frame / (31 + i * 3) + i) * 40 * drift - size / 2, top: y - frame * drift * (0.4 + rnd(s + 3)) - size / 2, width: size, height: size, borderRadius: '50%', background: i % 3 ? 'rgba(255,206,120,1)' : 'rgba(246,220,59,1)', opacity: (near ? 0.05 : 0.08) + rnd(s + 4) * 0.06 + 0.03 * Math.sin(frame / 7 + i)}} />;
      })}
    </AbsoluteFill>
  );
};
