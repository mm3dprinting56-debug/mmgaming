import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AppSettings, Booking, GameCentreStore, PublicBookedRange } from '../types/models';
import {
  AdminAction,
  AdminData,
  ApiError,
  getAdminData,
  getPublicData,
  loginAdmin as requestAdminLogin,
  logoutAdmin as requestAdminLogout,
  performAdminAction,
  PublicData,
} from '../services/api';
import {
  ADMIN_SESSION_CHANGE_EVENT,
  ADMIN_SESSION_TOKEN_STORAGE_KEY,
  clearAdminSessionToken,
  clearLegacyClientState,
  getAdminSessionToken,
  setAdminSessionToken,
} from '../services/storageService';
import { STORE_VERSION } from '../data/seedData';

interface AppContextValue {
  store: GameCentreStore;
  pathname: string;
  search: string;
  adminLoggedIn: boolean;
  adminDataStatus: 'idle' | 'loading' | 'ready' | 'error';
  adminDataError: string | null;
  pendingAdminRequests: number;
  adminUsername: string;
  adminCustomers: AdminData['customers'];
  adminNotifications: AdminData['notifications'];
  remainingMailQuota: number;
  navigate: (to: string, confirmation?: Booking) => void;
  bookingConfirmation: Booking | null;
  loginAdmin: (username: string, password: string) => Promise<void>;
  logoutAdmin: (revokeServerSession?: boolean) => Promise<void>;
  refreshAdminData: () => Promise<AdminData>;
  runAdminActivity: <T>(operation: () => Promise<T>) => Promise<T>;
  runAdminAction: (action: AdminAction, payload: object) => Promise<Record<string, unknown>>;
  publicData: PublicData | null;
  publicDataStatus: 'loading' | 'ready' | 'error';
  publicDataError: string | null;
  refreshPublicData: () => Promise<PublicData>;
  getServerNow: () => Date;
}

const AppContext = createContext<AppContextValue | null>(null);

const EMPTY_SETTINGS: AppSettings = {
  businessName: 'MM Gaming Cafe',
  supportContact: '',
  shopAddress: '',
  currencySymbol: '₹',
  defaultPricePer30Min: 0,
  defaultPricePerHour: 0,
  minBookingDurationMinutes: 60,
  operatingOpenTime: '00:00',
  operatingCloseTime: '24:00',
  open24Hours: true,
  disclaimerText: '',
  notificationsEnabled: false,
  printerPreferences: {
    autoPrintPreference: false,
    paperWidth: '80mm',
    includeDisclaimerOnReceipt: true,
    footerNote: '',
  },
};

const EMPTY_STORE: GameCentreStore = {
  version: STORE_VERSION,
  stations: [],
  games: [],
  posters: [],
  slotOverrides: [],
  scheduleExtensions: [],
  bookings: [],
  settings: EMPTY_SETTINGS,
};

function storeFromPublicData(data: PublicData): GameCentreStore {
  const publicBookedRanges: PublicBookedRange[] = data.bookedRanges.map((range) => ({
    stationId: range.stationId,
    date: range.date,
    startTime: range.startTime,
    endTime: range.endTime,
  }));
  return {
    version: STORE_VERSION,
    stations: data.stations,
    games: data.games,
    posters: data.posters,
    slotOverrides: data.slotOverrides,
    scheduleExtensions: data.scheduleExtensions,
    bookings: [],
    publicBookedRanges,
    settings: { ...EMPTY_SETTINGS, ...data.settings },
  };
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [locationState, setLocationState] = useState(() => ({
    pathname: typeof window !== 'undefined' ? window.location.pathname : '/',
    search: typeof window !== 'undefined' ? window.location.search : '',
  }));
  const [adminStore, setAdminStore] = useState<GameCentreStore>(EMPTY_STORE);
  const [adminLoggedIn, setAdminLoggedIn] = useState<boolean>(() => Boolean(getAdminSessionToken()));
  const [adminDataStatus, setAdminDataStatus] =
    useState<AppContextValue['adminDataStatus']>('idle');
  const [adminDataError, setAdminDataError] = useState<string | null>(null);
  const [pendingAdminRequests, setPendingAdminRequests] = useState(0);
  const [adminUsername, setAdminUsername] = useState('');
  const [adminCustomers, setAdminCustomers] = useState<AdminData['customers']>([]);
  const [adminNotifications, setAdminNotifications] = useState<AdminData['notifications']>([]);
  const [remainingMailQuota, setRemainingMailQuota] = useState(0);
  const [bookingConfirmation, setBookingConfirmation] = useState<Booking | null>(null);
  const [publicData, setPublicData] = useState<PublicData | null>(null);
  const [publicDataStatus, setPublicDataStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [publicDataError, setPublicDataError] = useState<string | null>(null);
  const [serverClockOffsetMs, setServerClockOffsetMs] = useState(0);
  const isAdminRoute = locationState.pathname.startsWith('/admin');
  const store = isAdminRoute
    ? adminStore
    : publicData
      ? storeFromPublicData(publicData)
      : EMPTY_STORE;

  const runAdminActivity = useCallback(async <T,>(operation: () => Promise<T>): Promise<T> => {
    setPendingAdminRequests((count) => count + 1);
    try {
      return await operation();
    } finally {
      setPendingAdminRequests((count) => count - 1);
    }
  }, []);

  const refreshAdminData = useCallback(async () => {
    const token = getAdminSessionToken();
    if (!token) {
      setAdminLoggedIn(false);
      setAdminDataStatus('error');
      setAdminDataError('Your admin session has expired. Sign in again.');
      throw new ApiError('A backend admin session is required.', 'AUTH_REQUIRED');
    }

    const alreadyLoaded = adminDataStatus === 'ready';
    if (!alreadyLoaded) setAdminDataStatus('loading');
    setAdminDataError(null);
    try {
      const data = await getAdminData(token);
      setAdminStore(data.store);
      setAdminUsername(data.username);
      setAdminCustomers(data.customers);
      setAdminNotifications(data.notifications);
      setRemainingMailQuota(data.remainingMailQuota);
      setAdminDataStatus('ready');
      return data;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not load admin data.';
      setAdminDataError(message);
      setAdminDataStatus(alreadyLoaded ? 'ready' : 'error');
      if (error instanceof ApiError && error.errorCode === 'AUTH_REQUIRED') {
        clearAdminSessionToken();
        setAdminLoggedIn(false);
      }
      throw error;
    }
  }, [adminDataStatus]);

  const refreshPublicData = useCallback(async () => {
    setPublicDataStatus('loading');
    setPublicDataError(null);
    const requestStartedAt = Date.now();
    try {
      const data = await getPublicData();
      const responseReceivedAt = Date.now();
      setServerClockOffsetMs(
        Date.parse(data.serverTime) - (requestStartedAt + responseReceivedAt) / 2
      );
      setPublicData(data);
      setPublicDataStatus('ready');
      return data;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not load public cafe data.';
      setPublicDataError(message);
      setPublicDataStatus('error');
      throw error;
    }
  }, []);

  const getServerNow = useCallback(
    () => new Date(Date.now() + serverClockOffsetMs),
    [serverClockOffsetMs]
  );

  useEffect(() => {
    clearLegacyClientState();
  }, []);

  useEffect(() => {
    const syncSession = () => {
      const loggedIn = Boolean(getAdminSessionToken());
      setAdminLoggedIn(loggedIn);
      if (!loggedIn) {
        setAdminStore(EMPTY_STORE);
        setAdminDataStatus('idle');
        setAdminDataError(null);
        setAdminUsername('');
        setAdminCustomers([]);
        setAdminNotifications([]);
        setRemainingMailQuota(0);
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key && event.key !== ADMIN_SESSION_TOKEN_STORAGE_KEY) return;
      syncSession();
    };
    window.addEventListener(ADMIN_SESSION_CHANGE_EVENT, syncSession);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(ADMIN_SESSION_CHANGE_EVENT, syncSession);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  useEffect(() => {
    if (
      !isAdminRoute ||
      locationState.pathname === '/admin/login' ||
      !adminLoggedIn ||
      adminDataStatus !== 'idle'
    ) return;
    void refreshAdminData().catch(() => {});
  }, [adminDataStatus, adminLoggedIn, isAdminRoute, locationState.pathname, refreshAdminData]);

  useEffect(() => {
    if (isAdminRoute) return;
    const onFocus = () => {
      void refreshPublicData().catch(() => {});
    };
    onFocus();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [isAdminRoute, refreshPublicData]);

  useEffect(() => {
    const onPopState = () => {
      setBookingConfirmation(null);
      setLocationState({
        pathname: window.location.pathname,
        search: window.location.search,
      });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((to: string, confirmation?: Booking) => {
    if (typeof window === 'undefined') return;
    const url = new URL(to, window.location.origin);
    const confirmationId = url.pathname.match(/^\/booking\/([^/]+)$/)?.[1];
    setBookingConfirmation(
      confirmation && confirmationId === confirmation.id ? confirmation : null
    );
    window.history.pushState({}, '', `${url.pathname}${url.search}${url.hash}`);
    setLocationState({ pathname: url.pathname, search: url.search });
    if (!url.hash) window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const loginAdmin = useCallback(async (username: string, password: string) => {
    const session = await requestAdminLogin(username, password);
    setAdminSessionToken(session.token);
    setAdminLoggedIn(true);
    setAdminDataError(null);
    setAdminDataStatus('idle');
  }, []);

  const logoutAdmin = useCallback(async (revokeServerSession = true) => {
    const token = getAdminSessionToken();
    let logoutError: unknown;
    try {
      if (revokeServerSession && token) {
        await runAdminActivity(() => requestAdminLogout(token));
      }
    } catch (error) {
      logoutError = error;
    } finally {
      clearAdminSessionToken();
      setAdminLoggedIn(false);
    }
    if (logoutError) throw logoutError;
  }, [runAdminActivity]);

  const runAdminAction = useCallback(
    async (action: AdminAction, payload: object) => {
      const token = getAdminSessionToken();
      if (!token) {
        setAdminLoggedIn(false);
        throw new ApiError('A backend admin session is required.', 'AUTH_REQUIRED');
      }
      return runAdminActivity(async () => {
        try {
          const result = await performAdminAction(action, payload, token);
          await refreshAdminData();
          return result;
        } catch (error) {
          if (error instanceof ApiError && error.errorCode === 'AUTH_REQUIRED') {
            clearAdminSessionToken();
            setAdminLoggedIn(false);
          }
          throw error;
        }
      });
    },
    [refreshAdminData, runAdminActivity]
  );

  return (
    <AppContext.Provider
      value={{
        store,
        pathname: locationState.pathname,
        search: locationState.search,
        adminLoggedIn,
        adminDataStatus,
        adminDataError,
        pendingAdminRequests,
        adminUsername,
        adminCustomers,
        adminNotifications,
        remainingMailQuota,
        navigate,
        bookingConfirmation,
        loginAdmin,
        logoutAdmin,
        refreshAdminData,
        runAdminActivity,
        runAdminAction,
        publicData,
        publicDataStatus,
        publicDataError,
        refreshPublicData,
        getServerNow,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppContext must be used inside AppProvider');
  return ctx;
}
