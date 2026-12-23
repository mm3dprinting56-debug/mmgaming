import React, { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';

interface LazyVideoProps {
  src: string;
  poster?: string;
  className?: string;
  /** Extra gate, e.g. only the selected panel should load and play. */
  active?: boolean;
  /** Load immediately (hero) instead of waiting until visible. */
  eager?: boolean;
}

/**
 * Loads its source only after it has been visible, plays only while visible,
 * and falls back to the poster image for reduced-motion users.
 */
export const LazyVideo: React.FC<LazyVideoProps> = ({ src, poster, className = '', active = true, eager = false }) => {
  const ref = useRef<HTMLVideoElement>(null);
  const reduced = useReducedMotion();
  const [visible, setVisible] = useState(false);
  const [armed, setArmed] = useState(eager);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), {
      threshold: 0.1,
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (visible && active) setArmed(true);
  }, [visible, active]);

  useEffect(() => {
    const v = ref.current;
    if (!v || !armed) return;
    if (visible && active && !reduced) {
      v.play().catch(() => undefined);
    } else {
      v.pause();
    }
  }, [visible, active, armed, reduced]);

  return (
    <video
      ref={ref}
      className={className}
      src={armed && !reduced ? src : undefined}
      poster={poster}
      muted
      loop
      playsInline
      preload={eager ? 'auto' : 'none'}
      aria-hidden="true"
      tabIndex={-1}
    />
  );
};
