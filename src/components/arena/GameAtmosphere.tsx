import React from 'react';
import { SceneId } from '../../data/gameMedia';

const rnd = (i: number, seed = 1) => {
  const x = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

interface ParticlesProps {
  n: number;
  className: string;
  seed?: number;
  size?: [number, number];
  duration?: [number, number];
  top?: [number, number];
  tone?: string;
}

const Particles: React.FC<ParticlesProps> = ({ n, className, seed = 1, size = [2, 5], duration = [5, 10], top, tone }) => (
  <>
    {Array.from({ length: n }, (_, i) => {
      const s = size[0] + rnd(i, seed + 3) * (size[1] - size[0]);
      const d = duration[0] + rnd(i, seed + 2) * (duration[1] - duration[0]);
      return (
        <span
          key={i}
          className={`mm-p ${className}`}
          data-tone={tone}
          style={{
            left: `${rnd(i, seed) * 100}%`,
            top: top ? `${top[0] + rnd(i, seed + 5) * (top[1] - top[0])}%` : undefined,
            width: className.includes('mm-streak') ? undefined : s,
            height: className.includes('mm-streak') ? undefined : s,
            animationDuration: `${d}s`,
            animationDelay: `${-rnd(i, seed + 1) * d}s`,
          }}
        />
      );
    })}
  </>
);

const Streaks: React.FC<{ n: number; seed: number; tone: string; top: [number, number]; duration: [number, number] }> = ({
  n, seed, tone, top, duration,
}) => (
  <>
    {Array.from({ length: n }, (_, i) => {
      const d = duration[0] + rnd(i, seed + 2) * (duration[1] - duration[0]);
      return (
        <span
          key={i}
          className="mm-streak"
          data-tone={tone}
          style={{
            left: 0,
            top: `${top[0] + rnd(i, seed + 5) * (top[1] - top[0])}%`,
            animationDuration: `${d}s`,
            animationDelay: `${-rnd(i, seed + 1) * d}s`,
            opacity: 0.4 + rnd(i, seed + 7) * 0.6,
          }}
        />
      );
    })}
  </>
);

/** A distinct animated atmosphere per game, layered over its video. Decorative only. */
export const GameAtmosphere: React.FC<{ scene: SceneId; density?: number }> = ({ scene, density = 1 }) => {
  const count = (n: number) => Math.max(1, Math.round(n * density));
  let content: React.ReactNode = null;

  switch (scene) {
    case 'sunset-city':
      content = (
        <>
          <div className="mm-sunset" />
          <Streaks n={count(6)} seed={11} tone="red" top={[62, 80]} duration={[4, 8]} />
          <Streaks n={count(5)} seed={21} tone="white" top={[70, 88]} duration={[3, 6]} />
        </>
      );
      break;
    case 'urban-traffic':
      content = (
        <>
          <div className="mm-haze" />
          <Streaks n={count(6)} seed={31} tone="white" top={[64, 86]} duration={[3.5, 7]} />
          <Streaks n={count(4)} seed={41} tone="red" top={[66, 82]} duration={[4, 8]} />
        </>
      );
      break;
    case 'olympus-fire':
      content = (
        <>
          <div className="mm-flicker" />
          <Particles n={count(26)} className="mm-ember" seed={51} size={[2, 5]} duration={[5, 10]} />
        </>
      );
      break;
    case 'skyline-web':
      content = (
        <svg className="mm-web" viewBox="0 0 1000 600" preserveAspectRatio="none" style={{ inset: 0, width: '100%', height: '100%' }}>
          <path d="M-20 -20 C 260 120 540 90 1020 420" />
          <path d="M-20 40 C 220 200 520 190 1020 520" />
          <path d="M120 -20 C 360 90 640 80 1020 300" />
        </svg>
      );
      break;
    case 'arena-lights':
      content = (
        <>
          <div className="mm-beam" data-side="l" />
          <div className="mm-beam" data-side="r" />
        </>
      );
      break;
    case 'sunset-drift':
      content = (
        <>
          <div className="mm-sunset" />
          <Streaks n={count(10)} seed={61} tone="speed" top={[20, 90]} duration={[0.8, 1.6]} />
          {Array.from({ length: count(4) }, (_, i) => (
            <span key={i} className="mm-smoke" style={{ left: `${8 + i * 9}%`, width: 120, height: 120, animationDelay: `${i * 0.8}s` }} />
          ))}
        </>
      );
      break;
    case 'euro-highway':
      content = (
        <>
          <div className="mm-daynight" />
          <Particles n={count(12)} className="mm-dust" seed={71} size={[2, 4]} duration={[6, 12]} top={[50, 90]} />
        </>
      );
      break;
    case 'circuit-smoke':
      content = (
        <>
          <div className="mm-cockpit" />
          <div className="mm-pillar" data-side="l" />
          <div className="mm-pillar" data-side="r" />
          {Array.from({ length: count(3) }, (_, i) => (
            <span key={i} className="mm-smoke" style={{ left: `${40 + i * 10}%`, width: 140, height: 140, animationDelay: `${i * 1.1}s` }} />
          ))}
        </>
      );
      break;
    case 'quarry-sand':
      content = (
        <>
          <div className="mm-haze" style={{ background: 'linear-gradient(to top, rgba(217,178,122,0.25), transparent)' }} />
          <Particles n={count(34)} className="mm-sand" seed={81} size={[1.5, 4]} duration={[3, 7]} />
        </>
      );
      break;
  }

  return (
    <div className="mm-scene" aria-hidden="true">
      {content}
    </div>
  );
};
