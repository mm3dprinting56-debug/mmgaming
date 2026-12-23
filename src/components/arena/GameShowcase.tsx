import React, { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { X } from 'lucide-react';
import { Game, Station } from '../../types/models';
import { getGameMedia, STATION_THEME } from '../../data/gameMedia';
import { formatCurrency, getGamePricePerHour } from '../../utils/priceCalculator';
import { LazyVideo } from './LazyVideo';
import { GameAtmosphere } from './GameAtmosphere';
import { useMediaQuery } from './hooks';
import { isGameComingSoon } from '../../utils/gameStatus';

interface GameShowcaseProps {
  game: Game;
  station: Station;
  posterUrl: string;
  currencySymbol: string;
  onClose: () => void;
  onBook: () => void;
}

export const GameShowcase: React.FC<GameShowcaseProps> = ({
  game, station, posterUrl, currencySymbol, onClose, onBook,
}) => {
  const media = getGameMedia(game.id);
  const closeRef = useRef<HTMLButtonElement>(null);
  const theme = STATION_THEME[station.id];
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const isMobile = useMediaQuery('(max-width: 767px)');

  useEffect(() => {
    const scrollY = window.scrollY;
    const prev = document.body.style.overflow;
    const prevPosition = document.body.style.position;
    const prevTop = document.body.style.top;
    const prevWidth = document.body.style.width;
    document.body.style.overflow = 'hidden';
    document.body.style.position = 'fixed';
    document.body.style.top = `-${scrollY}px`;
    document.body.style.width = '100%';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = prev;
      document.body.style.position = prevPosition;
      document.body.style.top = prevTop;
      document.body.style.width = prevWidth;
      window.scrollTo(0, scrollY);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={`${game.name} showcase`}
      className="mm-cinematic fixed inset-0 z-[90] h-dvh overflow-hidden bg-[var(--mm-cinema-bg)] text-white"
      initial={isMobile ? { opacity: 0, scale: 0.99 } : { clipPath: 'circle(0% at 50% 65%)' }}
      animate={isMobile ? { opacity: 1, scale: 1 } : { clipPath: 'circle(150% at 50% 65%)' }}
      exit={{ opacity: 0 }}
      transition={{ duration: isMobile ? 0.24 : 0.55, ease: [0.16, 1, 0.3, 1] }}
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className={`absolute inset-0 ${media ? `mm-drift-${media.drift}` : ''}`}>
          {media ? (
            <LazyVideo src={game.videoPath || media.video} poster={posterUrl || media.poster} className="pointer-events-none h-full w-full object-cover" />
          ) : (
            <img src={posterUrl} alt="" className="pointer-events-none h-full w-full object-cover" />
          )}
        </div>
        {media && <GameAtmosphere scene={media.scene} density={isMobile ? 0.3 : isDesktop ? 1 : 0.55} />}
        <div className="mm-cinema-shade-right absolute inset-0" />
        <div className="mm-cinema-shade-bottom absolute inset-0" />
      </div>

      <button
        ref={closeRef}
        type="button"
        onClick={onClose}
        aria-label="Close game showcase"
        className="sticky ml-auto mr-4 top-[calc(1rem+env(safe-area-inset-top))] z-10 inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/40 bg-black/55 backdrop-blur-sm hover:border-white sm:mr-8 sm:top-8"
      >
        <X className="h-5 w-5" />
      </button>

      <div className="relative h-[100dvh] touch-pan-y overflow-y-auto overscroll-contain px-5 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-[calc(1rem+env(safe-area-inset-top))] sm:px-10 lg:px-16 lg:pb-14">
        <div className="flex min-h-full flex-col justify-end">
        <motion.div
          className="max-w-xl"
          initial={{ opacity: 0, y: 28 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3, duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        >
          {isGameComingSoon(game) && (
            <span className="mb-3 inline-flex rounded-full bg-white px-3 py-1 text-xs font-bold text-black">COMING SOON</span>
          )}
          <p className="text-sm font-semibold text-white/95">
            {theme.title} · {station.screenLabel}
          </p>
          <h2 className="mm-display mt-2 text-[clamp(3rem,9vw,6.5rem)]">{game.name}</h2>
          <p className="mt-4 max-w-md text-base leading-relaxed text-white/85">{game.description}</p>
          {media && <p className="mt-2 max-w-md text-base text-white/80">{media.atmosphere}</p>}

          <dl className="mt-6 grid grid-cols-2 gap-x-8 gap-y-3 text-sm">
            <div>
              <dt className="text-white/80">Price</dt>
              <dd className="mm-display text-3xl">
                {isGameComingSoon(game)
                  ? 'Coming soon'
                  : <>{formatCurrency(getGamePricePerHour(game), currencySymbol)}<span className="ml-1 text-sm font-medium normal-case text-white/80" style={{ fontFamily: 'inherit' }}> / 1 hr</span></>}
              </dd>
            </div>
            <div>
              <dt className="text-white/80">Plays on</dt>
              <dd className="text-base font-semibold">{station.name}</dd>
            </div>
          </dl>

          {media && (
            <ul className="mt-5 flex flex-wrap gap-2">
              {media.highlights.map((h) => (
                <li key={h} className="rounded-full border border-white/20 bg-black/30 px-3 py-1 text-xs text-white/85">
                  {h}
                </li>
              ))}
            </ul>
          )}

          <div className="mt-8 flex flex-wrap gap-3">
            <button type="button" onClick={isGameComingSoon(game) ? undefined : onBook} disabled={isGameComingSoon(game)} className="mm-btn mm-btn-primary mm-sheen disabled:opacity-50">
              {isGameComingSoon(game) ? 'Coming soon' : 'Book this game'}
            </button>
            <button type="button" onClick={onClose} className="mm-btn mm-btn-ghost">
              Back to games
            </button>
          </div>
        </motion.div>
        </div>
      </div>
    </motion.div>
  );
};
