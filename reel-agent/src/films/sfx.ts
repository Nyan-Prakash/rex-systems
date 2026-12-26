import type {SfxCue} from '../pipeline/sfx';
import {cues as brex} from './brex.sfx';
import {cues as take1} from './take1.sfx';

/** Sound cues per film. Kept apart from the drawing code so the pipeline can read them without a canvas. */
export const FILM_SFX: Record<string, SfxCue[]> = {take1, brex};
