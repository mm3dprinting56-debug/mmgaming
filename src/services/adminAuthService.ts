const ADMIN_CREDENTIALS_STORAGE_KEY = 'vi_game_centre_admin_credentials_v1';
const DEFAULT_ADMIN_USERNAME = 'admin';
const DEFAULT_ADMIN_PASSWORD = 'admin123';

interface StoredPassword {
  salt: string;
  hash: string;
}

export type PasswordChangeResult =
  | { ok: true }
  | { ok: false; error: string };

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  if (!/^(?:[0-9a-f]{2})+$/i.test(hex)) {
    throw new Error('Stored admin password data is invalid.');
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

async function hashPassword(password: string, salt: string): Promise<string> {
  if (!globalThis.crypto?.subtle || typeof TextEncoder === 'undefined') {
    throw new Error('Secure password storage is unavailable in this browser.');
  }
  const digest = await globalThis.crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`${salt}:${password}`)
  );
  return bytesToHex(new Uint8Array(digest));
}

function readStoredPassword(): StoredPassword | null {
  const raw = window.localStorage.getItem(ADMIN_CREDENTIALS_STORAGE_KEY);
  if (!raw) return null;
  try {
    const stored = JSON.parse(raw) as StoredPassword;
    if (
      !stored ||
      typeof stored.salt !== 'string' ||
      typeof stored.hash !== 'string' ||
      !stored.salt ||
      !stored.hash
    ) {
      throw new Error('Stored admin password data is invalid.');
    }
    hexToBytes(stored.hash);
    return stored;
  } catch (error) {
    if (error instanceof Error && error.message === 'Stored admin password data is invalid.') {
      throw error;
    }
    throw new Error('Unable to read the stored admin password.');
  }
}

function hashesMatch(actual: string, expected: string): boolean {
  if (actual.length !== expected.length) return false;
  let mismatch = 0;
  for (let i = 0; i < actual.length; i += 1) {
    mismatch |= actual.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return mismatch === 0;
}

export async function verifyAdminCredentials(
  username: string,
  password: string
): Promise<boolean> {
  if (username.trim().toLowerCase() !== DEFAULT_ADMIN_USERNAME) return false;
  const stored = readStoredPassword();
  if (!stored) return password === DEFAULT_ADMIN_PASSWORD;
  const candidate = await hashPassword(password, stored.salt);
  return hashesMatch(candidate, stored.hash);
}

export async function changeAdminPassword(
  currentPassword: string,
  newPassword: string
): Promise<PasswordChangeResult> {
  if (newPassword.length < 8) {
    return { ok: false, error: 'New password must be at least 8 characters.' };
  }
  if (newPassword === currentPassword) {
    return { ok: false, error: 'New password must differ from the current password.' };
  }

  try {
    if (!(await verifyAdminCredentials(DEFAULT_ADMIN_USERNAME, currentPassword))) {
      return { ok: false, error: 'Current password is incorrect.' };
    }
    if (!globalThis.crypto?.getRandomValues) {
      throw new Error('Secure password storage is unavailable in this browser.');
    }
    const saltBytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
    const salt = bytesToHex(saltBytes);
    const hash = await hashPassword(newPassword, salt);
    window.localStorage.setItem(
      ADMIN_CREDENTIALS_STORAGE_KEY,
      JSON.stringify({ salt, hash } satisfies StoredPassword)
    );
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Unable to save the new password.',
    };
  }
}
