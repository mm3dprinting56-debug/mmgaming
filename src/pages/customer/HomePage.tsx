import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { LazyVideo } from '../../components/arena/LazyVideo';
import { StationsSection } from '../../components/arena/StationsSection';
import { GameExplorer, StationFilter } from '../../components/arena/GameExplorer';
import { AboutSection } from '../../components/arena/AboutSection';
import { CustomerLayout } from '../../layouts/CustomerLayout';
import { useAppContext } from '../../context/StoreContext';
import { useBookTransition } from '../../context/TransitionContext';
import { Game, StationId } from '../../types/models';
import { getCafeDateString } from '../../utils/dateTime';

const LINE_EASE = [0.16, 1, 0.3, 1] as const;

export const HomePage: React.FC = () => {
  const { store } = useAppContext();
  const { goBook } = useBookTransition();
  const today = useMemo(() => getCafeDateString(), []);
  const [filter, setFilter] = useState<StationFilter>('all');

  // Landing on /#games etc. from another page.
  useEffect(() => {
    const id = window.location.hash.replace('#', '');
    if (!id) return;
    const t = window.setTimeout(() => document.getElementById(id)?.scrollIntoView(), 60);
    return () => window.clearTimeout(t);
  }, []);

  const scrollTo = (id: string) => {
    const behavior = window.matchMedia('(max-width: 767px)').matches ? 'auto' : 'smooth';
    document.getElementById(id)?.scrollIntoView({ behavior, block: 'start' });
  };

  const exploreStation = (id: StationId) => {
    setFilter(id);
    scrollTo('games');
  };
  const bookStation = (id: StationId) => goBook(`/book?station=${id}&date=${today}`);
  const bookGame = (game: Game) => goBook(`/book?station=${game.stationId}&game=${game.id}&date=${today}`);

  const heroHasVideo = store.games.some((g) => g.id === 'gta-6');

  return (
    <CustomerLayout>
      <section id="home" className="mm-cinematic relative flex min-h-svh items-end overflow-hidden bg-[var(--mm-cinema-bg)]">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          {heroHasVideo ? (
            <LazyVideo eager src="/media/games/gta-6.mp4" poster="/media/games/gta-6.jpg" className="pointer-events-none h-full w-full object-cover" />
          ) : (
            <img src="/media/games/gta-6.jpg" alt="" className="pointer-events-none h-full w-full object-cover" />
          )}
        </div>
        <div aria-hidden="true" className="mm-hero-shade-left pointer-events-none absolute inset-0" />
        <div aria-hidden="true" className="mm-hero-shade-bottom pointer-events-none absolute inset-0" />

        <div className="relative mx-auto w-full max-w-none px-4 pb-[calc(4rem+env(safe-area-inset-bottom))] pt-40 sm:px-6 lg:px-[7.5vw] lg:pb-24">
          <h1 className="mm-display text-[clamp(3rem,11vw,11rem)]">
            {["Kovilpatti's gaming", 'arena starts here.'].map((line, i) => (
              <span key={line} className="block overflow-hidden pb-[0.04em]">
                <motion.span
                  className="block"
                  initial={{ y: '105%' }}
                  animate={{ y: 0 }}
                  transition={{ duration: 0.9, delay: 0.15 + i * 0.14, ease: LINE_EASE }}
                >
                  {line}
                </motion.span>
              </span>
            ))}
          </h1>

          <p className="mt-6 max-w-xl text-base leading-relaxed text-white/85 sm:text-lg">
            Visit MM Gaming Cafe in Kovilpatti, Tamil Nadu for PS5 and PS4 gaming, PC racing simulators, and JCB Sand.
            Check live availability and book your gaming session online.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <button type="button" onClick={() => scrollTo('games')} className="mm-btn mm-btn-ghost">
              Explore games
            </button>
            <button type="button" onClick={() => goBook(`/book?date=${today}`)} className="mm-btn mm-btn-primary mm-sheen">
              Book your slot
            </button>
          </div>
        </div>
      </section>

      <GameExplorer filter={filter} onFilterChange={setFilter} onBookGame={bookGame} />
      <StationsSection onExplore={exploreStation} onBook={bookStation} />
      <AboutSection />
      <section id="faq" aria-labelledby="faq-title" className="px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
        <div className="mx-auto max-w-4xl">
          <h2 id="faq-title" className="mm-display text-4xl sm:text-5xl">
            MM Gaming Cafe FAQs
          </h2>
          <div className="mt-8 divide-y divide-[var(--mm-line)] border-y border-[var(--mm-line)]">
            <details className="py-5">
              <summary className="cursor-pointer text-lg font-semibold">Where is MM Gaming Cafe?</summary>
              <p className="mm-muted mt-3">
                MM Gaming Cafe is in Kovilpatti, Tamil Nadu, India. Call +91 78128 88694 for public enquiries.
              </p>
            </details>
            <details className="py-5">
              <summary className="cursor-pointer text-lg font-semibold">
                What gaming experiences can I find at MM Gaming Cafe?
              </summary>
              <p className="mm-muted mt-3">
                Explore PS5 and PS4 gaming, PC racing simulations with a wheel and pedals, and a JCB Sand simulator.
                Check the current game listing for live status before booking.
              </p>
            </details>
            <details className="py-5">
              <summary className="cursor-pointer text-lg font-semibold">How do I book a gaming session?</summary>
              <p className="mm-muted mt-3">
                Choose a station, game, date, and available time on the booking page. Verify your email with the code
                sent to you to complete the reservation. Availability is shown live.
              </p>
            </details>
            <details className="py-5">
              <summary className="cursor-pointer text-lg font-semibold">
                How can I check opening hours and availability?
              </summary>
              <p className="mm-muted mt-3">
                See the current status strip and select a date and time on the booking page to view the schedule and
                available slots.
              </p>
            </details>
          </div>
        </div>
      </section>
    </CustomerLayout>
  );
};
