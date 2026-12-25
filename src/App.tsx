import { MotionConfig } from 'motion/react';
import React, { lazy, Suspense, useEffect } from 'react';
import { AppProvider, useAppContext } from './context/StoreContext';
import { TransitionProvider } from './context/TransitionContext';
import { LoadingScreen } from './components/common/LoadingScreen';

const HomePage = lazy(() => import('./pages/customer/HomePage').then(({ HomePage }) => ({ default: HomePage })));
const BookingPage = lazy(() => import('./pages/customer/BookingPage').then(({ BookingPage }) => ({ default: BookingPage })));
const ConfirmationPage = lazy(() => import('./pages/customer/ConfirmationPage').then(({ ConfirmationPage }) => ({ default: ConfirmationPage })));
const AdminLoginPage = lazy(() => import('./pages/admin/AdminLoginPage').then(({ AdminLoginPage }) => ({ default: AdminLoginPage })));
const AdminDashboardPage = lazy(() => import('./pages/admin/AdminDashboardPage').then(({ AdminDashboardPage }) => ({ default: AdminDashboardPage })));
const AdminGamesPage = lazy(() => import('./pages/admin/AdminGamesPage').then(({ AdminGamesPage }) => ({ default: AdminGamesPage })));
const AdminSlotsPage = lazy(() => import('./pages/admin/AdminSlotsPage').then(({ AdminSlotsPage }) => ({ default: AdminSlotsPage })));
const AdminBookingsPage = lazy(() => import('./pages/admin/AdminBookingsPage').then(({ AdminBookingsPage }) => ({ default: AdminBookingsPage })));
const AdminReportsPage = lazy(() => import('./pages/admin/AdminReportsPage').then(({ AdminReportsPage }) => ({ default: AdminReportsPage })));
const AdminSettingsPage = lazy(() => import('./pages/admin/AdminSettingsPage').then(({ AdminSettingsPage }) => ({ default: AdminSettingsPage })));
const AdminPrintingPage = lazy(() => import('./pages/admin/AdminPrintingPage').then(({ AdminPrintingPage }) => ({ default: AdminPrintingPage })));
const AdminCustomersPage = lazy(() => import('./pages/admin/AdminCustomersPage').then(({ AdminCustomersPage }) => ({ default: AdminCustomersPage })));

const AppRouter: React.FC = () => {
  const {
    pathname,
    adminLoggedIn,
    adminDataStatus,
    adminDataError,
    refreshAdminData,
    publicDataStatus,
    publicDataError,
    publicData,
    refreshPublicData,
  } = useAppContext();

  // Normalize trailing slash (except root "/")
  const normalizedPath =
    pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;

  useEffect(() => {
    const isHome = normalizedPath === '/' || normalizedPath === '';
    document.title = isHome
      ? 'MM Gaming Cafe | PS5, PS4 & Racing in Kovilpatti'
      : normalizedPath === '/book'
        ? 'Book a Gaming Session | MM Gaming Cafe'
        : normalizedPath.startsWith('/booking/')
          ? 'Booking Confirmation | MM Gaming Cafe'
          : normalizedPath.startsWith('/admin')
            ? 'Admin | MM Gaming Cafe'
            : 'MM Gaming Cafe';

    let robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (!robots) {
      robots = document.createElement('meta');
      robots.name = 'robots';
      document.head.appendChild(robots);
    }
    robots.content = isHome ? 'index,follow' : 'noindex,nofollow';

    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (isHome) {
      const homeCanonical = canonical || document.createElement('link');
      homeCanonical.rel = 'canonical';
      homeCanonical.href = 'https://www.mmgamingcafe.online/';
      if (!canonical) document.head.appendChild(homeCanonical);
    } else {
      canonical?.remove();
    }
  }, [normalizedPath]);

  if (!normalizedPath.startsWith('/admin') && !publicData && publicDataStatus === 'loading') {
    return <LoadingScreen label="Loading MM Gaming Cafe availability…" />;
  }

  if (!normalizedPath.startsWith('/admin') && !publicData && publicDataStatus === 'error') {
    return (
      <main className="flex min-h-svh flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="max-w-lg text-base text-[var(--mm-text)]" role="alert">
          {publicDataError || 'Could not load cafe data. Please try again.'}
        </p>
        <button
          type="button"
          className="mm-btn mm-btn-primary"
          onClick={() => void refreshPublicData().catch(() => {})}
        >
          Retry
        </button>
      </main>
    );
  }

  // Customer routes
  if (normalizedPath === '/' || normalizedPath === '') {
    return <HomePage />;
  }

  if (normalizedPath === '/book') {
    return <BookingPage />;
  }

  if (normalizedPath.startsWith('/booking/')) {
    const bookingId = decodeURIComponent(normalizedPath.slice('/booking/'.length));
    return <ConfirmationPage bookingId={bookingId} />;
  }

  // Admin Login route (separate from Customer navigation)
  if (normalizedPath === '/admin/login') {
    return <AdminLoginPage />;
  }

  // Protected Admin routes (demo auth guard)
  if (normalizedPath === '/admin' || normalizedPath.startsWith('/admin/')) {
    if (!adminLoggedIn) {
      return <AdminLoginPage />;
    }
    if (adminDataStatus === 'loading' || adminDataStatus === 'idle') {
      return <LoadingScreen label="Loading secure admin data…" />;
    }
    if (adminDataStatus === 'error') {
      return (
        <main className="flex min-h-svh flex-col items-center justify-center gap-4 px-6 text-center">
          <p className="max-w-lg text-base text-[var(--mm-text)]" role="alert">
            {adminDataError || 'Could not load secure admin data. Please try again.'}
          </p>
          <button
            type="button"
            className="mm-btn mm-btn-primary"
            onClick={() => void refreshAdminData().catch(() => {})}
          >
            Retry
          </button>
        </main>
      );
    }

    switch (normalizedPath) {
      case '/admin':
        return <AdminDashboardPage />;
      case '/admin/games':
        return <AdminGamesPage />;
      case '/admin/slots':
        return <AdminSlotsPage />;
      case '/admin/bookings':
        return <AdminBookingsPage />;
      case '/admin/customers':
        return <AdminCustomersPage />;
      case '/admin/reports':
        return <AdminReportsPage />;
      case '/admin/settings':
        return <AdminSettingsPage />;
      case '/admin/printing':
        return <AdminPrintingPage />;
      default:
        return <AdminDashboardPage />;
    }
  }

  // Fallback to Home
  return <HomePage />;
};

export default function App() {
  return (
    <AppProvider>
      <MotionConfig reducedMotion="user">
        <TransitionProvider>
          <Suspense fallback={<LoadingScreen label="Preparing MM Gaming Cafe…" />}>
            <AppRouter />
          </Suspense>
        </TransitionProvider>
      </MotionConfig>
    </AppProvider>
  );
}
