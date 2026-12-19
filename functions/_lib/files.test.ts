import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectRasterMimeFromMagic,
  inspectSvgSafety,
  processAndStoreArtwork,
  sanitizeFilename,
  sanitizeOrderId,
  verifyArtworkBytes,
} from './files';
import type { R2BucketLike, R2PutOptionsLike } from './types';

const SAMPLE_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const SAMPLE_JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const SAMPLE_WEBP = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);

test('detectRasterMimeFromMagic identifies PNG, JPEG, and WebP strictly by header bytes', () => {
  assert.equal(detectRasterMimeFromMagic(SAMPLE_PNG), 'image/png');
  assert.equal(detectRasterMimeFromMagic(SAMPLE_JPEG), 'image/jpeg');
  assert.equal(detectRasterMimeFromMagic(SAMPLE_WEBP), 'image/webp');
  assert.equal(detectRasterMimeFromMagic(new Uint8Array([0x47, 0x49, 0x46, 0x38])), null);
});

test('sanitizeFilename and sanitizeOrderId block traversal and strip unsafe chars', () => {
  assert.equal(sanitizeFilename('../../etc/passwd.php.png', '.png'), 'passwd_php.png');
  assert.equal(sanitizeFilename('принт "літо" 2026.JPG', '.jpg'), 'принт_літо_2026.jpg');
  assert.equal(sanitizeOrderId('../PL-001/../../x'), 'PL-001x');
});

test('inspectSvgSafety accepts clean static SVG and blocks active/malicious constructs', () => {
  const enc = new TextEncoder();
  const cleanSvg = enc.encode(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#000"/></svg>'
  );
  assert.equal(inspectSvgSafety(cleanSvg).ok, true);

  const payloads = [
    '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg"><foreignObject><div>xss</div></foreignObject></svg>',
    '<!DOCTYPE svg [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><svg>&xxe;</svg>',
    '<svg xmlns="http://www.w3.org/2000/svg"><a href="javascript:alert(1)"><rect width="10" height="10"/></a></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg"><image href="https://evil.example/x.png"/></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10" &#111;nclick="alert(1)"/></svg>',
  ];

  for (const p of payloads) {
    const res = inspectSvgSafety(enc.encode(p));
    assert.equal(res.ok, false, `Expected rejection for: ${p}`);
  }
});

test('verifyArtworkBytes catches fake extensions, MIME mismatch, oversize, and svg_disallowed', async () => {
  const fakePng = new TextEncoder().encode('<html><body>not a png</body></html>');
  const rFake = await verifyArtworkBytes(fakePng, {
    name: 'evil.png',
    claimedMime: 'image/png',
    side: 'front',
  });
  assert.equal(rFake.ok, false);
  if (!rFake.ok) assert.equal(rFake.code, 'invalid_signature');

  const rMismatch = await verifyArtworkBytes(SAMPLE_PNG, {
    name: 'pic.jpg',
    claimedMime: 'image/jpeg',
    side: 'front',
  });
  assert.equal(rMismatch.ok, false);
  if (!rMismatch.ok) assert.equal(rMismatch.code, 'mime_mismatch');

  const rOversize = await verifyArtworkBytes(SAMPLE_PNG, {
    name: 'big.png',
    claimedMime: 'image/png',
    side: 'back',
    maxBytes: 4,
  });
  assert.equal(rOversize.ok, false);
  if (!rOversize.ok) assert.equal(rOversize.code, 'too_large');

  const cleanSvg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
  const rNoSvg = await verifyArtworkBytes(cleanSvg, {
    name: 'vec.svg',
    claimedMime: 'image/svg+xml; charset=utf-8',
    side: 'front',
    allowSvg: false,
  });
  assert.equal(rNoSvg.ok, false);
  if (!rNoSvg.ok) assert.equal(rNoSvg.code, 'svg_disallowed');
});

test('processAndStoreArtwork uploads to R2 under orders/{orderId}/... and falls back safely when unbound', async () => {
  const file = new File([SAMPLE_PNG], '../Мій Принт.png', { type: 'image/png' });

  // Unbound fallback
  const fallback = await processAndStoreArtwork(file, {
    side: 'front',
    orderId: 'PL-ABC123',
    env: {},
  });
  assert.equal(fallback.ok, true);
  if (fallback.ok) {
    assert.equal(fallback.file.stored, false);
    assert.equal(fallback.file.storage, 'none');
    assert.equal(fallback.file.key, null);
    assert.equal(fallback.file.fallbackReason, 'r2_not_bound');
    assert.equal(fallback.file.sha256.length, 64);
  }

  // Mock R2 bucket
  let capturedKey = '';
  let capturedOptions: R2PutOptionsLike | undefined;
  const mockBucket: R2BucketLike = {
    async put(key, _value, options) {
      capturedKey = key;
      capturedOptions = options;
      return { key, size: SAMPLE_PNG.byteLength };
    },
  };

  const stored = await processAndStoreArtwork(file, {
    side: 'back',
    orderId: 'PL-ABC/123',
    env: { ARTWORKS_BUCKET: mockBucket },
  });
  assert.equal(stored.ok, true);
  if (stored.ok) {
    assert.equal(stored.file.stored, true);
    assert.equal(stored.file.storage, 'r2');
    assert.equal(capturedKey, 'orders/PL-ABC123/back-Мій_Принт.png');
    assert.equal(stored.file.key, capturedKey);
    assert.equal(capturedOptions?.httpMetadata?.contentType, 'image/png');
    assert.ok(capturedOptions?.httpMetadata?.contentDisposition?.includes("filename*=UTF-8''"));
    assert.equal(capturedOptions?.customMetadata?.verifiedMime, 'image/png');
  }
});
