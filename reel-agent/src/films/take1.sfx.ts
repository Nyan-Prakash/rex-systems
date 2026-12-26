import type {SfxCue} from '../pipeline/sfx';

// Sound cues for the take1 film. Times match the animation in take1.ts.
// Kept sparse on purpose: one sound per beat that matters, not one per thing that moves.
export const cues: SfxCue[] = [
  // intro: the year, the envelopes, the money going
  {t: 0.5, kind: 'pop'}, {t: 2.95, kind: 'whoosh', gain: 0.5}, {t: 5.0, kind: 'fall', gain: 0.8},
  // Dallas: the flight, then the king's crown landing
  {t: 6.4, kind: 'whoosh'}, {t: 8.3, kind: 'pop'}, {t: 9.05, kind: 'ding'},
  // 9,000 stores: the counter, the stamp, the fortune
  {t: 10.6, kind: 'whoosh'},
  ...Array.from({length: 6}, (_, i): SfxCue => ({t: 10.75 + i * 0.15, kind: 'tick', gain: 0.6 + i * 0.08})),
  {t: 13.58, kind: 'thud'}, {t: 14.85, kind: 'coin'}, {t: 15.05, kind: 'coin', gain: 0.8},
  // the pitch
  {t: 15.6, kind: 'whoosh'}, {t: 17.1, kind: 'ding'},
  // struggling not to laugh
  {t: 20.2, kind: 'whoosh'}, {t: 23.7, kind: 'pop'}, {t: 24.2, kind: 'pop', gain: 0.8},
  // NO.
  {t: 25.5, kind: 'thud', gain: 1.15},
  // flew home, broke, kept going
  {t: 26.0, kind: 'whoosh', gain: 0.8}, {t: 27.66, kind: 'thud', gain: 0.8},
  // dropped late fees, started streaming
  {t: 29.78, kind: 'slice'}, {t: 30.75, kind: 'pop'},
  // ten years later
  {t: 31.7, kind: 'whoosh'}, {t: 33.92, kind: 'thud'},
  // hundreds of billions
  {t: 34.5, kind: 'whoosh', gain: 0.8}, {t: 34.9, kind: 'rise'}, {t: 36.1, kind: 'pop'},
  // one store left
  {t: 37.2, kind: 'whoosh'}, {t: 39.55, kind: 'pop', gain: 0.8},
  // still renting, and the last line
  {t: 41.9, kind: 'whoosh'}, {t: 42.85, kind: 'ding', gain: 0.8},
];
