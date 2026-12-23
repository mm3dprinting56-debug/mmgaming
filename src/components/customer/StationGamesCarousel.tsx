import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Gamepad2 } from 'lucide-react';
import { Game, Poster, PosterFocalStyle, Station } from '../../types/models';
import { formatCurrency, getGamePricePerHour } from '../../utils/priceCalculator';

interface StationGamesCarouselProps {
  station: Station;
  games: Game[];
  posters: Poster[];
  currencySymbol: string;
  autoIntervalMs?: number;
  onSelectGame: (stationId: Station['id'], gameId: string) => void;
}

type ImageLoadStatus = 'loaded' | 'error';

// Module-level preload cache so decoded poster readiness persists across re-renders
const imageStatusCache = new Map<string, ImageLoadStatus>();
const inFlightPreloads = new Map<string, Promise<ImageLoadStatus>>();

function preloadAndDecodeImage(src: string): Promise<ImageLoadStatus> {
  if (!src || src.startsWith('svg:')) {
    return Promise.resolve('error');
  }

  const cached = imageStatusCache.get(src);
  if (cached) {
    return Promise.resolve(cached);
  }

  const existing = inFlightPreloads.get(src);
  if (existing) {
    return existing;
  }

  const promise = new Promise<ImageLoadStatus>((resolve) => {
    if (typeof window === 'undefined' || typeof Image === 'undefined') {
      resolve('loaded');
      return;
    }

    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    let settled = false;

    const finish = (status: ImageLoadStatus) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      imageStatusCache.set(src, status);
      inFlightPreloads.delete(src);
      resolve(status);
    };

    // Safety fallback so a stalled remote image never freezes the carousel
    const timeoutId = window.setTimeout(() => finish('error'), 6000);

    img.onload = () => {
      if (typeof img.decode === 'function') {
        img
          .decode()
          .catch(() => undefined)
          .finally(() => finish('loaded'));
      } else {
        finish('loaded');
      }
    };

    img.onerror = () => finish('error');
    img.src = src;

    // Handle images already cached synchronously by the browser
    if (img.complete) {
      if (img.naturalWidth > 0) {
        if (typeof img.decode === 'function') {
          img
            .decode()
            .catch(() => undefined)
            .finally(() => finish('loaded'));
        } else {
          finish('loaded');
        }
      } else {
        finish('error');
      }
    }
  });

  inFlightPreloads.set(src, promise);
  return promise;
}

function getFocalClass(focalStyle: PosterFocalStyle): string {
  switch (focalStyle) {
    case 'zoom-upper':
      return 'object-cover object-top scale-[1.03]';
    case 'zoom-lower':
      return 'object-cover object-bottom scale-[1.03]';
    case 'warm-dusk':
      return 'object-cover object-center brightness-95 contrast-105 saturate-115';
    default:
      return 'object-cover object-center';
  }
}

const TRANSITION_DURATION_MS = 500;

export const StationGamesCarousel: React.FC<StationGamesCarouselProps> = ({
  station,
  games,
  posters,
  currencySymbol,
  autoIntervalMs = 4600,
  onSelectGame,
}) => {
  // Build one poster slide per enabled game on this station
  const gameSlides = useMemo(() => {
    return games.map((game) => {
      const gamePosters = posters
        .filter((p) => p.gameId === game.id && p.enabled)
        .sort((a, b) => a.order - b.order);

      const primary = gamePosters[0];
      return {
        game,
        posterId: primary?.id || `fallback-${game.id}`,
        imagePath: primary?.imagePath || '',
        subtitle: primary?.subtitle || game.description,
        focalStyle: (primary?.focalStyle || 'full') as PosterFocalStyle,
      };
    });
  }, [games, posters]);

  const [displayedIndex, setDisplayedIndex] = useState(0);
  const [previousIndex, setPreviousIndex] = useState<number | null>(null);
  const [isEntering, setIsEntering] = useState(false);
  const [paused, setPaused] = useState(false);
  const [interactionTick, setInteractionTick] = useState(0);
  const [failedSlides, setFailedSlides] = useState<Record<string, boolean>>({});

  const displayedIndexRef = useRef(0);
  const requestIdRef = useRef(0);
  const raf1Ref = useRef<number | null>(null);
  const raf2Ref = useRef<number | null>(null);
  const cleanupTimerRef = useRef<number | null>(null);

  const slideCount = gameSlides.length;
  const safeIndex = slideCount > 0 ? displayedIndex % slideCount : 0;
  displayedIndexRef.current = safeIndex;
  const active = gameSlides[safeIndex];

  const clearPendingFrames = useCallback(() => {
    if (raf1Ref.current !== null) {
      window.cancelAnimationFrame(raf1Ref.current);
      raf1Ref.current = null;
    }
    if (raf2Ref.current !== null) {
      window.cancelAnimationFrame(raf2Ref.current);
      raf2Ref.current = null;
    }
    if (cleanupTimerRef.current !== null) {
      window.clearTimeout(cleanupTimerRef.current);
      cleanupTimerRef.current = null;
    }
  }, []);

  // Clean up any scheduled rAF / timers on unmount
  useEffect(() => clearPendingFrames, [clearPendingFrames]);

  // Proactively preload & decode the active slide, next slide, previous slide, and remaining station slides
  useEffect(() => {
    if (slideCount === 0) return;

    const orderedIndices: number[] = [];
    const addIdx = (idx: number) => {
      const normalized = ((idx % slideCount) + slideCount) % slideCount;
      if (!orderedIndices.includes(normalized)) orderedIndices.push(normalized);
    };

    addIdx(safeIndex);
    addIdx(safeIndex + 1);
    addIdx(safeIndex - 1);
    for (let i = 0; i < slideCount; i++) {
      addIdx(i);
    }

    let cancelled = false;
    // Clear stale failure flags when Admin replaces or uploads a new poster image
    setFailedSlides((prev) => {
      let changed = false;
      const next: Record<string, boolean> = {};
      for (const slide of gameSlides) {
        const key = `${slide.posterId}:${slide.imagePath}`;
        if (prev[key]) next[key] = true;
      }
      if (Object.keys(next).length !== Object.keys(prev).length) changed = true;
      return changed ? next : prev;
    });

    if (previousIndex !== null && previousIndex >= slideCount) {
      setPreviousIndex(null);
      setIsEntering(false);
    }

    orderedIndices.forEach((idx) => {
      const slide = gameSlides[idx];
      if (!slide) return;
      const failKey = `${slide.posterId}:${slide.imagePath}`;
      void preloadAndDecodeImage(slide.imagePath).then((status) => {
        if (!cancelled && status === 'error') {
          setFailedSlides((prev) => (prev[failKey] ? prev : { ...prev, [failKey]: true }));
        }
      });
    });

    return () => {
      cancelled = true;
    };
  }, [gameSlides, previousIndex, safeIndex, slideCount]);

  // Perform a zero-dip crossfade only after the target image is fully loaded & decoded
  const requestSlideTransition = useCallback(
    (targetIdx: number) => {
      if (slideCount <= 1) return;
      const normalizedTarget = ((targetIdx % slideCount) + slideCount) % slideCount;
      const currentIdx = displayedIndexRef.current;
      if (normalizedTarget === currentIdx) return;

      const targetSlide = gameSlides[normalizedTarget];
      if (!targetSlide) return;

      const currentRequestId = ++requestIdRef.current;

      const commitTransition = (status: ImageLoadStatus) => {
        // Ignore stale transition requests if a newer one superseded it
        if (requestIdRef.current !== currentRequestId) return;

        if (status === 'error') {
          const failKey = `${targetSlide.posterId}:${targetSlide.imagePath}`;
          setFailedSlides((prev) => (prev[failKey] ? prev : { ...prev, [failKey]: true }));
        }

        const fromIdx = displayedIndexRef.current;
        if (fromIdx === normalizedTarget) return;

        clearPendingFrames();

        const prefersReduced =
          typeof window !== 'undefined' &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        if (prefersReduced) {
          setPreviousIndex(null);
          setIsEntering(false);
          setDisplayedIndex(normalizedTarget);
          displayedIndexRef.current = normalizedTarget;
          return;
        }

        // Keep outgoing poster 100% opaque underneath while incoming poster starts at opacity 0 on top
        setPreviousIndex(fromIdx);
        setDisplayedIndex(normalizedTarget);
        displayedIndexRef.current = normalizedTarget;
        setIsEntering(true);

        // Double-rAF guarantees the browser paints opacity: 0 on top of the opaque outgoing frame before fading to 1
        raf1Ref.current = window.requestAnimationFrame(() => {
          raf1Ref.current = null;
          raf2Ref.current = window.requestAnimationFrame(() => {
            raf2Ref.current = null;
            setIsEntering(false);

            cleanupTimerRef.current = window.setTimeout(() => {
              cleanupTimerRef.current = null;
              setPreviousIndex(null);
            }, TRANSITION_DURATION_MS + 40);
          });
        });
      };

      // Fast path: if already decoded in cache (or fallback slide), start transition synchronously
      if (!targetSlide.imagePath || targetSlide.imagePath.startsWith('svg:')) {
        commitTransition('error');
        return;
      }

      const cachedStatus = imageStatusCache.get(targetSlide.imagePath);
      if (cachedStatus) {
        commitTransition(cachedStatus);
        return;
      }

      // Otherwise keep the current poster fully visible until the next poster finishes loading & decoding
      void preloadAndDecodeImage(targetSlide.imagePath).then(commitTransition);
    },
    [clearPendingFrames, gameSlides, slideCount]
  );

  // Independent automatic sliding: waits until next image is ready, pauses on hover/focus, resets on manual nav
  useEffect(() => {
    if (slideCount <= 1 || paused) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const timer = window.setInterval(() => {
      const nextIdx = (displayedIndexRef.current + 1) % slideCount;
      requestSlideTransition(nextIdx);
    }, autoIntervalMs);

    return () => window.clearInterval(timer);
  }, [slideCount, paused, autoIntervalMs, interactionTick, requestSlideTransition]);

  if (!active) {
    return (
      <div className="flex aspect-[16/9] items-center justify-center rounded-xl border border-white/10 bg-[#140a24] p-6 text-center text-sm text-[#cbbcd9]">
        No {station.shortName} games are currently enabled.
      </div>
    );
  }

  const goPrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    requestSlideTransition(displayedIndexRef.current - 1);
    setInteractionTick((t) => t + 1);
  };

  const goNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    requestSlideTransition(displayedIndexRef.current + 1);
    setInteractionTick((t) => t + 1);
  };

  const goToIndex = (e: React.MouseEvent, idx: number) => {
    e.stopPropagation();
    requestSlideTransition(idx);
    setInteractionTick((t) => t + 1);
  };

  return (
    <article
      data-testid={`station-carousel-${station.id}`}
      data-slide-index={safeIndex}
      data-active-game={active.game.id}
      data-transitioning={previousIndex !== null ? 'true' : 'false'}
      className="group relative flex flex-col overflow-hidden rounded-xl border border-pink-500/35 bg-[#120822] transition-colors duration-200 hover:border-pink-400/75"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      {/* Fixed 16:9 Stacked Poster Stage: all slides stay mounted so zero blank frames or layout shifts occur */}
      <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#1a0b2e]">
        <button
          type="button"
          onClick={() => onSelectGame(station.id, active.game.id)}
          aria-label={`Book ${active.game.name} on ${station.shortName} (${formatCurrency(
            getGamePricePerHour(active.game),
            currencySymbol
          )} per hour)`}
          className="relative block h-full w-full text-left focus-visible:outline-none"
        >
          {gameSlides.map((slide, idx) => {
            const isActive = idx === safeIndex;
            const isOutgoing = previousIndex !== null && idx === previousIndex;
            const failKey = `${slide.posterId}:${slide.imagePath}`;
            const isFailed =
              !slide.imagePath ||
              slide.imagePath.startsWith('svg:') ||
              Boolean(failedSlides[failKey]);

            // Zero-dip crossfade layering:
            // - Outgoing slide stays 100% opaque underneath (z-[1]) for the full transition
            // - Incoming slide fades smoothly from opacity-0 -> opacity-100 on top (z-[2])
            // - Inactive slides remain mounted & decoded at z-0 opacity-0 (never unmounted)
            let layerClass = 'z-0 opacity-0 transition-none pointer-events-none';
            if (isActive) {
              if (previousIndex !== null && isEntering) {
                layerClass = 'z-[2] opacity-0 transition-none';
              } else if (previousIndex !== null) {
                layerClass = 'z-[2] opacity-100 transition-opacity duration-500 ease-out';
              } else {
                layerClass = 'z-[2] opacity-100 transition-none';
              }
            } else if (isOutgoing) {
              layerClass = 'z-[1] opacity-100 transition-none pointer-events-none';
            }

            return (
              <div
                key={slide.posterId}
                data-slide-layer={slide.game.id}
                data-slide-state={isActive ? 'active' : isOutgoing ? 'outgoing' : 'idle'}
                aria-hidden={!isActive}
                className={`absolute inset-0 h-full w-full overflow-hidden ${layerClass}`}
              >
                {isFailed ? (
                  <div className="relative flex h-full w-full flex-col justify-between bg-gradient-to-br from-[#2a1047] via-[#6b1a66] to-[#c43a6d] p-5 select-none">
                    <div className="flex items-center justify-between">
                      <span className="rounded bg-[#0d0618]/50 border border-white/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white/90">
                        {station.shortName}
                      </span>
                      <Gamepad2 className="h-5 w-5 text-white/75" aria-hidden="true" />
                    </div>
                    <div className="pb-14">
                      <p className="font-display text-2xl font-bold uppercase tracking-wide text-white/95">
                        {slide.game.name}
                      </p>
                    </div>
                  </div>
                ) : (
                  <>
                    <img
                      src={slide.imagePath}
                      alt={`${slide.game.name} — ${station.shortName} poster`}
                      loading="eager"
                      decoding="async"
                      draggable={false}
                      referrerPolicy="no-referrer"
                      onLoad={() => {
                        imageStatusCache.set(slide.imagePath, 'loaded');
                      }}
                      onError={() => {
                        imageStatusCache.set(slide.imagePath, 'error');
                        setFailedSlides((prev) =>
                          prev[failKey] ? prev : { ...prev, [failKey]: true }
                        );
                      }}
                      className={`block h-full w-full select-none ${getFocalClass(slide.focalStyle)}`}
                    />
                    {slide.focalStyle === 'warm-dusk' && (
                      <div
                        className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-[#3b0a45]/35 via-transparent to-[#ff6b4a]/20"
                        aria-hidden="true"
                      />
                    )}
                  </>
                )}
              </div>
            );
          })}
        </button>

        {/* Subtle top gradient scrim */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 z-[4] h-14 bg-gradient-to-b from-[#090412]/55 to-transparent"
          aria-hidden="true"
        />

        {/* Slide counter top-right */}
        {slideCount > 1 && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-3 top-3 z-[6] rounded bg-[#0c0518]/75 border border-white/15 px-2 py-0.5 font-mono-tabular text-[11px] font-medium text-[#e2d6f0]"
          >
            {safeIndex + 1} / {slideCount}
          </span>
        )}

        {/* Left & Right Navigation Arrows */}
        {slideCount > 1 && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label={`Previous ${station.shortName} game`}
              className="carousel-vice-arrow absolute left-2.5 top-1/2 -translate-y-1/2 z-10 flex h-9 w-9 items-center justify-center rounded-md"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label={`Next ${station.shortName} game`}
              className="carousel-vice-arrow absolute right-2.5 top-1/2 -translate-y-1/2 z-10 flex h-9 w-9 items-center justify-center rounded-md"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          </>
        )}

        {/* Stylish Vice City Bottom Game Name Overlay (matches PS5 & JCB Sand) */}
        <div
          onClick={() => onSelectGame(station.id, active.game.id)}
          className="absolute inset-x-0 bottom-0 z-[5] cursor-pointer bg-gradient-to-t from-[#090412] via-[#0d051a]/88 to-transparent px-5 pt-16 pb-4"
        >
          <div
            className="mb-2 h-[2px] w-10 bg-gradient-to-r from-[#ff9966] via-[#ff5e62] to-[#ec248f]"
            aria-hidden="true"
          />

          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-display text-2xl sm:text-[26px] font-bold uppercase tracking-wide text-white leading-tight drop-shadow-sm truncate">
                {active.game.name}
              </h3>
              {active.subtitle && (
                <p className="mt-0.5 text-xs sm:text-sm text-[#d9cce8] truncate">
                  {active.subtitle}
                </p>
              )}
            </div>

            <div className="shrink-0 text-right">
              <span className="block font-mono-tabular text-base sm:text-lg font-bold text-[#ff85b3] leading-none">
                {formatCurrency(getGamePricePerHour(active.game), currencySymbol)}
              </span>
              <span className="mt-0.5 block text-[10px] uppercase tracking-wider text-[#cbbcd9]">
                per 1 hr
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Indicator Dots & Book Action Strip */}
      <div className="flex items-center justify-between gap-2 border-t border-white/10 bg-[#140a24] px-3.5 py-2.5">
        <div
          className="flex items-center gap-1.5"
          role="tablist"
          aria-label={`${station.shortName} games carousel`}
        >
          {gameSlides.map((item, idx) => {
            const isCurrent = idx === safeIndex;
            return (
              <button
                key={item.game.id}
                type="button"
                role="tab"
                aria-selected={isCurrent}
                aria-label={`View ${item.game.name} on ${station.shortName} (${idx + 1} of ${slideCount})`}
                onClick={(e) => goToIndex(e, idx)}
                className={`h-1.5 rounded-sm transition-all ${
                  isCurrent
                    ? 'w-6 bg-[#f0388f]'
                    : 'w-2 bg-white/25 hover:bg-white/55'
                }`}
              />
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => onSelectGame(station.id, active.game.id)}
          className="btn-vice-ghost inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold text-[#f0e5fb] whitespace-nowrap"
        >
          <span>Book Slot</span>
          <ChevronRight className="h-3.5 w-3.5 text-pink-400" aria-hidden="true" />
        </button>
      </div>
    </article>
  );
};
