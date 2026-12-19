import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateDtfQuote, getVolumeTier, validateLeadForm } from './pricing';

test('getVolumeTier applies progressive wholesale discounts', () => {
  assert.deepEqual(getVolumeTier(5), { baseRate: 350, discountPct: 0 });
  assert.deepEqual(getVolumeTier(10), { baseRate: 320, discountPct: 9 });
  assert.deepEqual(getVolumeTier(25), { baseRate: 295, discountPct: 16 });
  assert.deepEqual(getVolumeTier(60), { baseRate: 270, discountPct: 23 });
  assert.deepEqual(getVolumeTier(120), { baseRate: 245, discountPct: 30 });
});

test('calculateDtfQuote computes totals with film surcharge, cutting, and urgency', () => {
  const base = calculateDtfQuote({
    meters: 10,
    filmType: 'cold-matte',
    urgency: 'standard',
    includeCutting: false,
  });
  assert.equal(base.subtotalPrintUah, 3200);
  assert.equal(base.urgencyFeeUah, 0);
  assert.equal(base.cuttingFeeUah, 0);
  assert.equal(base.totalUah, 3200);
  assert.equal(base.estimatedPowderGrams, 180);

  const express = calculateDtfQuote({
    meters: 10,
    filmType: 'reflective',
    urgency: 'express',
    includeCutting: true,
  });
  // (320 + 145) * 10 = 4650 print + 450 cutting = 5100; +25% urgency = 1275; total = 6375
  assert.equal(express.subtotalPrintUah, 4650);
  assert.equal(express.cuttingFeeUah, 450);
  assert.equal(express.urgencyFeeUah, 1275);
  assert.equal(express.totalUah, 6375);
});

test('calculateDtfQuote clamps minimum order meters to 0.5m', () => {
  const quote = calculateDtfQuote({
    meters: 0,
    filmType: 'hot-peel',
    urgency: 'standard',
  });
  assert.equal(quote.meters, 0.5);
  assert.equal(quote.unitPricePerMeter, 385);
});

test('validateLeadForm returns field-specific errors for invalid input and empty object when valid', () => {
  const invalid = validateLeadForm({
    companyName: 'A',
    contactName: '',
    email: 'not-an-email',
    phone: '12345',
  });
  assert.ok(invalid.companyName);
  assert.ok(invalid.contactName);
  assert.ok(invalid.email);
  assert.ok(invalid.phone);

  const valid = validateLeadForm({
    companyName: 'Kyiv Merch Lab',
    contactName: 'Олена Коваленко',
    email: 'olena@merchlab.ua',
    phone: '+380 67 555 12 34',
  });
  assert.deepEqual(valid, {});
});
