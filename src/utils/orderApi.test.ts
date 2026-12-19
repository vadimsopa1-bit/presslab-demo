import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOrderSubmissionPayload,
  sanitizeStoredOrders,
  submitOrderRequest,
  validateOrderCustomer,
} from './orderApi';

const validCustomer = {
  contactName: 'Олена',
  email: 'olena@example.ua',
  phone: '+380671112233',
  deliveryOrCity: 'Київ, НП №12',
  comment: 'Перед + спина',
};

test('validateOrderCustomer rejects invalid fields and accepts valid customer', () => {
  const bad = validateOrderCustomer({
    contactName: 'А',
    email: 'wrong',
    phone: '123',
    deliveryOrCity: '',
    comment: '',
  });
  assert.ok(bad.contactName);
  assert.ok(bad.email);
  assert.ok(bad.phone);

  assert.deepEqual(validateOrderCustomer(validCustomer), {});
});

test('sanitizeStoredOrders drops malformed entries and migrates legacy orders', () => {
  const result = sanitizeStoredOrders([
    null,
    { bad: true },
    {
      id: 'PL-0104',
      createdAt: '19.12.2026, 12:00',
      companyName: 'Test Studio',
      contactName: 'Іван',
      email: 'ivan@test.ua',
      phone: '+380671234567',
      comment: '',
      meters: 0.6,
      itemsCount: 1,
      filmType: 'cold-matte',
      urgency: 'standard',
      totalUah: 600,
    },
  ]);

  assert.equal(result.length, 1);
  assert.equal(result[0].id, 'PL-0104');
  assert.equal(result[0].status, 'local-demo');
  assert.equal(result[0].source, 'local-demo');
  assert.equal(result[0].totalUah, 600);
});

test('submitOrderRequest returns local-demo when no API URL configured', async () => {
  const payload = buildOrderSubmissionPayload({
    customer: validCustomer,
    brief: null,
    fallbackMeters: 0.5,
    fallbackItemsCount: 1,
    fallbackFilmType: 'cold-matte',
    fallbackUrgency: 'standard',
    fallbackTotalUah: 600,
  });

  const res = await submitOrderRequest(payload, { apiUrl: null });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.mode, 'local-demo');
    assert.equal(res.order.status, 'local-demo');
    assert.equal(res.order.contactName, 'Олена');
  }
});

test('submitOrderRequest posts to API with idempotency key and handles server error', async () => {
  const payload = buildOrderSubmissionPayload({
    customer: validCustomer,
    brief: null,
    fallbackMeters: 0.5,
    fallbackItemsCount: 1,
    fallbackFilmType: 'cold-matte',
    fallbackUrgency: 'standard',
    fallbackTotalUah: 600,
    clientOrderId: 'PL-TEST01',
    idempotencyKey: 'idem-123',
  });

  let capturedHeader = '';
  const okRes = await submitOrderRequest(payload, {
    apiUrl: 'https://api.example.invalid/orders',
    fetchImpl: async (_url, init) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      capturedHeader = headers['Idempotency-Key'] ?? '';
      return new Response(JSON.stringify({ orderId: 'SRV-99', totalUah: 600 }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      });
    },
  });

  assert.equal(capturedHeader, 'idem-123');
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.mode, 'api');
    assert.equal(okRes.order.id, 'SRV-99');
    assert.equal(okRes.order.status, 'pending');
  }

  const errRes = await submitOrderRequest(payload, {
    apiUrl: 'https://api.example.invalid/orders',
    fetchImpl: async () =>
      new Response(JSON.stringify({ message: 'Файл пошкоджено' }), { status: 400 }),
  });

  assert.equal(errRes.ok, false);
  if (!errRes.ok) {
    assert.equal(errRes.error, 'Файл пошкоджено');
    assert.equal(errRes.statusCode, 400);
  }
});
