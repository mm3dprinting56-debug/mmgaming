import { MotionConfig } from 'motion/react';
import React from 'react';
import { AppProvider, useAppContext } from './context/StoreContext';
import { TransitionProvider } from './context/TransitionContext';
import { HomePage } from './pages/customer/HomePage';
import { BookingPage } from './pages/customer/BookingPage';
import { ConfirmationPage } from './pages/customer/ConfirmationPage';
import { AdminLoginPage } from './pages/admin/AdminLoginPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminGamesPage } from './pages/admin/AdminGamesPage';
import { AdminSlotsPage } from './pages/admin/AdminSlotsPage';
import { AdminBookingsPage } from './pages/admin/AdminBookingsPage';
import { AdminReportsPage } from './pages/admin/AdminReportsPage';
import { AdminSettingsPage } from './pages/admin/AdminSettingsPage';
import { AdminPrintingPage } from './pages/admin/AdminPrintingPage';
import { AdminCustomersPage } from './pages/admin/AdminCustomersPage';
import { LoadingScreen } from './components/common/LoadingScreen';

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
          <AppRouter />
        </TransitionProvider>
      </MotionConfig>
    </AppProvider>
  );
}
