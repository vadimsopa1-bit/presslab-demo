import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateRunPriceUah,
  computeEffectiveDpi,
  computeSafeZoneRect,
  createCenteredTransform,
  getPrintDrawDimensions,
  hitTestRotatedPrint,
} from './canvasMath';
import { getSizeChartForGarment, GARMENT_SIZES, LONGSLEEVE_SIZES } from '../config/workshopConfig';

test('computeSafeZoneRect scales roll 580x700 proportionally inside canvas bounds', () => {
  const zone = computeSafeZoneRect(760, 560, 'roll', 'chest');
  assert.equal(zone.widthMm, 580);
  assert.equal(zone.heightMm, 700);
  assert.ok(zone.x >= 0 && zone.y >= 0);
  assert.ok(zone.x + zone.w <= 760);
  assert.ok(zone.y + zone.h <= 560);
});

test('computeEffectiveDpi flags FAIL on low-res raster and out-of-bounds print', () => {
  const zone = computeSafeZoneRect(760, 560, 'tshirt', 'chest');
  const center = createCenteredTransform(zone);
  const { drawW, drawH } = getPrintDrawDimensions(zone, 600, 600, 1);

  const lowRes = computeEffectiveDpi({
    sourcePxW: 600,
    sourcePxH: 600,
    isVector: false,
    drawW,
    drawH,
    zone,
    transform: center,
  });
  assert.equal(lowRes.status, 'FAIL');
  assert.ok(lowRes.dpi < 90);

  const normalPhoto = computeEffectiveDpi({
    sourcePxW: 1000,
    sourcePxH: 1000,
    isVector: false,
    drawW,
    drawH,
    zone,
    transform: center,
  });
  assert.equal(normalPhoto.status, 'WARN');
  assert.ok(normalPhoto.dpi >= 90 && normalPhoto.dpi < 160);

  const crispPhoto = computeEffectiveDpi({
    sourcePxW: 1600,
    sourcePxH: 1600,
    isVector: false,
    drawW,
    drawH,
    zone,
    transform: center,
  });
  assert.equal(crispPhoto.status, 'OK');
  assert.ok(crispPhoto.dpi >= 160);

  const vectorInside = computeEffectiveDpi({
    sourcePxW: 3600,
    sourcePxH: 3600,
    isVector: true,
    drawW,
    drawH,
    zone,
    transform: center,
  });
  assert.equal(vectorInside.status, 'OK');
  assert.equal(vectorInside.outOfSafeZone, false);

  const shiftedOut = computeEffectiveDpi({
    sourcePxW: 3600,
    sourcePxH: 3600,
    isVector: true,
    drawW,
    drawH,
    zone,
    transform: { ...center, x: zone.x - 40 },
  });
  assert.equal(shiftedOut.outOfSafeZone, true);
  assert.equal(shiftedOut.status, 'FAIL');
});

test('hitTestRotatedPrint respects center coordinates and rotation', () => {
  const t = { x: 200, y: 200, scale: 1, rotationDeg: 90 };
  assert.equal(hitTestRotatedPrint(200, 200, t, 120, 60), true);
  assert.equal(hitTestRotatedPrint(200, 255, t, 120, 60), true);
  assert.equal(hitTestRotatedPrint(255, 200, t, 120, 60), false);
});

test('calculateRunPriceUah sets exact 600/700 UAH pricing and applies quantity tier discounts', () => {
  const q1Single = calculateRunPriceUah({ quantity: 1, widthMm: 220, heightMm: 260, view: 'tshirt', printCount: 1 });
  const q1Double = calculateRunPriceUah({ quantity: 1, widthMm: 220, heightMm: 260, view: 'tshirt', printCount: 2 });
  const q5 = calculateRunPriceUah({ quantity: 5, widthMm: 220, heightMm: 260, view: 'tshirt', printCount: 1 });
  const q20 = calculateRunPriceUah({ quantity: 20, widthMm: 220, heightMm: 260, view: 'tshirt', printCount: 1 });

  assert.equal(q1Single.unitUah, 600);
  assert.equal(q1Single.totalUah, 600);
  assert.equal(q1Double.unitUah, 700);
  assert.equal(q1Double.totalUah, 700);
  assert.equal(q1Single.discountPct, 0);
  assert.equal(q5.discountPct, 9);
  assert.equal(q5.unitUah, 546);
  assert.equal(q20.discountPct, 18);
  assert.equal(q20.unitUah, 492);
  assert.equal(q20.totalUah, q20.unitUah * 20);
});

test('longsleeve pricing reflects higher blank cost than tshirt across quantities', () => {
  const tee1 = calculateRunPriceUah({ quantity: 1, widthMm: 220, heightMm: 260, view: 'tshirt', printCount: 1 });
  const ls1 = calculateRunPriceUah({ quantity: 1, widthMm: 220, heightMm: 260, view: 'longsleeve', printCount: 1 });
  const tee2 = calculateRunPriceUah({ quantity: 1, widthMm: 220, heightMm: 260, view: 'tshirt', printCount: 2 });
  const ls2 = calculateRunPriceUah({ quantity: 1, widthMm: 220, heightMm: 260, view: 'longsleeve', printCount: 2 });
  const ls20 = calculateRunPriceUah({ quantity: 20, widthMm: 220, heightMm: 260, view: 'longsleeve', printCount: 1 });

  assert.equal(ls1.unitUah - tee1.unitUah, 140);
  assert.equal(ls2.unitUah - tee2.unitUah, 140);
  assert.equal(ls20.discountPct, 18);
});

test('getSizeChartForGarment returns appropriate sleeve measurements for tshirt vs longsleeve', () => {
  const tee = getSizeChartForGarment('tshirt');
  const ls = getSizeChartForGarment('longsleeve');

  assert.equal(tee, GARMENT_SIZES);
  assert.equal(ls, LONGSLEEVE_SIZES);
  assert.equal(tee.length, ls.length);
  ls.forEach((row, idx) => {
    assert.ok(row.shoulderSleeveCm > tee[idx].shoulderSleeveCm);
  });
});
