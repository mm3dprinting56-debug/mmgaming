import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useMediaQuery } from './hooks';

const CAR_DURATION = 1.05;
const CAR_DELAY = 0.12;

export const RacingCar: React.FC = () => (
  <svg viewBox="0 0 440 130" className="mm-reflect block w-full" role="presentation">
    <defs>
      <linearGradient id="mm-body" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#3a4a6e" />
        <stop offset="0.35" stopColor="#141a2b" />
        <stop offset="1" stopColor="#05070b" />
      </linearGradient>
      <linearGradient id="mm-glass" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#8fb0ff" stopOpacity="0.55" />
        <stop offset="1" stopColor="#0a0f1c" stopOpacity="0.95" />
      </linearGradient>
      <radialGradient id="mm-head" cx="1" cy="0.5" r="1">
        <stop offset="0" stopColor="#fff" />
        <stop offset="1" stopColor="#9bb8ff" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="mm-rim" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#d8dde8" />
        <stop offset="1" stopColor="#5b6272" />
      </linearGradient>
    </defs>
    {/* underglow */}
    <ellipse cx="220" cy="112" rx="200" ry="9" fill="#e0338f" opacity="0.45" />
    {/* body */}
    <path
      d="M14 92 C12 82 30 74 62 70 L126 60 C148 40 180 26 218 24 C258 22 292 34 312 50 L356 58 C390 62 420 70 424 84 L424 96 L14 98 Z"
      fill="url(#mm-body)"
    />
    {/* shoulder highlight */}
    <path d="M40 80 C120 66 300 62 412 82" stroke="#6f93ff" strokeWidth="1.6" fill="none" opacity="0.8" />
    {/* cabin glass */}
    <path d="M140 60 C160 42 188 32 220 31 C256 30 284 40 300 54 L150 62 Z" fill="url(#mm-glass)" />
    <path d="M218 31 L214 61" stroke="#05070b" strokeWidth="2" />
    {/* intake + diffuser details */}
    <path d="M330 72 L370 76 L368 82 L328 78 Z" fill="#05070b" opacity="0.8" />
    <rect x="12" y="92" width="410" height="6" fill="#05070b" />
    {/* lights */}
    <path d="M404 72 L424 78 L424 84 L400 80 Z" fill="#fff" />
    <rect x="14" y="78" width="22" height="4" rx="2" fill="#ff2d4a" />
    {/* wheel arches */}
    <circle cx="94" cy="98" r="29" fill="#030407" />
    <circle cx="340" cy="98" r="29" fill="#030407" />
    {/* wheels */}
    {[94, 340].map((cx) => (
      <g key={cx}>
        <circle cx={cx} cy="98" r="25" fill="#0a0b0f" />
        <g className="mm-wheel-spin">
          <circle cx={cx} cy="98" r="17" fill="url(#mm-rim)" />
          {[0, 60, 120].map((a) => (
            <rect key={a} x={cx - 1.5} y="82" width="3" height="32" fill="#2a2f3b" transform={`rotate(${a} ${cx} 98)`} />
          ))}
          <circle cx={cx} cy="98" r="4" fill="#0a0b0f" />
        </g>
      </g>
    ))}
    {/* headlight beam */}
    <path d="M420 78 L440 70 L440 94 Z" fill="url(#mm-head)" opacity="0.9" />
  </svg>
);

const SMOKE_X = [6, 14, 22, 30, 38, 46, 54, 62, 70];
/** Seconds until the car's rear passes a given screen x (percent), car moving -30vw → 125vw. */
const smokeDelay = (xp: number) => CAR_DELAY + Math.max(0, (xp - 9 + 30) / 155) * CAR_DURATION;

interface RaceTransitionProps {
  playing: boolean;
}

export const RaceTransition: React.FC<RaceTransitionProps> = ({ playing }) => (
  <TransitionContent playing={playing} />
);

const TransitionContent: React.FC<RaceTransitionProps> = ({ playing }) => {
  const isMobile = useMediaQuery('(max-width: 767px)');
  const smoke = isMobile ? SMOKE_X.filter((_, index) => index % 3 === 0) : SMOKE_X;

  return (
    <AnimatePresence>
      {playing && (
        <motion.div
          key="race"
          className="pointer-events-none fixed inset-0 z-[120] overflow-hidden"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          aria-hidden="true"
        >
          <div className="mm-cinema-overlay absolute inset-0" />
          <div
            className="absolute inset-0"
            style={{ background: 'radial-gradient(70% 45% at 50% 66%, rgba(59,107,255,0.22), transparent 70%)' }}
          />

          {/* distant light streaks for speed */}
          {[28, 36, 44].map((top, i) => (
            <motion.span
              key={top}
              className="absolute h-px w-[40vw] bg-gradient-to-r from-transparent via-white/40 to-transparent"
              style={{ top: `${top}%` }}
              initial={{ x: '120vw' }}
              animate={{ x: '-60vw' }}
              transition={{ duration: 0.55, delay: 0.1 + i * 0.12, ease: 'linear' }}
            />
          ))}

          {/* road */}
          <div className="mm-road absolute inset-x-0 bottom-0 h-[38dvh]">
            <div className="mm-lane mm-race-lane absolute inset-x-0 top-[44%]" />
          </div>

          {/* tyre smoke left in the car's wake */}
          {smoke.map((x, i) => (
            <motion.span
              key={x}
              className="mm-race-smoke absolute rounded-full"
              style={{
                left: `${x}%`,
                bottom: '36dvh',
                width: 110 + (i % 3) * 30,
                height: 110 + (i % 3) * 30,
                background: 'radial-gradient(circle, rgba(235,238,245,0.6), transparent 65%)',
                filter: 'blur(6px)',
              }}
              initial={{ opacity: 0, scale: 0.4, x: 0 }}
              animate={{ opacity: [0, 0.7, 0], scale: [0.4, 1.8, 2.8], x: [0, -30, -80] }}
              transition={{ duration: 0.9, delay: smokeDelay(x), ease: 'easeOut' }}
            />
          ))}

          {/* car with motion blur streak */}
          <motion.div
            className="absolute bottom-[31dvh] w-[min(72vw,560px)]"
            initial={{ x: '-30vw' }}
            animate={{ x: '125vw' }}
            transition={{ duration: CAR_DURATION, delay: CAR_DELAY, ease: 'linear' }}
          >
            <div
              className="mm-race-motion-blur absolute right-full top-[45%] h-[28%] w-[70%] -translate-y-1/2"
              style={{ background: 'linear-gradient(to left, rgba(120,160,255,0.45), transparent)', filter: 'blur(8px)' }}
            />
            <div style={{ transform: 'skewX(-8deg)' }}>
              <RacingCar />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
