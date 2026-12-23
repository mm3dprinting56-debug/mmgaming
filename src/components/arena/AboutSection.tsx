import React, { useMemo, useRef } from 'react';
import { motion, useScroll, useTransform } from 'motion/react';
import { useAppContext } from '../../context/StoreContext';
import { getPosterUrl, STATION_THEME } from '../../data/gameMedia';

export const AboutSection: React.FC = () => {
  const { store } = useAppContext();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const yA = useTransform(scrollYProgress, [0, 1], [60, -60]);
  const yB = useTransform(scrollYProgress, [0, 1], [-30, 50]);

  const images = useMemo(() => {
    const pick = (stationId: string) => {
      const g = store.games.find((x) => x.stationId === stationId && x.enabled);
      return g ? getPosterUrl(store, g.id) : '';
    };
    return { a: pick('ps5'), b: pick('system'), c: pick('jcb-sand') };
  }, [store]);

  const stations = store.stations.filter((s) => s.enabled);

  return (
    <section id="about" ref={ref} className="mm-section-about relative overflow-hidden px-4 py-24 sm:px-6 lg:px-8 lg:py-32">
      <div className="mx-auto grid max-w-[1360px] gap-14 lg:grid-cols-12 lg:items-center">
        <div className="lg:col-span-6">
          <h2 className="mm-display text-[clamp(2.75rem,7vw,6rem)]">
            More than a game.
            <br />
            It&apos;s an experience.
          </h2>
          <p className="mm-muted mt-6 max-w-lg text-base leading-relaxed">
            {store.settings.businessName} is built for people who want to actually play: a 4K PS5, a shared PS4, a PC racing
            rig with wheel and pedals, and a JCB sand simulator, each on its own screen. Choose a game, select an hourly
            slot, and get a Booking ID you can show at the counter.
          </p>
          <p className="mt-3 text-sm font-semibold">
            {store.settings.open24Hours
              ? 'Open 24 hours'
              : `Open ${store.settings.operatingOpenTime} – ${store.settings.operatingCloseTime}`}
          </p>
          <ul className="mt-8 divide-y divide-[var(--mm-line)] border-y border-[var(--mm-line)]">
            {stations.map((s) => (
              <li key={s.id} className="flex items-baseline justify-between gap-6 py-3">
                <span className="font-semibold" style={{ color: STATION_THEME[s.id].accent }}>
                  {STATION_THEME[s.id].title}
                </span>
                <span className="mm-subtle text-right text-base">{s.screenLabel}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative h-[420px] sm:h-[520px] lg:col-span-6 lg:h-[600px]">
          {images.a && (
            <motion.img
              src={images.a}
              alt=""
              loading="lazy"
              style={{ y: yA }}
              className="mm-about-art pointer-events-none absolute left-0 top-0 h-[62%] w-[68%] rounded-lg object-cover shadow-2xl"
            />
          )}
          {images.b && (
            <motion.img
              src={images.b}
              alt=""
              loading="lazy"
              style={{ y: yB }}
              className="mm-about-art pointer-events-none absolute bottom-0 right-0 h-[48%] w-[58%] rounded-lg object-cover shadow-2xl"
            />
          )}
          {images.c && (
            <img
              src={images.c}
              alt=""
              loading="lazy"
              className="mm-about-art pointer-events-none absolute bottom-[8%] left-[6%] h-[30%] w-[34%] rounded-lg object-cover opacity-90 shadow-2xl"
            />
          )}
        </div>
      </div>
    </section>
  );
};
