import React from 'react';
import {Composition} from 'remotion';
import {defaults} from '../config';
import {reelPropsSchema, type ReelProps} from '../types';
import {BlueprintReel} from './Blueprint';
import {FilmReel} from './FilmReel';
import {HOOK_FRAMES, HookTwo, Hooks, HOOKS_TOTAL} from './Hooks';
import {Ideas, IDEAS_TOTAL} from './Ideas';
import {Reel} from './Reel';
import {ToonReel} from './ToonReel';

const Main: React.FC<ReelProps> = (props) => 
  // A film whose take was cut out whole (before cutouts were per stretch) keeps its own reel.
  props.film && !props.cutouts ? <FilmReel {...props} /> : props.film || props.style === 'cartoon' ? <ToonReel {...props} /> : props.style === 'blueprint' ? <BlueprintReel {...props} /> : <Reel {...props} />;

const preview: ReelProps = {
  video: 'cut.mp4',
  foreground: 'foreground.webm',
  durationMs: 4000,
  fps: defaults.fps,
  width: defaults.width,
  height: defaults.height,
  words: [],
  scenes: [],
  brand: defaults.brand,
  captions: true,
  punchIns: true,
};

export const Root: React.FC = () => (
  <>
  {/* A sampler of animation ideas, rendered on its own to be looked at. No edit uses it. */}
  <Composition id="Hooks" component={Hooks} durationInFrames={HOOKS_TOTAL} fps={defaults.fps} width={defaults.width} height={defaults.height} />
  <Composition id="HookTwo" component={HookTwo} durationInFrames={HOOK_FRAMES} fps={defaults.fps} width={defaults.width} height={defaults.height} />
  <Composition id="Ideas" component={Ideas} durationInFrames={IDEAS_TOTAL} fps={defaults.fps} width={defaults.width} height={defaults.height} />
  <Composition
    id="Reel"
    component={Main}
    schema={reelPropsSchema}
    defaultProps={preview}
    durationInFrames={120}
    fps={defaults.fps}
    width={defaults.width}
    height={defaults.height}
    calculateMetadata={({props}) => ({
      durationInFrames: Math.max(1, Math.round((props.durationMs / 1000) * props.fps)),
      fps: props.fps,
      width: props.width,
      height: props.height,
    })}
  />
  </>
);
