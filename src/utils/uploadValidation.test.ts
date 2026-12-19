import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_ARTWORK_FILE_BYTES,
  sanitizeFilename,
  validateArtworkDimensions,
  validateArtworkFile,
} from './uploadValidation';

test('validateArtworkFile rejects empty and oversized files', () => {
  const empty = validateArtworkFile({ name: 'test.png', type: 'image/png', size: 0 });
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.equal(empty.code, 'empty');

  const huge = validateArtworkFile({
    name: 'huge.png',
    type: 'image/png',
    size: MAX_ARTWORK_FILE_BYTES + 1,
  });
  assert.equal(huge.ok, false);
  if (!huge.ok) assert.equal(huge.code, 'too_large');
});

test('validateArtworkFile accepts valid MIME and extension fallback for empty MIME', () => {
  const png = validateArtworkFile({ name: '../print/logo.png', type: 'image/png', size: 2048 });
  assert.equal(png.ok, true);
  if (png.ok) {
    assert.equal(png.safeName, 'logo.png');
    assert.equal(png.isVector, false);
  }

  const svg = validateArtworkFile({ name: 'mark.svg', type: '', size: 512 });
  assert.equal(svg.ok, true);
  if (svg.ok) {
    assert.equal(svg.resolvedMime, 'image/svg+xml');
    assert.equal(svg.isVector, true);
  }

  const bad = validateArtworkFile({ name: 'script.html', type: 'text/html', size: 100 });
  assert.equal(bad.ok, false);
  if (!bad.ok) assert.equal(bad.code, 'unsupported_type');
});

test('sanitizeFilename strips traversal paths and control characters', () => {
  assert.equal(sanitizeFilename('../../dir/my:file*name?.png'), 'my_file_name_.png');
  assert.equal(sanitizeFilename('...hidden.png'), 'hidden.png');
});

test('validateArtworkDimensions guards invalid and pixel-bomb images', () => {
  assert.equal(validateArtworkDimensions(0, 500).ok, false);
  assert.equal(validateArtworkDimensions(1000, 1000).ok, true);
  const bomb = validateArtworkDimensions(10000, 10000);
  assert.equal(bomb.ok, false);
  if (!bomb.ok) assert.equal(bomb.code, 'too_many_pixels');
});
