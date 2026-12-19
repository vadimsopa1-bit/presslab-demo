import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateServerPricing,
  getQuantityDiscountPct,
  validateOrderPayload,
} from './pricing';
import { calculateRunPriceUah } from '../../src/utils/canvasMath';

function makeValidRawOrder(overrides?: Record<string, unknown>) {
  return {
    schemaVersion: 1,
    clientOrderId: 'PL-TEST0001',
    idempotencyKey: '550e8400-e29b-41d4-a716-446655440000',
    createdAtIso: '2026-12-19T12:00:00.000Z',
    source: 'presslab-web',
    customer: {
      contactName: 'Олена Коваленко',
      email: 'olena@example.ua',
      phone: '+380 67 123 45 67',
      deliveryOrCity: 'Київ, НП №12',
      comment: 'Терміново, будь ласка',
    },
    garment: {
      type: 'tshirt',
      label: 'Футболка',
      modelName: 'Gildan Softstyle® Midweight 65000',
      blankColor: 'black',
      blankColorLabel: 'Чорний',
      size: 'L',
      printCount: 1,
      sidesLabel: 'Груди',
    },
    prints: {
      front: {
        side: 'front',
        fileName: 'logo.png',
        mimeType: 'image/png',
        sizeBytes: 120000,
        isVector: false,
        naturalPxW: 2400,
        naturalPxH: 2400,
        effectivePxW: 2400,
        effectivePxH: 2400,
        widthMm: 220,
        heightMm: 220,
        rotationDeg: 0,
        scale: 1,
        offsetNx: 0,
        offsetNy: 0,
        dpi: 277,
        status: 'OK',
        outOfSafeZone: false,
      },
      back: null,
    },
    pricing: {
      currency: 'UAH',
      quantity: 1,
      unitUah: 600,
      discountPct: 0,
      totalUah: 600,
      isClientEstimate: true,
    },
    ...overrides,
  };
}

test('validateOrderPayload accepts a valid canonical PRESSLAB order', () => {
  const res = validateOrderPayload(makeValidRawOrder());
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.value.garment.type, 'tshirt');
  assert.equal(res.value.garment.size, 'L');
  assert.equal(res.value.garment.blankColor, 'black');
  assert.equal(res.value.printCount, 1);
  assert.deepEqual(res.value.activeSides, ['front']);
  assert.equal(res.value.clientReportedTotalUah, 600);
});

test('validateOrderPayload rejects invalid garment, size, color, quantity, missing prints, and bad contacts', () => {
  const res = validateOrderPayload(
    makeValidRawOrder({
      garment: { type: 'hoodie', size: '3XL', blankColor: 'red' },
      prints: { front: null, back: null },
      pricing: { currency: 'UAH', quantity: 501, totalUah: 100 },
      customer: {
        contactName: 'A',
        email: 'not-an-email',
        phone: '123',
        deliveryOrCity: '',
        comment: '',
      },
    })
  );
  assert.equal(res.ok, false);
  if (res.ok) return;
  assert.ok(res.fieldErrors['garment.type']);
  assert.ok(res.fieldErrors['garment.size']);
  assert.ok(res.fieldErrors['garment.blankColor']);
  assert.ok(res.fieldErrors['pricing.quantity']);
  assert.ok(res.fieldErrors.prints);
  assert.ok(res.fieldErrors['customer.contactName']);
  assert.ok(res.fieldErrors['customer.email']);
  assert.ok(res.fieldErrors['customer.phone']);
});

test('validateOrderPayload rejects non-integer quantity and zero quantity', () => {
  const r0 = validateOrderPayload(
    makeValidRawOrder({ pricing: { currency: 'UAH', quantity: 0, totalUah: 0 } })
  );
  assert.equal(r0.ok, false);

  const rFrac = validateOrderPayload(
    makeValidRawOrder({ pricing: { currency: 'UAH', quantity: 2.5, totalUah: 1500 } })
  );
  assert.equal(rFrac.ok, false);
});

test('calculateServerPricing computes exact prices matching client tiers', () => {
  const frontBack = {
    front: makeValidRawOrder().prints.front,
    back: { ...makeValidRawOrder().prints.front, side: 'back' },
  };

  // T-shirt, 1 side, qty 1 => 600
  const t1 = validateOrderPayload(makeValidRawOrder());
  assert.equal(t1.ok, true);
  if (t1.ok) {
    const p = calculateServerPricing(t1.value);
    assert.equal(p.unitUah, 600);
    assert.equal(p.totalUah, 600);
    assert.equal(p.discountPct, 0);
    assert.equal(p.priceMismatch, false);
  }

  // T-shirt, 2 sides, qty 5 => 700 * 0.91 = 637 * 5 = 3185
  const t2 = validateOrderPayload(
    makeValidRawOrder({
      prints: frontBack,
      pricing: { currency: 'UAH', quantity: 5, totalUah: 3185 },
    })
  );
  assert.equal(t2.ok, true);
  if (t2.ok) {
    const p = calculateServerPricing(t2.value);
    assert.equal(p.printCount, 2);
    assert.equal(p.discountPct, 9);
    assert.equal(p.unitUah, 637);
    assert.equal(p.totalUah, 3185);
    assert.equal(p.priceMismatch, false);
  }

  // Longsleeve, 2 sides, qty 20 => (700 + 140) * 0.82 = 689 * 20 = 13780
  const ls20 = validateOrderPayload(
    makeValidRawOrder({
      garment: { type: 'longsleeve', size: 'XL', blankColor: 'white' },
      prints: frontBack,
      pricing: { currency: 'UAH', quantity: 20, totalUah: 13780 },
    })
  );
  assert.equal(ls20.ok, true);
  if (ls20.ok) {
    const p = calculateServerPricing(ls20.value);
    assert.equal(p.garmentSurchargeUah, 140);
    assert.equal(p.rawUnitUah, 840);
    assert.equal(p.discountPct, 18);
    assert.equal(p.unitUah, 689);
    assert.equal(p.totalUah, 13780);
    assert.equal(p.priceMismatch, false);
  }
});

test('calculateServerPricing flags priceMismatch when client tampers with totalUah or printCount', () => {
  const tampered = validateOrderPayload(
    makeValidRawOrder({
      garment: { type: 'longsleeve', size: 'M', blankColor: 'graphite', printCount: 1 },
      prints: {
        front: makeValidRawOrder().prints.front,
        back: { ...makeValidRawOrder().prints.front, side: 'back' },
      },
      pricing: { currency: 'UAH', quantity: 1, unitUah: 10, discountPct: 90, totalUah: 10 },
    })
  );
  assert.equal(tampered.ok, true);
  if (!tampered.ok) return;

  const p = calculateServerPricing(tampered.value);
  assert.equal(p.printCount, 2);
  assert.equal(p.totalUah, 840);
  assert.equal(p.clientTotalUah, 10);
  assert.equal(p.priceDeltaUah, -830);
  assert.equal(p.priceMismatch, true);
});

test('getQuantityDiscountPct matches frontend 0% / 9% / 18% tiers across all boundaries', () => {
  // Frontend src/utils/canvasMath.ts exposes RUN_QUANTITIES [1, 5, 20] with exact 0% / 9% / 18%.
  // Server applies identical thresholds as ranges for arbitrary quantities 1..500.
  assert.equal(getQuantityDiscountPct(1), 0);
  assert.equal(getQuantityDiscountPct(4), 0);
  assert.equal(getQuantityDiscountPct(5), 9);
  assert.equal(getQuantityDiscountPct(19), 9);
  assert.equal(getQuantityDiscountPct(20), 18);
  assert.equal(getQuantityDiscountPct(500), 18);

  // Verify parity with frontend calculateRunPriceUah at RUN_QUANTITIES [1, 5, 20]
  for (const qty of [1, 5, 20] as const) {
    for (const view of ['tshirt', 'longsleeve'] as const) {
      for (const printCount of [1, 2] as const) {
        const client = calculateRunPriceUah({
          quantity: qty,
          widthMm: 220,
          heightMm: 260,
          view,
          printCount,
        });
        const validated = validateOrderPayload(
          makeValidRawOrder({
            garment: { type: view, size: 'L', blankColor: 'black' },
            prints:
              printCount === 2
                ? {
                    front: makeValidRawOrder().prints.front,
                    back: { ...makeValidRawOrder().prints.front, side: 'back' },
                  }
                : { front: makeValidRawOrder().prints.front, back: null },
            pricing: { currency: 'UAH', quantity: qty, totalUah: client.totalUah },
          })
        );
        assert.equal(validated.ok, true);
        if (!validated.ok) continue;
        const server = calculateServerPricing(validated.value);
        assert.equal(server.discountPct, client.discountPct);
        assert.equal(server.unitUah, client.unitUah);
        assert.equal(server.totalUah, client.totalUah);
        assert.equal(server.priceMismatch, false);
      }
    }
  }
});
