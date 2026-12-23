import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Game, Poster, Station } from '../../types/models';
import { StationIcon } from '../common/StationIcon';
import { PosterVisual } from '../common/PosterVisual';
import { formatCurrency, getGamePricePerHour } from '../../utils/priceCalculator';

interface StationCardProps {
  station: Station;
  games: Game[];
  posters: Poster[];
  currencySymbol: string;
  highlighted?: boolean;
  onSelectGame: (stationId: Station['id'], gameId: string) => void;
}

export const StationCard: React.FC<StationCardProps> = ({
  station,
  games,
  posters,
  currencySymbol,
  highlighted = false,
  onSelectGame,
}) => {
  const enabledGames = games.filter((g) => g.stationId === station.id && g.enabled);
  const stationPosters = posters
    .filter((p) => p.stationId === station.id && p.enabled)
    .sort((a, b) => a.order - b.order);

  const [slideIndex, setSlideIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  // Automatic carousel strictly for stations with carousel-3 rule (PS5 & JCB Sand)
  const isCarousel = station.posterRule === 'carousel-3';
  const carouselSlides = isCarousel
    ? stationPosters.filter((p) => enabledGames.some((g) => g.id === p.gameId))
    : [];

  useEffect(() => {
    if (!isCarousel || carouselSlides.length <= 1 || paused) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const timer = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % carouselSlides.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [isCarousel, carouselSlides.length, paused]);

  const safeSlideIndex =
    carouselSlides.length > 0 ? slideIndex % carouselSlides.length : 0;

  const borderClass = highlighted
    ? 'border-pink-400 ring-1 ring-pink-400/50'
    : 'border-pink-500/35 hover:border-pink-400/70';

  return (
    <section
      id={`station-${station.id}`}
      aria-label={station.name}
      className={`flex flex-col rounded-xl border bg-[#120922]/95 p-3.5 transition-colors ${borderClass}`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* Card Header matching Reference Image 1 */}
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <StationIcon stationId={station.id} className="h-5 w-5 text-white shrink-0" />
          <h2 className="font-display text-lg font-bold uppercase tracking-wider text-white truncate">
            {station.shortName}
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {station.badge && (
            <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-950 tracking-wider">
              {station.badge}
            </span>
          )}
          {enabledGames.length === 1 && (
            <span className="font-mono-tabular text-xs font-semibold text-pink-300">
              {formatCurrency(getGamePricePerHour(enabledGames[0]), currencySymbol)}/1h
            </span>
          )}
        </div>
      </div>

      {/* Poster Display Area following strict station poster rules */}
      {enabledGames.length === 0 ? (
        <div className="flex aspect-[16/10] items-center justify-center rounded-lg border border-white/10 bg-black/35 p-4 text-center text-xs text-[#cbbcd9]">
          No games are currently enabled on {station.shortName}.
        </div>
      ) : isCarousel ? (
        // Carousel stations: Screen 1 – PS5 (3 GTA 6 posters) & Screen 4 – JCB Sand (3 JCB Sand posters)
        <div className="flex flex-col flex-1">
          <div className="relative aspect-[16/10] w-full overflow-hidden rounded-lg border border-white/15 bg-[#0c0517]">
            {carouselSlides.length > 0 ? (
              <button
                type="button"
                onClick={() => onSelectGame(station.id, enabledGames[0].id)}
                className="block h-full w-full text-left"
                aria-label={`Book ${enabledGames[0].name} on ${station.shortName}`}
              >
                <PosterVisual
                  imagePath={carouselSlides[safeSlideIndex].imagePath}
                  title={carouselSlides[safeSlideIndex].title}
                  subtitle={carouselSlides[safeSlideIndex].subtitle || enabledGames[0].name}
                  alt={`${enabledGames[0].name} poster ${safeSlideIndex + 1}`}
                  showTitleOverlay
                />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onSelectGame(station.id, enabledGames[0].id)}
                className="block h-full w-full text-left"
                aria-label={`Book ${enabledGames[0].name} on ${station.shortName}`}
              >
                <PosterVisual
                  imagePath=""
                  title={enabledGames[0].name}
                  subtitle={station.name}
                  alt={enabledGames[0].name}
                />
              </button>
            )}

            {carouselSlides.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSlideIndex(
                      (prev) => (prev - 1 + carouselSlides.length) % carouselSlides.length
                    );
                  }}
                  aria-label={`Previous ${station.shortName} poster`}
                  className="absolute left-2 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-black/65 text-white hover:bg-pink-600/80"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSlideIndex((prev) => (prev + 1) % carouselSlides.length);
                  }}
                  aria-label={`Next ${station.shortName} poster`}
                  className="absolute right-2 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-black/65 text-white hover:bg-pink-600/80"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </>
            )}
          </div>

          {/* Carousel Dots + Caption */}
          <div className="mt-2.5 flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#d9cce8] truncate">
              {enabledGames[0].name}
            </span>
            {carouselSlides.length > 1 && (
              <div className="flex items-center gap-1.5" role="tablist" aria-label={`${station.shortName} poster slides`}>
                {carouselSlides.map((slide, idx) => (
                  <button
                    key={slide.id}
                    type="button"
                    role="tab"
                    aria-selected={idx === safeSlideIndex}
                    aria-label={`Show ${station.shortName} poster ${idx + 1}`}
                    onClick={() => setSlideIndex(idx)}
                    className={`h-2 rounded-full transition-all ${
                      idx === safeSlideIndex
                        ? 'w-5 bg-pink-500'
                        : 'w-2 bg-white/30 hover:bg-white/55'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        // Single-poster-per-game stations: Screen 2 – PS4 (4 games) & Screen 3 – System (3 games)
        <div className="flex flex-col flex-1">
          <div
            className={`grid gap-2 ${
              enabledGames.length >= 4
                ? 'grid-cols-2 sm:grid-cols-4 xl:grid-cols-2'
                : enabledGames.length === 3
                ? 'grid-cols-3'
                : 'grid-cols-2'
            }`}
          >
            {enabledGames.map((game) => {
              const singlePoster = posters
                .filter((p) => p.gameId === game.id && p.enabled)
                .sort((a, b) => a.order - b.order)[0];

              return (
                <button
                  key={game.id}
                  type="button"
                  onClick={() => onSelectGame(station.id, game.id)}
                  className="group relative flex flex-col overflow-hidden rounded-lg border border-white/15 bg-[#0c0517] text-left hover:border-pink-400 focus-visible:border-pink-400"
                  aria-label={`Book ${game.name} on ${station.shortName} at ${formatCurrency(
                    getGamePricePerHour(game),
                    currencySymbol
                  )} per hour`}
                >
                  <div
                    className={`w-full overflow-hidden ${
                      enabledGames.length >= 4 ? 'aspect-[4/3]' : 'aspect-[3/4]'
                    }`}
                  >
                    <PosterVisual
                      imagePath={singlePoster?.imagePath || ''}
                      title={game.name}
                      subtitle={`${formatCurrency(getGamePricePerHour(game), currencySymbol)}/1h`}
                      alt={`${game.name} poster`}
                      showTitleOverlay={Boolean(singlePoster?.imagePath && !singlePoster.imagePath.startsWith('svg:'))}
                      compact
                    />
                  </div>
                </button>
              );
            })}
          </div>
          <div className="mt-2.5 flex items-center justify-between text-xs text-[#cbbcd9]">
            <span>{enabledGames.length} games · Shared {station.shortName} screen</span>
            <span className="text-pink-300 font-medium">Select to book</span>
          </div>
        </div>
      )}
    </section>
  );
};
