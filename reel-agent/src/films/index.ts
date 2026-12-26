import * as brex from './brex';
import {MADE} from './made';
import * as take1 from './take1';

/**
 * The speaker in a round badge. 'cutout' shows the speaker cut out over a flat
 * colour; 'circle' shows the take as filmed. cx, cy and r are shares of the frame width/height/width.
 */
export type FaceCue = {from: number; to: number; mode: 'cutout' | 'circle'; cx: number; cy: number; r: number; fill: string};
export type Film = {
  /** Drawn behind the speaker. */
  drawBack: (ctx: CanvasRenderingContext2D, t: number, w: number, h: number) => void;
  /** Drawn in front of the speaker. */
  drawFront: (ctx: CanvasRenderingContext2D, t: number, w: number, h: number) => void;
  /** When the speaker is on screen. The rest of the time the animation has the frame. */
  face: FaceCue[];
};

/** Films are written per take: the animation is timed to that take's words. The made ones are staged by the pipeline. */
export const FILMS: Record<string, Film> = {take1: take1 as unknown as Film, brex: brex as unknown as Film, ...MADE};
