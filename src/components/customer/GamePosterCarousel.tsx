import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Game, Poster, Station } from '../../types/models';
import { PosterVisual } from '../common/PosterVisual';
import { formatCurrency, getGamePricePerHour } from '../../utils/priceCalculator';

interface GamePosterCarouselProps {
  station: Station;
  game: Game;
  posters: Poster[];
  currencySymbol: string;
  aspectRatio: '16/9' | '3/4';
  autoIntervalMs?: number;
  variant?: 'featured' | 'card';
  onSelectGame: (stationId: Station['id'], gameId: string) => void;
}

export const GamePosterCarousel: React.FC<GamePosterCarouselProps> = ({
  station,
  game,
  posters,
  currencySymbol,
  aspectRatio,
  autoIntervalMs = 4600,
  variant = 'card',
  onSelectGame,
}) => {
  const slides = useMemo(() => {
    const active = posters
      .filter((p) => p.gameId === game.id && p.enabled)
      .sort((a, b) => a.order - b.order);

    if (active.length > 0) return active;

    // Safe fallback if admin removes every poster
    return [
      {
        id: `fallback-${game.id}`,
        gameId: game.id,
        stationId: station.id,
        title: game.name,
        subtitle: game.description,
        imagePath: '',
        focalStyle: 'full' as const,
        order: 1,
        enabled: true,
      },
    ];
  }, [posters, game.id, game.name, game.description, station.id]);

  const [slideIndex, setSlideIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  // Clamp index if admin removes slides live
  const safeIndex = slides.length > 0 ? slideIndex % slides.length : 0;
  const activeSlide = slides[safeIndex];

  // Independent automatic sliding per carousel (respects prefers-reduced-motion & pauses on hover/focus)
  useEffect(() => {
    if (slides.length <= 1 || paused) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const timer = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % slides.length);
    }, autoIntervalMs);

    return () => window.clearInterval(timer);
  }, [slides.length, paused, autoIntervalMs]);

  const goPrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    setSlideIndex((prev) => (prev - 1 + slides.length) % slides.length);
  };

  const goNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    setSlideIndex((prev) => (prev + 1) % slides.length);
  };

  const aspectClass = aspectRatio === '16/9' ? 'aspect-[16/9]' : 'aspect-[3/4]';
  const isFeatured = variant === 'featured';

  return (
    <article
      data-testid={`game-carousel-${game.id}`}
      data-slide-index={safeIndex}
      className={`group relative flex flex-col overflow-hidden rounded-xl border bg-[#120822] transition-colors duration-200 ${
        isFeatured
          ? 'border-pink-500/35 hover:border-pink-400/75'
          : 'border-white/14 hover:border-pink-400/65'
      }`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      {/* Full-size Poster Stage (zero unwanted cropping; aspect matches native artwork) */}
      <div className={`relative w-full overflow-hidden bg-[#0c0616] ${aspectClass}`}>
        <button
          type="button"
          onClick={() => onSelectGame(station.id, game.id)}
          aria-label={`Book ${game.name} on ${station.shortName} (${formatCurrency(
            getGamePricePerHour(game),
            currencySymbol
          )} per hour)`}
          className="block h-full w-full text-left focus-visible:outline-none"
        >
          <PosterVisual
            key={activeSlide.id}
            imagePath={activeSlide.imagePath}
            title={game.name}
            subtitle={activeSlide.subtitle}
            alt={`${game.name} — ${activeSlide.subtitle || station.shortName}`}
            focalStyle={activeSlide.focalStyle || 'full'}
            showTitleOverlay={false}
          />
        </button>

        {/* Subtle top edge scrim so controls & artwork framing feel cohesive */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-[#090412]/55 to-transparent"
          aria-hidden="true"
        />

        {/* Slide counter in top-right corner when multiple slides exist */}
        {slides.length > 1 && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-3 top-3 rounded bg-[#0c0518]/75 border border-white/15 px-2 py-0.5 font-mono-tabular text-[11px] font-medium text-[#e2d6f0]"
          >
            {safeIndex + 1} / {slides.length}
          </span>
        )}

        {/* Left / Right Navigation Arrows */}
        {slides.length > 1 && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label={`Previous ${game.name} poster`}
              className={`absolute left-2.5 top-1/2 -translate-y-1/2 z-10 flex items-center justify-center rounded-full border border-white/25 bg-[#0d0618]/80 text-white hover:border-pink-400 hover:bg-pink-600/85 focus-visible:border-pink-400 ${
                isFeatured ? 'h-9 w-9' : 'h-8 w-8'
              }`}
            >
              <ChevronLeft className={isFeatured ? 'h-5 w-5' : 'h-4 w-4'} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label={`Next ${game.name} poster`}
              className={`absolute right-2.5 top-1/2 -translate-y-1/2 z-10 flex items-center justify-center rounded-full border border-white/25 bg-[#0d0618]/80 text-white hover:border-pink-400 hover:bg-pink-600/85 focus-visible:border-pink-400 ${
                isFeatured ? 'h-9 w-9' : 'h-8 w-8'
              }`}
            >
              <ChevronRight className={isFeatured ? 'h-5 w-5' : 'h-4 w-4'} aria-hidden="true" />
            </button>
          </>
        )}

        {/* Premium Vice City Bottom Game Name Overlay */}
        <div
          onClick={() => onSelectGame(station.id, game.id)}
          className={`absolute inset-x-0 bottom-0 z-[5] cursor-pointer bg-gradient-to-t from-[#090412] via-[#0d051a]/88 to-transparent ${
            isFeatured ? 'px-5 pt-16 pb-4' : 'px-4 pt-14 pb-3.5'
          }`}
        >
          {/* Thin Vice Sunset Accent Rule */}
          <div
            className="mb-2 h-[2px] w-10 bg-gradient-to-r from-[#ff9966] via-[#ff5e62] to-[#ec248f]"
            aria-hidden="true"
          />

          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <h3
                className={`font-display font-bold uppercase tracking-wide text-white leading-tight drop-shadow-sm ${
                  isFeatured ? 'text-2xl sm:text-[26px]' : 'text-lg sm:text-xl'
                }`}
              >
                {game.name}
              </h3>
              {activeSlide.subtitle && (
                <p
                  className={`mt-0.5 text-[#d9cce8] truncate ${
                    isFeatured ? 'text-xs sm:text-sm' : 'text-xs'
                  }`}
                >
                  {activeSlide.subtitle}
                </p>
              )}
            </div>

            <div className="shrink-0 text-right">
              <span
                className={`block font-mono-tabular font-bold text-[#ff85b3] leading-none ${
                  isFeatured ? 'text-base sm:text-lg' : 'text-sm'
                }`}
              >
                {formatCurrency(getGamePricePerHour(game), currencySymbol)}
              </span>
              <span className="mt-0.5 block text-[10px] uppercase tracking-wider text-[#cbbcd9]">
                per 1 hr
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Indicator & Book Action Strip */}
      <div className="flex items-center justify-between gap-2 border-t border-white/10 bg-[#140a24] px-3.5 py-2.5">
        <div
          className="flex items-center gap-1.5"
          role="tablist"
          aria-label={`${game.name} poster slides`}
        >
          {slides.map((slide, idx) => {
            const active = idx === safeIndex;
            return (
              <button
                key={slide.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={`View ${game.name} poster ${idx + 1} of ${slides.length}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setSlideIndex(idx);
                }}
                className={`h-2 rounded-full transition-all ${
                  active
                    ? 'w-5 bg-gradient-to-r from-[#ff6b4a] to-[#ec248f]'
                    : 'w-2 bg-white/25 hover:bg-white/50'
                }`}
              />
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => onSelectGame(station.id, game.id)}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#e2d6f0] hover:text-pink-300 whitespace-nowrap"
        >
          <span>Book Slot</span>
          <ChevronRight className="h-3.5 w-3.5 text-pink-400" aria-hidden="true" />
        </button>
      </div>
    </article>
  );
};
