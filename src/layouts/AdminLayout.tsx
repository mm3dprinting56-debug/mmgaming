import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  CalendarClock,
  ClipboardList,
  ExternalLink,
  Gamepad2,
  LayoutDashboard,
  LogOut,
  Menu,
  Printer,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { useAppContext } from '../context/StoreContext';
import { BrandLogo } from '../components/common/BrandLogo';
import { HorseLoadingIndicator } from '../components/common/HorseLoadingIndicator';
import { Button, IconButton, PageHeader } from '../components/admin/ui';

const ADMIN_NAV = [
  { path: '/admin', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/admin/bookings', label: 'Bookings', icon: ClipboardList },
  { path: '/admin/games', label: 'Games', icon: Gamepad2 },
  { path: '/admin/slots', label: 'Slots', icon: CalendarClock },
  { path: '/admin/customers', label: 'Customers', icon: Users },
  { path: '/admin/reports', label: 'Reports', icon: BarChart3 },
  { path: '/admin/printing', label: 'Printing', icon: Printer },
  { path: '/admin/settings', label: 'Settings', icon: Settings },
];

interface AdminLayoutProps {
  title: string;
  subtitle?: string;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  title,
  subtitle,
  headerAction,
  children,
}) => {
  const { store, pathname, navigate, logoutAdmin, pendingAdminRequests } = useAppContext();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);

  const confirmedBookingsCount = useMemo(
    () => store.bookings.filter((booking) => booking.status === 'Confirmed').length,
    [store.bookings]
  );
  const currentDate = useMemo(
    () => new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' }).format(new Date()),
    []
  );

  useEffect(() => {
    if (!sidebarOpen) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const firstLink = sidebarRef.current?.querySelector<HTMLElement>('.admin-nav-link');
    firstLink?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSidebarOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      previousFocus?.focus();
    };
  }, [sidebarOpen]);

  const handleNav = (path: string) => {
    setSidebarOpen(false);
    navigate(path);
  };

  const handleLogout = async () => {
    try {
      await logoutAdmin();
      navigate('/admin/login');
    } catch {
      navigate('/admin/login?logoutWarning=1');
    }
  };

  return (
    <div className="admin-shell admin-layout" aria-busy={pendingAdminRequests > 0}>
      {sidebarOpen && (
        <button
          type="button"
          className="admin-sidebar-backdrop"
          aria-label="Close admin navigation"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        ref={sidebarRef}
        className="admin-sidebar"
        data-open={sidebarOpen}
        aria-label="Admin sidebar"
      >
        <div className="admin-sidebar__brand">
          <button type="button" onClick={() => handleNav('/admin')} className="min-w-0 text-left">
            <BrandLogo
              compact
              subtitle="Admin"
              businessName={store.settings.businessName}
              className="admin-brand"
            />
          </button>
          <IconButton
            label="Close admin navigation"
            icon={<X size={18} />}
            onClick={() => setSidebarOpen(false)}
            className="admin-sidebar-close"
          />
        </div>

        <nav className="admin-sidebar__nav" aria-label="Admin navigation">
          {ADMIN_NAV.map(({ path, label, icon: Icon }) => {
            const active = pathname === path;
            const count = path === '/admin/bookings' ? confirmedBookingsCount : 0;
            return (
              <button
                key={path}
                type="button"
                onClick={() => handleNav(path)}
                aria-current={active ? 'page' : undefined}
                className="admin-nav-link"
              >
                <Icon size={18} aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate">{label}</span>
                {count > 0 && (
                  <span className="rounded-full bg-[var(--admin-primary-soft)] px-2 py-0.5 text-xs font-semibold text-[#2549bf]">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="admin-sidebar__bottom">
          <Button
            variant="secondary"
            fullWidth
            onClick={() => handleNav('/')}
          >
            <ExternalLink size={16} aria-hidden="true" />
            View customer website
          </Button>
          <Button variant="ghost" fullWidth           onClick={() => void handleLogout()}>
            <LogOut size={16} aria-hidden="true" />
            Sign out
          </Button>
        </div>
      </aside>

      <div className="admin-main">
        <header className="admin-topbar no-print">
          <div className="admin-topbar__main">
            <IconButton
              label="Open admin navigation"
              icon={<Menu size={20} />}
              onClick={() => setSidebarOpen(true)}
              className="admin-menu-toggle"
            />
            <PageHeader title={title} subtitle={subtitle} />
          </div>
          <div className="admin-topbar__meta">
            <span>{currentDate}</span>
            <strong>Admin</strong>
          </div>
          {headerAction && <div className="admin-topbar__action">{headerAction}</div>}
        </header>

        <main className="admin-content" id="admin-main-content">
          <div className="admin-content__inner">{children}</div>
        </main>
      </div>

      {pendingAdminRequests > 0 && (
        <div className="admin-action-loading" role="status" aria-live="polite">
          <div className="admin-action-loading__panel">
            <HorseLoadingIndicator className="admin-action-loading__horse" />
            <span>Syncing with the backend…</span>
          </div>
        </div>
      )}
    </div>
  );
};
