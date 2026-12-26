import React from 'react';
import {Video} from '@remotion/media';
import {AbsoluteFill, Easing, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {showsCutout} from '../cutouts';
import type {Layout, ReelProps, Scene} from '../types';
import {Captions} from './Captions';
import {ArchiveBackdrop, ArchiveInsert, HOOK_BAND, HookTitle} from './Archive';
import {Bokeh, CameraWorld, Far, Near, STEP_SWAP} from './Camera';
import {OpeningView} from './Opening';
import {Backdrop, InsertView} from './Graphics';

const fill: React.CSSProperties = {position: 'absolute', left: 0, top: 0, width: '100%', height: '100%'};

/** Where captions sit for each layout, as a share of frame height. */
const captionY: Record<Layout, number> = {full: 0.68, cutout_over: 0.76, split: 0.5, full_animation: 0.8, corner: 0.53};
const CORNER_SCALE = 0.46;
/**
 * Over animation the cutout slides down so the headline has room above the head.
 * It is not shrunk: shoulders that touch the frame edge would show a straight cut.
 */
const OVER_DROP = 0.2;
/** Frames the take spends sliding between full frame and the bottom half, in the archive style. */
const GLIDE_FRAMES = 11;
/** In the archive style the speaker stands lower still, below the evidence. */
const ARCHIVE_DROP = 0.3;
/** Where the speaker's hair begins when they stand in front of the evidence, as a share of frame height. Evidence below it cannot be read. */
const HEAD_TOP = 0.38;
/** How far the take is shifted up in the split view, as a share of frame height. */
const SPLIT_SHIFT = 0.12;

/** Punch-in: snap in on the emphasised word, hold, ease back out. */
const punch = (ms: number, scene: Scene) => {
  let z = 0;
  for (const t of scene.emphasisMs) {
    const hold = Math.min(t + 1100, scene.endMs);
    z = Math.max(z, interpolate(ms, [t, t + 100, hold, hold + 260], [0, 1, 1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}));
  }
  return 1 + 0.14 * z;
};

/** The animation layer for one scene, behind or beside the speaker. */
const SceneGraphics: React.FC<{scene: Scene; index: number; props: ReelProps; frames: number}> = ({scene, index, props, frames}) => {
  const {height, fps} = useVideoConfig();
  const frame = useCurrentFrame();
  if (scene.layout === 'full') return null;
  const box: Record<Exclude<Layout, 'full'>, {top: number; height: number}> = {
    cutout_over: {top: height * 0.04, height: height * 0.2},
    split: {top: height * 0.05, height: height * 0.4},
    full_animation: {top: height * 0.12, height: height * 0.6},
    corner: {top: height * 0.08, height: height * 0.4},
  };
  if (props.style === 'archive') {
    // Evidence is the point here, so it gets more room than a headline does: behind the speaker it fills the top half.
    const room: typeof box = {
      cutout_over: {top: height * 0.035, height: height * 0.47},
      split: {top: height * 0.02, height: height * 0.45},
      full_animation: {top: height * 0.1, height: height * 0.62},
      corner: {top: height * 0.05, height: height * 0.46},
    };
    // How many cards came before this one: the card's quiet variations turn on it.
    const order = props.scenes.slice(0, index).filter((s) => s.insert.type !== 'none').length;
    // A print that stacks lies on the evidence shown before it, back as far as that chain of stacking runs.
    // Behind the speaker there is no room for a pile, so it is left out there.
    const under: Extract<Scene['insert'], {type: 'evidence'}>[] = [];
    for (let i = index, stacks = scene.insert.type === 'evidence' && !!scene.insert.stack && scene.layout !== 'cutout_over'; stacks && under.length < 2; ) {
      do i--;
      while (i >= 0 && props.scenes[i].insert.type !== 'evidence');
      const below = props.scenes[i]?.insert;
      if (below?.type !== 'evidence') break;
      under.push(below);
      stacks = !!below.stack;
    }
    // While the opening's title is up the evidence keeps below it, and takes the room back as the title leaves.
    const titleEnd = index === 0 && props.hook ? Math.round((props.hook.endMs / 1000) * fps) : 0;
    const under_title = titleEnd ? interpolate(frame, [titleEnd - 5, titleEnd + 9], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic)}) : 0;
    const whole = room[scene.layout];
    const lowered = Math.max(0, height * (HOOK_BAND.top + HOOK_BAND.height + 0.02) - whole.top) * under_title;
    const made = {top: whole.top + lowered, height: whole.height - lowered};
    // An animated opening has the top of the frame to itself: the evidence of a scene under it comes in when it has gone.
    const held = props.opening ? Math.max(0, Math.round(((props.opening.endMs - scene.startMs) / 1000) * fps)) : 0;
    return (
      <AbsoluteFill>
        <Far>
          <ArchiveBackdrop brand={props.brand} />
          <Bokeh depth={0.5} />
        </Far>
        {held < frames ? (
          <Sequence from={held} durationInFrames={frames - held} layout="none">
            <ArchiveInsert insert={scene.insert} brand={props.brand} box={made} index={index} order={order} under={under} durationInFrames={frames - held} creditAbove={scene.layout === 'cutout_over'} landed={index === 0 && !props.opening} clearBelow={scene.layout === 'cutout_over' ? height * HEAD_TOP : undefined} />
          </Sequence>
        ) : null}
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill>
      <Backdrop brand={props.brand} seed={index} />
      <InsertView insert={scene.insert} brand={props.brand} box={box[scene.layout]} durationInFrames={frames} />
    </AbsoluteFill>
  );
};

export const Reel: React.FC<ReelProps> = (props) => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const ms = (frame / fps) * 1000;
  const toFrame = (t: number) => Math.round((t / 1000) * fps);
  const scene = props.scenes.find((s) => ms >= s.startMs && ms < s.endMs) ?? props.scenes[props.scenes.length - 1];
  const layout: Layout = scene?.layout ?? 'full';

  // The take plays straight through, and so does each cutout over its stretch; each layout only restyles them.
  const showBase = layout === 'full' || layout === 'split';
  const showCutout = showsCutout(layout);
  const zoom = scene && layout === 'full' && props.punchIns ? punch(ms, scene) : 1;
  const sceneFrame = scene ? frame - toFrame(scene.startMs) : 0;
  const settle = interpolate(sceneFrame, [0, 7], [0, 1], {extrapolateRight: 'clamp'});

  // The archive style has two states, face and evidence, and glides between them: the take slides
  // down into the bottom half and back, so a change of state reads as one continuous shot.
  const archive = props.style === 'archive';
  const half = (s?: Scene) => (s?.layout === 'split' ? 1 : 0);
  const before = props.scenes[props.scenes.indexOf(scene) - 1] ?? scene;
  const glide = interpolate(sceneFrame, [0, GLIDE_FRAMES], [half(before), half(scene)], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic)});

  // The same for evidence behind the speaker: the room fades away as the speaker slides down in front of the desk.
  const behind = (s?: Scene) => (s?.layout === 'cutout_over' ? 1 : 0);
  const sink = archive ? interpolate(sceneFrame, [0, GLIDE_FRAMES], [behind(before), behind(scene)], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic)}) : 0;

  // With no camera the speaker is out of shot. They leave and come back by the foot of the frame, in front of the desk
  // all the way, so the room they were filmed in is never seen on the way.
  const away = (s?: Scene) => s?.layout === 'full_animation';
  const offstage = archive && ((away(before) && behind(scene)) || (behind(before) && away(scene)));
  const exit = offstage ? (1 - sink) * (1 - ARCHIVE_DROP) : 0;

  // Between the half screen and the cutout the frame stays where it is and the room fades out of it,
  // while the speaker moves straight from one place to the other: no trip through the full screen.
  const cross = (half(before) && behind(scene)) || (behind(before) && half(scene));
  const speakerY = height * ((0.5 - SPLIT_SHIFT) * glide + ARCHIVE_DROP * (offstage ? 1 : sink) + exit);
  const clipTop = cross ? height / 2 : (glide * height) / 2;
  const lined = clipTop > height * 0.01;
  const baseBox: React.CSSProperties = archive
    ? {position: 'absolute', left: 0, top: clipTop, width, height: height - clipTop, overflow: 'hidden', borderTop: lined ? `10px solid ${props.brand.accent}` : undefined}
    : layout === 'split'
      ? {position: 'absolute', left: 0, top: height / 2, width, height: height / 2, overflow: 'hidden', borderTop: `10px solid ${props.brand.accent}`}
      : {position: 'absolute', inset: 0, overflow: 'hidden'};

  const cutoutStyle: React.CSSProperties =
    layout === 'corner'
      ? {
          ...fill,
          transformOrigin: '100% 100%',
          transform: `translate(${-20 + (1 - settle) * 120}px, 0px) scale(${CORNER_SCALE})`,
          filter: 'drop-shadow(0 0 28px rgba(0,0,0,0.6))',
        }
      : archive
        ? // Kept the same size as the take, so the cutout sits exactly on the speaker while the room fades.
          {...fill, transform: `translateY(${speakerY}px)`, filter: 'drop-shadow(0 0 40px rgba(0,0,0,0.55))'}
        : {...fill, transformOrigin: '50% 100%', transform: `translateY(${height * OVER_DROP}px) scale(${1.04 - 0.04 * settle})`, filter: 'drop-shadow(0 0 40px rgba(0,0,0,0.45))'};

  return (
    <AbsoluteFill style={{backgroundColor: '#000'}}>
      {/* What the camera of an animated opening films. Without one it is at rest and changes nothing. */}
      <CameraWorld opening={archive ? props.opening : undefined}>
      {archive ? <Far><ArchiveBackdrop brand={props.brand} /></Far> : null}
      {props.scenes.map((s, i) => {
        const from = toFrame(s.startMs);
        const frames = Math.max(1, toFrame(s.endMs) - from);
        return (
          <Sequence key={i} from={from} durationInFrames={frames}>
            <SceneGraphics scene={s} index={i} props={props} frames={frames} />
          </Sequence>
        );
      })}
      {/* The opening starts in front of the speaker; once they have stepped through it, it is behind and above them. */}
      {archive && props.opening && frame >= STEP_SWAP ? <OpeningView opening={props.opening} /> : null}

      <div style={{...baseBox, opacity: archive ? (layout === 'corner' || layout === 'full_animation' || offstage ? 0 : 1 - sink) : showBase ? 1 : 0}}>
        {/* Same size as the frame; in the split view it is shifted up so the face sits in the half. */}
        <Video
          src={staticFile(props.video)}
          style={{
            position: 'absolute',
            left: 0,
            top: archive ? speakerY - clipTop - (lined ? 10 : 0) : layout === 'split' ? -height * SPLIT_SHIFT : 0,
            width,
            height,
            transformOrigin: '50% 38%',
            transform: `scale(${zoom})`,
          }}
        />
      </div>

      <Near style={{opacity: (archive ? sink > 0 : showCutout) ? 1 : 0}}>
        {props.cutouts ? (
          props.cutouts.map((c) => (
            <Sequence key={c.src} from={c.from} durationInFrames={c.frames}>
              <Video src={staticFile(c.src)} muted style={cutoutStyle} />
            </Sequence>
          ))
        ) : (
          <Video src={staticFile(props.foreground)} muted style={cutoutStyle} />
        )}
      </Near>
      {archive && props.opening && frame < STEP_SWAP ? <OpeningView opening={props.opening} /> : null}
      <Bokeh depth={1.9} />
      </CameraWorld>

      {archive && props.hook ? <HookTitle text={props.hook.text} brand={props.brand} endFrame={toFrame(props.hook.endMs)} /> : null}
      {props.captions ? <Captions words={props.words} brand={props.brand} centerY={height * (archive && layout !== 'corner' && layout !== 'full_animation' ? captionY.full + (captionY.split - captionY.full) * glide + (0.86 - captionY.full) * sink : captionY[layout])} /> : null}
    </AbsoluteFill>
  );
};
