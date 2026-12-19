import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyColorKeyToPixels,
  applyGarmentKnockoutToPixels,
  applyUnsharpMask,
  applyVignetteToPixels,
  computeUpscaleDimensions,
  computeVignetteAlpha,
  hexToRgb,
  rgbToHex,
} from './printEditor';

test('hexToRgb and rgbToHex round-trip cleanly', () => {
  assert.deepEqual(hexToRgb('#000'), { r: 0, g: 0, b: 0 });
  assert.deepEqual(hexToRgb('#F5F5F7'), { r: 245, g: 245, b: 247 });
  assert.equal(rgbToHex(16, 32, 255), '#1020ff');
});

test('applyColorKeyToPixels edgeOnly removes outer black background while keeping inner black', () => {
  const w = 5;
  const h = 5;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const isFrame = x >= 1 && x <= 3 && y >= 1 && y <= 3 && !(x === 2 && y === 2);
      data[idx] = isFrame ? 255 : 0;
      data[idx + 1] = isFrame ? 255 : 0;
      data[idx + 2] = isFrame ? 255 : 0;
      data[idx + 3] = 255;
    }
  }

  applyColorKeyToPixels(data, w, h, {
    mode: 'black',
    targetHex: '#000000',
    tolerance: 30,
    softness: 10,
    edgeOnly: true,
    edgeTrimPx: 0,
    aiModel: 'isnet_fp16',
    dehalo: 40,
  });

  assert.equal(data[3], 0);
  assert.equal(data[(1 * w + 1) * 4 + 3], 255);
  assert.equal(data[(2 * w + 2) * 4 + 3], 255);
});

test('applyColorKeyToPixels global mode removes inner black too', () => {
  const w = 5;
  const h = 5;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const isFrame = x >= 1 && x <= 3 && y >= 1 && y <= 3 && !(x === 2 && y === 2);
      data[idx] = isFrame ? 255 : 0;
      data[idx + 1] = isFrame ? 255 : 0;
      data[idx + 2] = isFrame ? 255 : 0;
      data[idx + 3] = 255;
    }
  }

  applyColorKeyToPixels(data, w, h, {
    mode: 'black',
    targetHex: '#000000',
    tolerance: 30,
    softness: 10,
    edgeOnly: false,
    edgeTrimPx: 0,
    aiModel: 'isnet_fp16',
    dehalo: 40,
  });

  assert.equal(data[3], 0);
  assert.equal(data[(2 * w + 2) * 4 + 3], 0);
  assert.equal(data[(1 * w + 1) * 4 + 3], 255);
});

test('computeVignetteAlpha keeps center opaque and fades edges smoothly', () => {
  assert.equal(
    computeVignetteAlpha(0.5, 0.5, { shape: 'radial', strength: 100, feather: 60 }),
    1
  );
  assert.equal(
    computeVignetteAlpha(0, 0, { shape: 'radial', strength: 100, feather: 60 }),
    0
  );
  assert.equal(
    computeVignetteAlpha(0.5, 0.1, { shape: 'bottom', strength: 90, feather: 50 }),
    1
  );
  assert.ok(
    computeVignetteAlpha(0.5, 1.0, { shape: 'bottom', strength: 90, feather: 50 }) < 0.2
  );

  const px = new Uint8ClampedArray(9 * 4).fill(255);
  applyVignetteToPixels(px, 3, 3, { shape: 'radial', strength: 100, feather: 70 });
  assert.equal(px[(1 * 3 + 1) * 4 + 3], 255);
  assert.ok(px[3] < 50);
});

test('computeUpscaleDimensions doubles and quadruples while clamping max size', () => {
  assert.deepEqual(computeUpscaleDimensions(500, 400, 2), {
    w: 1000,
    h: 800,
    effectiveFactor: 2,
  });
  assert.deepEqual(computeUpscaleDimensions(500, 500, 4), {
    w: 2000,
    h: 2000,
    effectiveFactor: 4,
  });
  const clamped = computeUpscaleDimensions(1000, 800, 4, 2400);
  assert.equal(clamped.w, 2400);
  assert.equal(clamped.h, 1920);
  assert.equal(clamped.effectiveFactor, 2.4);
});

test('applyUnsharpMask enhances edge contrast cleanly', () => {
  const w = 5;
  const h = 5;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const val = i % 2 === 0 ? 100 : 160;
    data[i * 4] = val;
    data[i * 4 + 1] = val;
    data[i * 4 + 2] = val;
    data[i * 4 + 3] = 255;
  }
  const before = data[(2 * w + 2) * 4];
  applyUnsharpMask(data, w, h, 80, 2);
  const after = data[(2 * w + 2) * 4];
  assert.notEqual(after, before);
});

test('applyGarmentKnockoutToPixels makes matching shirt colors transparent including inside print', () => {
  // 2x2 image: two near-black pixels, two bright orange pixels
  const data = new Uint8ClampedArray([
    12, 12, 14, 255,
    10, 10, 12, 255,
    240, 110, 30, 255,
    235, 95, 40, 255,
  ]);
  const res = applyGarmentKnockoutToPixels(data, 2, 2, '#0B0C0E', {
    enabled: true,
    tolerance: 25,
    softness: 20,
    strength: 100,
  });
  // Black pixels knocked out, bright orange pixels fully kept
  assert.equal(data[3], 0);
  assert.equal(data[7], 0);
  assert.equal(data[11], 255);
  assert.equal(data[15], 255);
  assert.equal(res.knockedOutPct, 50);

  // Disabled returns 0 and leaves pixels untouched
  const data2 = new Uint8ClampedArray([10, 10, 12, 255]);
  const off = applyGarmentKnockoutToPixels(data2, 1, 1, '#0B0C0E', {
    enabled: false,
    tolerance: 30,
    softness: 20,
    strength: 100,
  });
  assert.equal(off.knockedOutPct, 0);
  assert.equal(data2[3], 255);
});
