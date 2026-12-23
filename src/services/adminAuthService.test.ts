import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  changeAdminPassword,
  verifyAdminCredentials,
} from './adminAuthService';

const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');

afterEach(() => {
  if (originalWindow) {
    Object.defineProperty(globalThis, 'window', originalWindow);
  } else {
    Reflect.deleteProperty(globalThis, 'window');
  }
});

describe('browser-local admin password', () => {
  it('retains the default until changed, then stores only a salted hash', async () => {
    const values = new Map<string, string>();
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        localStorage: {
          getItem: (key: string) => values.get(key) ?? null,
          setItem: (key: string, value: string) => values.set(key, value),
        },
      },
    });

    assert.equal(await verifyAdminCredentials('admin', 'admin123'), true);
    assert.equal(await verifyAdminCredentials('admin', 'incorrect'), false);

    const invalidChange = await changeAdminPassword('incorrect', 'new-password-123');
    assert.equal(invalidChange.ok, false);

    const result = await changeAdminPassword('admin123', 'new-password-123');
    assert.equal(result.ok, true);
    assert.equal(await verifyAdminCredentials('admin', 'admin123'), false);
    assert.equal(await verifyAdminCredentials('admin', 'new-password-123'), true);

    const stored = JSON.stringify([...values.values()]);
    assert.equal(stored.includes('new-password-123'), false);
    const [credential] = values.values();
    const parsed = JSON.parse(credential) as { salt: string; hash: string };
    assert.ok(parsed.salt);
    assert.ok(parsed.hash);
    assert.notEqual(parsed.salt, parsed.hash);
  });
});
