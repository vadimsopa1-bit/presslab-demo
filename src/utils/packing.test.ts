import test from 'node:test';
import assert from 'node:assert/strict';
import {
  autoPackSheet,
  calculateSheetMetrics,
  evaluateItemDpi,
  getOrientedSize,
  rectsOverlap,
} from './packing';
import type { SheetItem } from '../types/presslab';

function makeItem(
  uid: string,
  widthMm: number,
  heightMm: number,
  xMm = 0,
  yMm = 0,
  rotation: 0 | 90 | 180 | 270 = 0
): SheetItem {
  return {
    uid,
    templateId: uid,
    name: uid,
    src: '/demo/kyiv-heritage-crest.svg',
    xMm,
    yMm,
    widthMm,
    heightMm,
    rotation,
    sourcePxW: 3000,
    sourcePxH: 3000,
    isVector: true,
  };
}

test('getOrientedSize swaps dimensions for 90 and 270 degree rotations', () => {
  assert.deepEqual(getOrientedSize({ widthMm: 200, heightMm: 100, rotation: 0 }), {
    w: 200,
    h: 100,
  });
  assert.deepEqual(getOrientedSize({ widthMm: 200, heightMm: 100, rotation: 90 }), {
    w: 100,
    h: 200,
  });
  assert.deepEqual(getOrientedSize({ widthMm: 200, heightMm: 100, rotation: 270 }), {
    w: 100,
    h: 200,
  });
});

test('autoPackSheet places items without overlaps and within roll bounds', () => {
  const items = [
    makeItem('a', 260, 180, 10, 10),
    makeItem('b', 250, 220, 15, 25),
    makeItem('c', 180, 240, 20, 30),
    makeItem('d', 120, 80, 12, 12),
    makeItem('e', 120, 80, 14, 14),
    makeItem('f', 200, 140, 0, 0),
  ];

  const packed = autoPackSheet(items, { rollWidthMm: 580, marginMm: 10, gapMm: 10 });
  assert.equal(packed.length, items.length);

  const metrics = calculateSheetMetrics(packed, 580, 10);
  assert.equal(metrics.overlapsCount, 0, 'packed items should not overlap');
  assert.equal(metrics.outOfBoundsCount, 0, 'packed items should stay inside print margins');
  assert.ok(metrics.efficiencyPct > 40, `expected good fill efficiency, got ${metrics.efficiencyPct}%`);
});

test('autoPackSheet returns empty array for empty input', () => {
  assert.deepEqual(autoPackSheet([]), []);
  const metrics = calculateSheetMetrics([]);
  assert.equal(metrics.usedLengthMm, 0);
  assert.equal(metrics.efficiencyPct, 0);
});

test('rectsOverlap detects intersection and ignores touching edges', () => {
  assert.equal(
    rectsOverlap({ x: 0, y: 0, w: 100, h: 100 }, { x: 50, y: 50, w: 100, h: 100 }),
    true
  );
  assert.equal(
    rectsOverlap({ x: 0, y: 0, w: 100, h: 100 }, { x: 100, y: 0, w: 100, h: 100 }),
    false
  );
});

test('evaluateItemDpi flags low-resolution raster prints and passes vector graphics', () => {
  const vectorItem = makeItem('vec', 300, 300);
  assert.equal(evaluateItemDpi(vectorItem).level, 'good');

  const lowResRaster: SheetItem = {
    ...makeItem('low', 300, 300),
    isVector: false,
    sourcePxW: 900,
    sourcePxH: 900,
  };
  const lowResult = evaluateItemDpi(lowResRaster);
  assert.equal(lowResult.level, 'low');
  assert.ok(lowResult.dpi < 100);

  const crispRaster: SheetItem = {
    ...makeItem('hi', 200, 200),
    isVector: false,
    sourcePxW: 2400,
    sourcePxH: 2400,
  };
  assert.equal(evaluateItemDpi(crispRaster).level, 'good');
});
