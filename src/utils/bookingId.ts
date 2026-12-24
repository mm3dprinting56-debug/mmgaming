export function generateUniqueBookingId(existingIds: string[]): string {
  const existingSet = new Set(existingIds);

  for (let attempt = 0; attempt < 50; attempt += 1) {
    const rand = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
    const candidate = `GC${rand}`;
    if (!existingSet.has(candidate)) {
      return candidate;
    }
  }

  for (let suffix = 0; suffix < 10000; suffix += 1) {
    const candidate = `GC${suffix.toString().padStart(4, '0')}`;
    if (!existingSet.has(candidate)) return candidate;
  }

  throw new Error('Unable to generate a unique six-character booking ID.');
}

export function generateRecordId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${rand}`;
}

export function generateClientRequestId(): string {
  if (typeof crypto === 'undefined' || typeof crypto.randomUUID !== 'function') {
    throw new Error('Secure request IDs are not available in this browser.');
  }
  return crypto.randomUUID();
}
