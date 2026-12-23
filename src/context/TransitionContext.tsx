import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { useAppContext } from './StoreContext';
import { RaceTransition } from '../components/arena/RaceTransition';

interface TransitionContextValue {
  /** Navigates to a booking URL behind a short racing-car transition. */
  goBook: (to: string) => void;
}

const TransitionContext = createContext<TransitionContextValue | null>(null);

const NAVIGATE_AT_MS = 620;
const END_AT_MS = 1350;

export const TransitionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { navigate } = useAppContext();
  const reduced = useReducedMotion();
  const [playing, setPlaying] = useState(false);
  const busy = useRef(false);

  const goBook = useCallback(
    (to: string) => {
      if (reduced || busy.current) {
        navigate(to);
        return;
      }
      busy.current = true;
      setPlaying(true);
      window.setTimeout(() => navigate(to), NAVIGATE_AT_MS);
      window.setTimeout(() => {
        setPlaying(false);
        busy.current = false;
      }, END_AT_MS);
    },
    [navigate, reduced]
  );

  return (
    <TransitionContext.Provider value={{ goBook }}>
      {children}
      <RaceTransition playing={playing} />
    </TransitionContext.Provider>
  );
};

export function useBookTransition(): TransitionContextValue {
  const ctx = useContext(TransitionContext);
  if (!ctx) throw new Error('useBookTransition must be used inside TransitionProvider');
  return ctx;
}
