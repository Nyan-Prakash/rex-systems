import React, {useMemo} from 'react';
import {createTikTokStyleCaptions, type Caption} from '@remotion/captions';
import {spring, useCurrentFrame, useVideoConfig} from 'remotion';
import type {Brand, Word} from '../types';

/** Word-by-word highlight captions, a few words per page. */
export const Captions: React.FC<{words: Word[]; brand: Brand; centerY: number}> = ({words, brand, centerY}) => {
  const frame = useCurrentFrame();
  const {fps, width} = useVideoConfig();
  const pages = useMemo(() => {
    const captions: Caption[] = words.map((w) => ({
      text: ' ' + w.text,
      startMs: w.startMs,
      endMs: w.endMs,
      timestampMs: (w.startMs + w.endMs) / 2,
      confidence: null,
    }));
    return createTikTokStyleCaptions({captions, combineTokensWithinMilliseconds: 900}).pages;
  }, [words]);

  const ms = (frame / fps) * 1000;
  const index = pages.findIndex((p, i) => {
    const end = Math.min(p.startMs + p.durationMs + 250, pages[i + 1]?.startMs ?? Infinity);
    return ms >= p.startMs && ms < end;
  });
  if (index < 0) return null;
  const page = pages[index];
  const pop = spring({frame: frame - (page.startMs / 1000) * fps, fps, config: {damping: 15, stiffness: 220, mass: 0.5}});

  return (
    <div
      style={{
        position: 'absolute',
        left: 70,
        width: width - 140,
        top: centerY,
        transform: `translateY(-50%) scale(${0.85 + 0.15 * pop})`,
        textAlign: 'center',
        fontFamily: brand.font,
        fontWeight: 900,
        fontSize: 84,
        lineHeight: 1.12,
        letterSpacing: '-0.01em',
        textTransform: 'uppercase',
        color: brand.text,
        WebkitTextStroke: '16px #000',
        paintOrder: 'stroke fill',
        textShadow: '0 8px 24px rgba(0,0,0,0.55)',
      }}
    >
      {page.tokens.map((t, i) => {
        const active = ms >= t.fromMs && ms < t.toMs;
        const said = ms >= t.toMs;
        return (
          <span key={i} style={{color: active ? brand.accent : brand.text, opacity: active || said ? 1 : 0.92, whiteSpace: 'pre-wrap'}}>
            {t.text}
          </span>
        );
      })}
    </div>
  );
};

/** Caption card for the cartoon films: a paper slab with an ink border, a few words at a time. */
export const ToonCaptions: React.FC<{words: Word[]; centerY: number}> = ({words, centerY}) => {
  const frame = useCurrentFrame();
  const {fps, width} = useVideoConfig();
  const pages = useMemo(() => {
    const captions: Caption[] = words.map((w) => ({text: ' ' + w.text, startMs: w.startMs, endMs: w.endMs, timestampMs: (w.startMs + w.endMs) / 2, confidence: null}));
    return createTikTokStyleCaptions({captions, combineTokensWithinMilliseconds: 1100}).pages;
  }, [words]);
  const ms = (frame / fps) * 1000;
  const index = pages.findIndex((p, i) => ms >= p.startMs && ms < Math.min(p.startMs + p.durationMs + 300, pages[i + 1]?.startMs ?? Infinity));
  if (index < 0) return null;
  const page = pages[index];
  const rise = spring({frame: frame - (page.startMs / 1000) * fps, fps, config: {damping: 16, stiffness: 240, mass: 0.5}});
  const ink = '#2B2420';
  return (
    <div style={{position: 'absolute', left: 0, width, top: centerY, transform: `translateY(calc(-50% + ${(1 - rise) * 18}px))`, display: 'flex', justifyContent: 'center'}}>
      <div
        style={{
          maxWidth: width - 150,
          padding: '20px 44px 24px',
          background: '#FBF6EA',
          border: `6px solid ${ink}`,
          borderRadius: 34,
          boxShadow: '10px 9px 0 #E8B43A',
          fontFamily: 'Jost',
          fontWeight: 700,
          fontSize: 62,
          lineHeight: 1.15,
          textAlign: 'center',
          color: ink,
        }}
      >
        {page.tokens.map((tok, i) => (
          <span key={i} style={{color: ms >= tok.fromMs && ms < tok.toMs ? '#D8452F' : ink, whiteSpace: 'pre-wrap'}}>
            {i === 0 ? tok.text.trimStart() : tok.text}
          </span>
        ))}
      </div>
    </div>
  );
};
