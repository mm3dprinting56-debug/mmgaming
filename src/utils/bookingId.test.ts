import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { generateUniqueBookingId } from './bookingId';

describe('booking ID generation', () => {
  it('creates a six-character ID with the MM prefix and four digits', () => {
    const id = generateUniqueBookingId([]);

    assert.match(id, /^GC\d{4}$/);
    assert.equal(id.length, 6);
  });

  it('avoids collisions and finds an available ID when random values repeat', () => {
    const originalRandom = Math.random;
    Math.random = () => 0.1;

    try {
      const id = generateUniqueBookingId(['GC1000']);
      assert.equal(id, 'GC0000');
    } finally {
      Math.random = originalRandom;
    }
  });
});
