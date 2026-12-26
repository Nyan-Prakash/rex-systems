import type {SfxCue} from '../pipeline/sfx';

// Sound cues for the brex film. Times match the animation in brex.ts.
// Sparse on purpose: one sound per beat that matters.
export const cues: SfxCue[] = [
  // hook: six billion, the gold, then none
  {t: 0.72, kind: 'pop'}, {t: 2.0, kind: 'coin'}, {t: 2.15, kind: 'coin', gain: 0.8}, {t: 4.4, kind: 'thud', gain: 1.1},
  // a penny stock in Calgary nobody had heard of
  {t: 4.9, kind: 'whoosh'}, {t: 5.6, kind: 'tick'}, {t: 6.6, kind: 'pop'}, {t: 8.3, kind: 'pop', gain: 0.7}, {t: 9.2, kind: 'pop', gain: 0.7},
  // the find
  {t: 9.8, kind: 'whoosh'}, {t: 11.25, kind: 'pop'}, {t: 12.4, kind: 'ding'}, {t: 14.55, kind: 'pop', gain: 0.8},
  // the stock goes up
  {t: 15.74, kind: 'whoosh'}, {t: 15.9, kind: 'rise'}, {t: 17.65, kind: 'pop'},
  ...Array.from({length: 5}, (_, i): SfxCue => ({t: 18.05 + i * 0.17, kind: 'tick', gain: 0.6 + i * 0.08})),
  {t: 18.95, kind: 'coin'}, {t: 19.2, kind: 'coin', gain: 0.8},
  // the trick
  {t: 20.08, kind: 'whoosh'}, {t: 20.75, kind: 'pop'},
  // gold dust on the samples
  {t: 24.41, kind: 'whoosh', gain: 0.8}, {t: 26.55, kind: 'pop', gain: 0.8}, {t: 27.2, kind: 'ding', gain: 0.6}, {t: 28.43, kind: 'thud'},
  // the mining company drills
  {t: 29.43, kind: 'whoosh'}, {t: 30.55, kind: 'pop'}, {t: 33.3, kind: 'pop', gain: 0.7},
  // right before the results
  {t: 34.57, kind: 'whoosh', gain: 0.8},
  ...Array.from({length: 4}, (_, i): SfxCue => ({t: 36.0 + i * 0.5, kind: 'tick', gain: 0.6})),
  // the helicopter
  {t: 41.0, kind: 'fall'}, {t: 42.45, kind: 'pop', gain: 0.6},
  // what a coincidence
  {t: 43.08, kind: 'whoosh'}, {t: 43.3, kind: 'ding', gain: 0.8},
  // no gold
  {t: 44.3, kind: 'whoosh', gain: 0.8}, {t: 46.03, kind: 'thud', gain: 1.1},
  // the audit
  {t: 47.18, kind: 'whoosh', gain: 0.8}, {t: 50.5, kind: 'slice'}, {t: 50.7, kind: 'slice', gain: 0.9}, {t: 51.13, kind: 'thud'},
  // the biggest fraud
  {t: 51.8, kind: 'whoosh'}, {t: 53.95, kind: 'thud', gain: 1.15}, {t: 54.25, kind: 'pop', gain: 0.7},
];
