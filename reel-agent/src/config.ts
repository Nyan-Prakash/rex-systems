import type {Brand, Layout} from './types';
import {LAYOUTS} from './types';

/** Editing and cutout settings, with the defaults from the design doc. */
export type Settings = {
  cutTightness: 'natural' | 'tight' | 'very-tight';
  removeFillers: boolean;
  layoutsEnabled: Layout[];
  animationAmount: 'low' | 'medium' | 'high';
  captions: boolean;
  punchIns: boolean;
  width: number;
  height: number;
  fps: number;
  mattingModel: 'modnet' | 'ben2-base';
  whisperModel: string;
  brand: Brand;
  /** Animation-led film to composite instead of the layout timeline. */
  film?: string;
};

export const defaults: Settings = {
  cutTightness: 'tight',
  removeFillers: true,
  layoutsEnabled: [...LAYOUTS],
  animationAmount: 'medium',
  captions: true,
  punchIns: true,
  width: 1080,
  height: 1920,
  fps: 30,
  mattingModel: 'modnet',
  whisperModel: 'small.en',
  // Placeholder brand until a reference video defines the real one.
  brand: {
    bg: '#0b1020',
    bg2: '#1b1464',
    accent: '#c6ff3d',
    accent2: '#7c5cff',
    text: '#ffffff',
    font: '-apple-system, "SF Pro Display", "Helvetica Neue", Arial, sans-serif',
  },
};

/** The archive style: a dark desk, cream paper, a yellow highlighter. */
export const archiveBrand: Brand = {
  bg: '#141210',
  bg2: '#2E2A25',
  accent: '#F6DC3B',
  accent2: '#C8321F',
  text: '#ffffff',
  font: defaults.brand.font,
};

/** The blueprint style: dark blue paper, warm white type, one coral accent. */
export const blueprintBrand: Brand = {
  bg: '#112B63',
  bg2: '#0A1B45',
  accent: '#FF8A7A',
  accent2: '#FF8A7A',
  text: '#F3F1EA',
  font: '"Helvetica Neue", Helvetica, Arial, sans-serif',
};

/** Longest silence kept between words, per tightness. */
export const maxGapMs = {natural: 500, tight: 250, 'very-tight': 120} as const;
/** Share of runtime that should be plain talking head, per animation amount. */
export const fullShare = {low: 0.65, medium: 0.4, high: 0.2} as const;
