import React from 'react';
import { useReducedMotion } from 'motion/react';

interface HorseLoadingIndicatorProps {
  className?: string;
}

const animatedHorse = new URL('../../../horse-loader-fast.gif', import.meta.url).href;

export const HorseLoadingIndicator: React.FC<HorseLoadingIndicatorProps> = ({ className = '' }) => {
  const reducedMotion = useReducedMotion();
  const src = reducedMotion
    ? '/images/horse-loader-fast-static.png'
    : animatedHorse;

  return (
    <span className={`mm-action-horse ${className}`.trim()} aria-hidden="true">
      <img src={src} alt="" draggable={false} />
    </span>
  );
};
