import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { GameCentreStore } from '../types/models';
import {
  isAdminAuthenticated,
  loadStore,
  setAdminAuthenticated,
  subscribeStoreChange,
} from '../services/storageService';

interface AppContextValue {
  store: GameCentreStore;
  pathname: string;
  search: string;
  adminLoggedIn: boolean;
  navigate: (to: string) => void;
  loginAdmin: () => void;
  logoutAdmin: () => void;
  refreshStore: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [store, setStore] = useState<GameCentreStore>(() => loadStore());
  const [adminLoggedIn, setAdminLoggedIn] = useState<boolean>(() => isAdminAuthenticated());
  const [locationState, setLocationState] = useState(() => ({
    pathname: typeof window !== 'undefined' ? window.location.pathname : '/',
    search: typeof window !== 'undefined' ? window.location.search : '',
  }));

  const refreshStore = useCallback(() => {
    setStore(loadStore());
    setAdminLoggedIn(isAdminAuthenticated());
  }, []);

  useEffect(() => {
    return subscribeStoreChange(refreshStore);
  }, [refreshStore]);

  useEffect(() => {
    const onPopState = () => {
      setLocationState({
        pathname: window.location.pathname,
        search: window.location.search,
      });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((to: string) => {
    if (typeof window === 'undefined') return;
    const url = new URL(to, window.location.origin);
    window.history.pushState({}, '', `${url.pathname}${url.search}${url.hash}`);
    setLocationState({
      pathname: url.pathname,
      search: url.search,
    });
    if (!url.hash) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  const loginAdmin = useCallback(() => {
    setAdminAuthenticated(true);
    setAdminLoggedIn(true);
  }, []);

  const logoutAdmin = useCallback(() => {
    setAdminAuthenticated(false);
    setAdminLoggedIn(false);
  }, []);

  return (
    <AppContext.Provider
      value={{
        store,
        pathname: locationState.pathname,
        search: locationState.search,
        adminLoggedIn,
        navigate,
        loginAdmin,
        logoutAdmin,
        refreshStore,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useAppContext must be used inside AppProvider');
  }
  return ctx;
}
