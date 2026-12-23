import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_POSTER_FILE_BYTES,
  isPersistablePosterPath,
  validatePosterFileMeta,
} from './posterUploadService';

test('validatePosterFileMeta accepts valid JPG, PNG, WebP, and AVIF files', () => {
  assert.equal(
    validatePosterFileMeta({ name: 'gta6.jpg', type: 'image/jpeg', size: 120_000 }).valid,
    true
  );
  assert.equal(
    validatePosterFileMeta({ name: 'spiderman.png', type: 'image/png', size: 480_000 }).valid,
    true
  );
  assert.equal(
    validatePosterFileMeta({ name: 'forza.webp', type: 'image/webp', size: 95_000 }).valid,
    true
  );
  assert.equal(
    validatePosterFileMeta({ name: 'poster.avif', type: '', size: 42_000 }).valid,
    true
  );
});

test('validatePosterFileMeta rejects unsupported formats, empty files, and oversized files', () => {
  const badFormat = validatePosterFileMeta({
    name: 'document.pdf',
    type: 'application/pdf',
    size: 50_000,
  });
  assert.equal(badFormat.valid, false);
  assert.match(badFormat.error || '', /Unsupported image format/i);

  const emptyFile = validatePosterFileMeta({
    name: 'blank.png',
    type: 'image/png',
    size: 0,
  });
  assert.equal(emptyFile.valid, false);
  assert.match(emptyFile.error || '', /empty/i);

  const hugeFile = validatePosterFileMeta({
    name: 'huge.jpg',
    type: 'image/jpeg',
    size: MAX_POSTER_FILE_BYTES + 1,
  });
  assert.equal(hugeFile.valid, false);
  assert.match(hugeFile.error || '', /too large/i);
});

test('isPersistablePosterPath rejects temporary blob: URLs and invalid schemes', () => {
  assert.equal(isPersistablePosterPath('blob:http://localhost:3000/abc-123'), false);
  assert.equal(isPersistablePosterPath('javascript:alert(1)'), false);
  assert.equal(isPersistablePosterPath(''), false);
  assert.equal(isPersistablePosterPath('   '), false);

  assert.equal(isPersistablePosterPath('data:image/jpeg;base64,/9j/4AAQSkZJRg=='), true);
  assert.equal(isPersistablePosterPath('/assets/poster.jpg'), true);
  assert.equal(isPersistablePosterPath('https://cdn.example.com/poster.png'), true);
});
