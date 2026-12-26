import React from 'react';
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import type {Brand, Insert} from '../types';

/** Moving branded backdrop: drifting colour fields over a slow grid. */
export const Backdrop: React.FC<{brand: Brand; seed: number}> = ({brand, seed}) => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const t = frame / 30 + seed * 7;
  const blob = (i: number, color: string, size: number) => {
    const x = width * (0.5 + 0.38 * Math.sin(t * 0.5 + i * 2.1 + seed));
    const y = height * (0.45 + 0.36 * Math.cos(t * 0.37 + i * 1.3 + seed));
    return (
      <div
        style={{
          position: 'absolute',
          left: x - size / 2,
          top: y - size / 2,
          width: size,
          height: size,
          borderRadius: '50%',
          background: `radial-gradient(circle, ${color} 0%, transparent 68%)`,
          opacity: 0.75,
        }}
      />
    );
  };
  const drift = (t * 40) % 120;
  return (
    <AbsoluteFill style={{background: `linear-gradient(160deg, ${brand.bg} 0%, ${brand.bg2} 100%)`, overflow: 'hidden'}}>
      {blob(0, brand.accent2, 1300)}
      {blob(1, brand.accent, 700)}
      {blob(2, brand.accent2, 900)}
      <AbsoluteFill
        style={{
          backgroundImage:
            'linear-gradient(rgba(255,255,255,0.07) 2px, transparent 2px), linear-gradient(90deg, rgba(255,255,255,0.07) 2px, transparent 2px)',
          backgroundSize: '120px 120px',
          backgroundPosition: `0px ${drift}px`,
        }}
      />
    </AbsoluteFill>
  );
};

const useIn = (delay: number) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  return spring({frame: frame - delay, fps, config: {damping: 14, stiffness: 160, mass: 0.7}});
};

const Rise: React.FC<{delay: number; children: React.ReactNode; style?: React.CSSProperties}> = ({delay, children, style}) => {
  const p = useIn(delay);
  return (
    <div style={{opacity: Math.min(1, p * 1.4), transform: `translateY(${(1 - p) * 70}px) scale(${0.9 + 0.1 * p})`, ...style}}>
      {children}
    </div>
  );
};

/** Font size that keeps the longest word inside the given width. */
const fit = (text: string, max: number, width: number) => {
  const longest = Math.max(...text.split(/\s+/).map((w) => w.length), 1);
  return Math.min(max, Math.floor(width / (longest * 0.62)));
};

/**
 * The animated insert for one scene. `box` is the area it may use, so the same
 * insert works full-frame, in the top half, or above a corner cutout.
 */
export const InsertView: React.FC<{
  insert: Insert;
  brand: Brand;
  box: {top: number; height: number};
  durationInFrames: number;
}> = ({insert, brand, box, durationInFrames}) => {
  const frame = useCurrentFrame();
  const {width} = useVideoConfig();
  const p = useIn(0);
  const inner = width - 160;
  const base: React.CSSProperties = {
    position: 'absolute',
    left: 80,
    width: inner,
    top: box.top,
    height: box.height,
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
    fontFamily: brand.font,
    color: brand.text,
    fontWeight: 900,
    letterSpacing: '-0.02em',
    lineHeight: 1.02,
  };
  // Evidence and quotes belong to the archive style, which draws them itself.
  if (insert.type === 'none' || insert.type === 'evidence' || insert.type === 'quote') return null;

  if (insert.type === 'headline') {
    const words = insert.title.toUpperCase().split(/\s+/);
    // Largest size at which the whole title fits the box, by area and by longest word.
    const byArea = Math.sqrt((inner * box.height) / (insert.title.length * 0.62 * 1.25));
    const size = Math.floor(Math.min(fit(insert.title, 190, inner), byArea));
    return (
      <div style={{...base, alignItems: 'center', textAlign: 'center', flexDirection: 'row', flexWrap: 'wrap', alignContent: 'center', gap: `0 ${size * 0.28}px`, fontSize: size}}>
        {words.map((w, i) => (
          <Rise key={i} delay={i * 3} style={{color: i === words.length - 1 ? brand.accent : brand.text}}>
            {w}
          </Rise>
        ))}
      </div>
    );
  }

  if (insert.type === 'stat') {
    const size = Math.min(420, Math.floor(inner / (Math.max(insert.value.length, 2) * 0.6)), box.height * 0.5);
    return (
      <div style={{...base, alignItems: 'center', textAlign: 'center', gap: 30}}>
        <div style={{fontSize: size, color: brand.accent, transform: `scale(${0.6 + 0.4 * p})`, opacity: Math.min(1, p * 1.5)}}>{insert.value}</div>
        <Rise delay={6} style={{fontSize: 76, fontWeight: 800, textTransform: 'uppercase'}}>
          {insert.label}
        </Rise>
        <div style={{height: 14, borderRadius: 7, background: brand.accent2, width: interpolate(frame, [4, 22], [0, inner * 0.6], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})}} />
      </div>
    );
  }

  if (insert.type === 'bullets') {
    // Spread the items across the first two thirds of the scene.
    const step = Math.max(6, Math.floor((durationInFrames * 0.66) / insert.items.length));
    const size = Math.min(92, Math.floor((box.height - (insert.title ? 170 : 0)) / (insert.items.length * 1.7)));
    return (
      <div style={{...base, gap: size * 0.45}}>
        {insert.title ? (
          <Rise delay={0} style={{fontSize: fit(insert.title, 110, inner), color: brand.accent, textTransform: 'uppercase', marginBottom: 20}}>
            {insert.title}
          </Rise>
        ) : null}
        {insert.items.map((it, i) => (
          <Rise key={i} delay={4 + i * step} style={{display: 'flex', alignItems: 'center', gap: 32, fontSize: size, fontWeight: 800}}>
            <span style={{flex: 'none', width: size * 1.15, height: size * 1.15, borderRadius: size * 0.3, background: brand.accent, color: brand.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: size * 0.72}}>
              {i + 1}
            </span>
            <span>{it}</span>
          </Rise>
        ))}
      </div>
    );
  }

  // keywords
  const step = Math.max(4, Math.floor((durationInFrames * 0.5) / insert.items.length));
  const size = Math.min(120, Math.floor(box.height / (insert.items.length * 1.9)));
  return (
    <div style={{...base, alignItems: 'center', gap: size * 0.4}}>
      {insert.items.map((it, i) => {
        const filled = i % 2 === 0;
        return (
          <Rise
            key={i}
            delay={i * step}
            style={{
              fontSize: Math.min(size, fit(it, size, inner - 120)),
              padding: `${size * 0.22}px ${size * 0.5}px`,
              borderRadius: size,
              textTransform: 'uppercase',
              background: filled ? brand.accent : 'rgba(255,255,255,0.1)',
              color: filled ? brand.bg : brand.text,
              border: filled ? 'none' : `5px solid ${brand.text}`,
              rotate: `${(i % 2 ? 1 : -1) * 2}deg`,
            }}
          >
            {it}
          </Rise>
        );
      })}
    </div>
  );
};
