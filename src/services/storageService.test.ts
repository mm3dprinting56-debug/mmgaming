import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_SESSION_TOKEN_STORAGE_KEY,
  clearAdminSessionToken,
  clearLegacyClientState,
  getAdminSessionToken,
  setAdminSessionToken,
} from './storageService';

const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
const storage = new Map<string, string>();

function installMockWindow(): void {
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      localStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value),
        removeItem: (key: string) => storage.delete(key),
      },
      dispatchEvent: () => true,
    },
  });
}

afterEach(() => {
  storage.clear();
});

describe('admin session storage', () => {
  it('stores only a backend-issued token and validates its size', () => {
    installMockWindow();
    const token = 'backend-issued-session-token-0123456789';

    setAdminSessionToken(token);

    assert.equal(getAdminSessionToken(), token);
    assert.deepEqual([...storage.keys()], [ADMIN_SESSION_TOKEN_STORAGE_KEY]);
    assert.throws(() => setAdminSessionToken('short'), /session token is invalid/i);

    clearAdminSessionToken();
    assert.equal(getAdminSessionToken(), '');
    assert.equal(storage.size, 0);
  });

  it('removes legacy browser store and credential data without clearing the session token', () => {
    installMockWindow();
    storage.set('vi_game_centre_store_v1', '{"bookings":[]}');
    storage.set('vi_game_centre_admin_auth_v1', 'true');
    storage.set('vi_game_centre_admin_credentials_v1', '{"hash":"old"}');
    storage.set(ADMIN_SESSION_TOKEN_STORAGE_KEY, 'backend-issued-session-token-0123456789');

    clearLegacyClientState();

    assert.deepEqual([...storage.keys()], [ADMIN_SESSION_TOKEN_STORAGE_KEY]);
  });
});

afterEach(() => {
  if (originalWindow) {
    Object.defineProperty(globalThis, 'window', originalWindow);
  } else {
    Reflect.deleteProperty(globalThis, 'window');
  }
});
