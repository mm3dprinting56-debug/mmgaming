import React from 'react';
import { motion } from 'motion/react';
import { useMediaQuery } from './hooks';

const PARTICLES = Array.from({ length: 16 }, (_, i) => {
  const angle = (i / 16) * Math.PI * 2;
  const dist = 170 + (i % 4) * 40;
  return { x: Math.cos(angle) * dist, y: Math.sin(angle) * dist, size: 3 + (i % 3) };
});

/** Brief brand-colored success pulse shown while the confirmed booking opens. */
export const SuccessPulse: React.FC = () => {
  const isMobile = useMediaQuery('(max-width: 767px)');
  const particles = isMobile ? PARTICLES.filter((_, index) => index % 3 === 0) : PARTICLES;

  return (
    <motion.div
      className="mm-cinematic mm-cinema-overlay pointer-events-none fixed inset-0 z-[110] flex items-center justify-center"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      role="status"
      aria-label="Booking confirmed"
    >
      <motion.span
        className="mm-pulse-ring"
        initial={{ scale: 0.2, opacity: 0.9 }}
        animate={{ scale: 3.2, opacity: 0 }}
        transition={{ duration: 0.85, ease: 'easeOut' }}
      />
      {particles.map((p, i) => (
        <motion.span
          key={i}
          className="absolute rounded-full bg-[var(--mm-cinema-blue-light)]"
          style={{ width: p.size, height: p.size }}
          initial={{ x: 0, y: 0, opacity: 0 }}
          animate={{ x: p.x, y: p.y, opacity: [0, 1, 0] }}
          transition={{ duration: 0.85, ease: 'easeOut', delay: 0.05 }}
        />
      ))}
      <motion.div
        className="flex flex-col items-center gap-3"
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 0.1, duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      >
        <span className="mm-success-icon flex h-16 w-16 items-center justify-center rounded-full bg-[var(--mm-brand-accent)] shadow-[0_0_40px_rgba(217,35,29,0.8)]">
          <motion.svg className="h-8 w-8" viewBox="0 0 24 24" fill="none">
            <motion.path
              d="m5 12 4 4L19 6"
              stroke="white"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ delay: 0.22, duration: 0.36, ease: 'easeOut' }}
            />
          </motion.svg>
        </span>
        <span className="mm-display text-3xl">Booked</span>
      </motion.div>
    </motion.div>
  );
};
