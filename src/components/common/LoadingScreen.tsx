import React from 'react';
import { HorseLoadingIndicator } from './HorseLoadingIndicator';

interface LoadingScreenProps {
  label: string;
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({ label }) => (
  <main className="mm-loading-screen" role="status" aria-live="polite">
    <HorseLoadingIndicator className="mm-loading-horse" />
    <p className="mm-loading-label">{label}</p>
    <span className="mm-loading-detail">SYNCING GAME DATA</span>
    <span className="mm-loading-track">
      <span />
    </span>
  </main>
);
