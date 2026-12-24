import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { validateGmailAddress } from './validators';

describe('Gmail address validation', () => {
  it('accepts a Gmail address with a plus alias', () => {
    assert.equal(validateGmailAddress('Player+booking@gmail.com'), undefined);
  });

  it('rejects other providers and malformed Gmail addresses', () => {
    for (const email of ['player@example.com', 'player..one@gmail.com', '.player@gmail.com', 'player @gmail.com']) {
      assert.ok(validateGmailAddress(email));
    }
  });
});
