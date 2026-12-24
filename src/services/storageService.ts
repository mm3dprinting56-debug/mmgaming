export const ADMIN_SESSION_TOKEN_STORAGE_KEY = 'vi_game_centre_admin_session_v1';
export const ADMIN_SESSION_CHANGE_EVENT = 'vi-admin-session-changed';

const LEGACY_CLIENT_STATE_KEYS = [
  'vi_game_centre_store_v1',
  'vi_game_centre_admin_auth_v1',
  'vi_game_centre_admin_credentials_v1',
];

export function clearLegacyClientState(): void {
  if (typeof window === 'undefined') return;
  LEGACY_CLIENT_STATE_KEYS.forEach((key) => window.localStorage.removeItem(key));
}

export function getAdminSessionToken(): string {
  if (typeof window === 'undefined') return '';
  return window.localStorage.getItem(ADMIN_SESSION_TOKEN_STORAGE_KEY) || '';
}

export function setAdminSessionToken(token: string): void {
  if (typeof window === 'undefined') return;
  if (token.length < 32 || token.length > 512) {
    throw new Error('The admin session token is invalid.');
  }
  window.localStorage.setItem(ADMIN_SESSION_TOKEN_STORAGE_KEY, token);
  window.dispatchEvent(new Event(ADMIN_SESSION_CHANGE_EVENT));
}

export function clearAdminSessionToken(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(ADMIN_SESSION_TOKEN_STORAGE_KEY);
  window.dispatchEvent(new Event(ADMIN_SESSION_CHANGE_EVENT));
}
