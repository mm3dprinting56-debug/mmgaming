import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Menu, X } from 'lucide-react';
import { useAppContext } from '../context/StoreContext';
import { useBookTransition } from '../context/TransitionContext';
import { BrandLogo } from '../components/common/BrandLogo';
import { LiveStrip } from '../components/arena/LiveStatus';
import { isConfigured } from '../components/arena/hooks';
import { StationId } from '../types/models';

interface CustomerLayoutProps {
  children: React.ReactNode;
  /** Kept for compatibility with existing pages; not used by the new navigation. */
  activeStation?: StationId | null;
  onSelectStationNav?: (stationId: StationId) => void;
}

const NAV_ITEMS: Array<{ id: string; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'games', label: 'Explore Games' },
  { id: 'stations', label: 'Gaming Stations' },
  { id: 'about', label: 'About Us' },
  { id: 'contact', label: 'Contact' },
];

export const CustomerLayout: React.FC<CustomerLayoutProps> = ({ children }) => {
  const {
    pathname,
    navigate,
    store,
    publicData,
    publicDataStatus,
    publicDataError,
    refreshPublicData,
  } = useAppContext();
  const { goBook } = useBookTransition();
  const isHome = pathname === '/';
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState('home');

  useEffect(() => {
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const nextScrolled = window.scrollY > 40;
        setScrolled((current) => (current === nextScrolled ? current : nextScrolled));
      });
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.cancelAnimationFrame(frame);
    };
  }, []);

  // Active nav indicator follows the section in the middle of the viewport.
  useEffect(() => {
    if (!isHome) return;
    const els = NAV_ITEMS.map((n) => document.getElementById(n.id)).filter((el): el is HTMLElement => !!el);
    if (!els.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) setActiveSection(e.target.id);
        });
      },
      { rootMargin: '-40% 0px -40% 0px' }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [isHome]);

  const goSection = useCallback(
    (id: string) => {
      setMenuOpen(false);
      if (isHome) {
        const behavior = window.matchMedia('(max-width: 767px)').matches ? 'auto' : 'smooth';
        document.getElementById(id)?.scrollIntoView({ behavior, block: 'start' });
        window.history.replaceState({}, '', `/#${id}`);
      } else {
        navigate(`/#${id}`);
      }
    },
    [isHome, navigate]
  );

  const solid = scrolled || !isHome || menuOpen;
  const { settings } = store;
  const hasPhone = isConfigured(settings.supportContact);
  const hasAddress = isConfigured(settings.shopAddress);

  return (
    <div className="mm-shell flex min-h-svh flex-col">
      <header
        data-solid={solid}
        className="mm-header no-print fixed inset-x-0 top-0 z-40 transition-colors duration-300"
      >
        <div
          className={`overflow-hidden transition-[max-height,opacity] duration-300 ${
            scrolled ? 'max-h-0 opacity-0' : 'max-h-8 py-1.5 opacity-100'
          }`}
        >
          <LiveStrip />
        </div>

        <div className="relative mx-auto flex h-16 w-full items-center justify-between gap-4 px-4 sm:px-6 lg:h-20 lg:px-[4.75vw]">
          <button
            type="button"
            onClick={() => (isHome ? goSection('home') : navigate('/'))}
            className="mm-header-brand shrink-0 text-left"
            aria-label={`${settings.businessName} home`}
          >
            <BrandLogo businessName={settings.businessName} showName className="mm-header-brand__logo" />
          </button>

          <nav aria-label="Primary" className="hidden items-center gap-7 lg:flex">
            {NAV_ITEMS.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => goSection(n.id)}
                className="mm-nav-link"
                data-active={isHome && activeSection === n.id}
              >
                {n.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                goBook('/book');
              }}
              className="mm-btn mm-btn-primary mm-btn-sm mm-header__book-button"
            >
              Book a slot
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
              className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-[var(--mm-line)] lg:hidden"
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        <AnimatePresence>
          {menuOpen && (
            <motion.nav
              aria-label="Mobile"
              className="mm-mobile-nav overflow-hidden border-t lg:hidden"
              initial={{ height: 0 }}
              animate={{ height: 'auto' }}
              exit={{ height: 0 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            >
              <ul className="px-4 py-3">
                <li className="pb-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      goBook('/book');
                    }}
                    className="mm-btn mm-btn-primary w-full"
                  >
                    Book a slot
                  </button>
                </li>
                {NAV_ITEMS.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => goSection(n.id)}
                      className="mm-display flex min-h-[56px] w-full items-center justify-between border-b border-[var(--mm-line)] py-4 text-left text-3xl"
                    >
                      {n.label}
                    </button>
                  </li>
                ))}
              </ul>
            </motion.nav>
          )}
        </AnimatePresence>
      </header>

      {publicData && publicDataStatus === 'loading' && (
        <div className="mt-16 border-b border-[var(--mm-line)] px-4 py-2 text-center text-sm text-[var(--mm-text-dim)] lg:mt-20" role="status">
          Refreshing live cafe data…
        </div>
      )}
      {publicData && publicDataStatus === 'error' && (
        <div className="mt-16 flex flex-wrap items-center justify-center gap-2 border-b border-red-700/30 bg-red-50 px-4 py-2 text-center text-sm text-red-900 lg:mt-20" role="alert">
          <span>
            {publicDataError || 'Could not refresh cafe data.'} Showing the last successfully loaded information.
          </span>
          <button
            type="button"
            className="font-semibold underline"
            onClick={() => void refreshPublicData().catch(() => {})}
          >
            Retry
          </button>
        </div>
      )}

      <main className={`flex-1 ${isHome || (publicData && publicDataStatus !== 'ready') ? '' : 'pt-16 lg:pt-20'}`}>
        {children}
      </main>

      <footer id="contact" className="mm-footer no-print border-t px-4 pb-8 pt-16 sm:px-6 lg:px-8">
        <div className="mx-auto grid max-w-[1360px] gap-12 md:grid-cols-12">
          <div className="md:col-span-5">
            <BrandLogo businessName={settings.businessName} />
            <p className="mm-muted mt-5 max-w-sm text-base leading-relaxed">
              Explore four dedicated gaming stations and check live session availability.
            </p>
          </div>

          <div className="md:col-span-3">
            <h3 className="mm-display text-xl">Explore</h3>
            <ul className="mm-muted mt-4 space-y-2.5 text-base">
              {[
                { id: 'about', label: 'About' },
                { id: 'games', label: 'Explore Games' },
                { id: 'stations', label: 'Gaming Stations' },
              ].map((l) => (
                <li key={l.id}>
                  <button type="button" onClick={() => goSection(l.id)} className="mm-link min-h-11">
                    {l.label}
                  </button>
                </li>
              ))}
              <li>
                <button type="button" onClick={() => goBook('/book')} className="mm-link min-h-11">
                  Book a Slot
                </button>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4">
            <h3 className="mm-display text-xl">Contact</h3>
            <ul className="mm-muted mt-4 space-y-2.5 text-base">
              {hasPhone && <li>{settings.supportContact}</li>}
              {hasAddress && <li>{settings.shopAddress}</li>}
              {!hasPhone && !hasAddress && <li className="mm-subtle">Contact details will appear here once added in Settings.</li>}
              <li className="mm-subtle">
                {settings.open24Hours
                  ? 'Open 24 hours'
                  : `Open ${settings.operatingOpenTime} – ${settings.operatingCloseTime}`}
              </li>
            </ul>
          </div>
        </div>

        <div className="mm-subtle mx-auto mt-12 max-w-[1360px] border-t border-[var(--mm-line)] pt-6 text-sm">
          © {new Date().getFullYear()} {settings.businessName}. All rights reserved.
        </div>
      </footer>
    </div>
  );
};
