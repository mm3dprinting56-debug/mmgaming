import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { useAppContext } from '../../context/StoreContext';
import { Game, StationId } from '../../types/models';
import { getGameMedia, getPosterUrl } from '../../data/gameMedia';
import { formatCurrency, getGamePricePerHour } from '../../utils/priceCalculator';
import { LazyVideo } from './LazyVideo';
import { GameAtmosphere } from './GameAtmosphere';
import { GameShowcase } from './GameShowcase';
import { useMediaQuery } from './hooks';
import { isGameComingSoon } from '../../utils/gameStatus';

export type StationFilter = 'all' | StationId;

interface GameExplorerProps {
  filter: StationFilter;
  onFilterChange: (f: StationFilter) => void;
  onBookGame: (game: Game) => void;
}

export const GameExplorer: React.FC<GameExplorerProps> = ({ filter, onFilterChange, onBookGame }) => {
  const { store } = useAppContext();
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const isMobile = useMediaQuery('(max-width: 767px)');
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [mobileActiveId, setMobileActiveId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);

  const stations = useMemo(() => store.stations.filter((s) => s.enabled), [store.stations]);
  const games = useMemo(
    () => store.games
      .filter((g) => !g.archived && g.status !== 'Hidden' && (filter === 'all' || g.stationId === filter))
      .sort((a, b) => (a.displayOrder || 0) - (b.displayOrder || 0)),
    [store.games, filter]
  );

  useEffect(() => {
    if (isDesktop || !scrollerRef.current || games.length === 0) return;
    const root = scrollerRef.current;
    const ratios = new Map<string, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const id = (entry.target as HTMLElement).dataset.gameId;
          if (id) ratios.set(id, entry.intersectionRatio);
        });
        const centered = [...ratios.entries()].sort((a, b) => b[1] - a[1])[0];
        if (centered && centered[1] > 0) setMobileActiveId(centered[0]);
      },
      { root, threshold: [0.2, 0.4, 0.6, 0.8] }
    );
    root.querySelectorAll<HTMLElement>('[data-game-id]').forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [games, isDesktop]);

  const activeId = isDesktop
    ? hoverId && games.some((g) => g.id === hoverId) ? hoverId : games[0]?.id
    : mobileActiveId && games.some((g) => g.id === mobileActiveId) ? mobileActiveId : games[0]?.id;
  const openGame = games.find((g) => g.id === openId) || store.games.find((g) => g.id === openId) || null;
  const openStation = openGame ? store.stations.find((s) => s.id === openGame.stationId) : null;

  const filters: Array<{ id: StationFilter; label: string }> = [
    { id: 'all', label: 'All games' },
    ...stations.map((s) => ({ id: s.id as StationFilter, label: s.shortName })),
  ];

  return (
    <section id="games" className="mm-section-games relative overflow-x-clip px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
      <div className="mx-auto max-w-[1360px]">
        <div className="mb-8 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <h2 className="mm-display text-[clamp(2.5rem,6vw,4.75rem)]">Pick your world.</h2>
            <p className="mm-muted mt-4 text-base leading-relaxed">
              Nine games, each with its own atmosphere. Select one to see what you will play and book it.
            </p>
          </div>
          <div role="tablist" aria-label="Filter games by station" className="mm-game-filters">
            {filters.map((f) => (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={filter === f.id}
                onClick={() => onFilterChange(f.id)}
                className={`mm-game-filter ${filter === f.id ? 'is-selected' : ''}`}
              >
                <img
                  aria-hidden="true"
                  src={`/images/${f.id === 'all' ? 'all-games' : f.id === 'system' ? 'pc' : f.id === 'jcb-sand' ? 'jcb' : f.id}.png`}
                  alt=""
                  className="mm-game-filter__image"
                />
                <span className={`mm-game-filter__label mm-game-filter__label--${f.id}`}>
                  {f.label}
                </span>
              </button>
            ))}
          </div>
        </div>

        {games.length === 0 ? (
          <p className="mm-muted rounded-lg border border-[var(--mm-line)] p-8 text-center">
            No games are available on this station right now.
          </p>
        ) : (
          <div ref={scrollerRef} className="mm-game-scroller -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain px-4 pb-4 lg:mx-0 lg:h-[70svh] lg:min-h-[520px] lg:gap-2 lg:overflow-visible lg:px-0 lg:pb-0">
            {games.map((game) => {
              const media = getGameMedia(game.id);
              const poster = getPosterUrl(store, game.id);
              const active = game.id === activeId;
              const station = store.stations.find((s) => s.id === game.stationId);
              return (
                <button
                  key={game.id}
                  data-game-id={game.id}
                  type="button"
                  onClick={() => setOpenId(game.id)}
                  onMouseEnter={() => setHoverId(game.id)}
                  onFocus={() => setHoverId(game.id)}
                  aria-label={`Open ${game.name} showcase`}
                  className={`mm-panel group h-[min(68svh,620px)] min-h-[420px] w-[min(82vw,400px)] shrink-0 snap-center sm:w-[56vw] lg:h-auto lg:max-w-none lg:basis-0 ${
                    active ? 'lg:grow-[5]' : 'lg:grow-[1]'
                  }`}
                  style={{ '--glow': media?.glow } as React.CSSProperties}
                >
                  {poster && (
                    <img
                      src={poster}
                      alt=""
                      loading="lazy"
                      className="pointer-events-none absolute inset-0 z-0 h-full w-full object-cover"
                    />
                  )}
                  {media && (isDesktop || active) && (
                    <div className={`pointer-events-none absolute inset-0 z-0 transition-opacity duration-500 ${active ? 'opacity-100' : 'opacity-0'}`}>
                      <LazyVideo src={game.videoPath || media.video} poster={poster} active={active} className="pointer-events-none h-full w-full object-cover" />
                    </div>
                  )}
                  {media && active && <GameAtmosphere scene={media.scene} density={isMobile ? 0.3 : isDesktop ? 1 : 0.55} />}
                  <div aria-hidden="true" className="mm-image-card__scrim pointer-events-none absolute inset-0 z-[3]" />

                  {/* collapsed (desktop, inactive) label */}
                  <span
                    className={`mm-image-card__content pointer-events-none z-10 hidden p-6 transition-opacity duration-300 lg:flex lg:absolute lg:bottom-0 lg:left-0 lg:items-end ${
                      active ? 'opacity-0' : 'opacity-100'
                    }`}
                  >
                    <span
                      className="mm-display max-h-[calc(100%-48px)] text-xl"
                      style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
                      title={game.name}
                    >
                      {game.name.length > 24 ? `${game.name.slice(0, 21)}...` : game.name}
                    </span>
                  </span>

                  <div
                    className={`mm-image-card__content pointer-events-none absolute inset-x-0 bottom-0 z-10 p-5 transition-opacity duration-500 sm:p-7 ${
                      active ? 'opacity-100' : 'opacity-100 lg:opacity-0'
                    }`}
                  >
                    {isGameComingSoon(game) && (
                      <span className="mb-2 inline-flex rounded-full bg-white px-3 py-1 text-xs font-bold text-black">COMING SOON</span>
                    )}
                    <p className="text-xs font-semibold text-white/95">
                      {station?.shortName} · {station?.screenLabel}
                    </p>
                    <h3 className="mm-display mt-1 text-[clamp(2rem,3.6vw,3.5rem)]">{game.name}</h3>
                    <p className="mt-2 hidden max-w-md text-base leading-relaxed text-white/85 sm:block lg:line-clamp-2">
                      {game.description}
                    </p>
                    <div className="mt-4 flex items-center gap-4 text-sm">
                      <span className="font-semibold">
                        {isGameComingSoon(game)
                          ? 'Coming soon'
                          : <>{formatCurrency(getGamePricePerHour(game), store.settings.currencySymbol)}<span className="font-normal text-white/75"> / 1 hr</span></>}
                      </span>
                      <span className="text-white/80 underline-offset-4 group-hover:underline">View showcase</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <AnimatePresence>
        {openGame && openStation && (
          <GameShowcase
            key={openGame.id}
            game={openGame}
            station={openStation}
            posterUrl={getPosterUrl(store, openGame.id)}
            currencySymbol={store.settings.currencySymbol}
            onClose={() => setOpenId(null)}
            onBook={() => onBookGame(openGame)}
          />
        )}
      </AnimatePresence>
    </section>
  );
};
