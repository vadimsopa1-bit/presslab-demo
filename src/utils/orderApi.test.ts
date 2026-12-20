import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOrderSubmissionPayload,
  getConfiguredOrderApiUrl,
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

test('getConfiguredOrderApiUrl defaults to /api/orders and submitOrderRequest refuses silent local fallback', async () => {
  assert.equal(getConfiguredOrderApiUrl(), '/api/orders');

  const payload = buildOrderSubmissionPayload({
    customer: validCustomer,
    brief: null,
    fallbackMeters: 0.5,
    fallbackItemsCount: 1,
    fallbackFilmType: 'cold-matte',
    fallbackUrgency: 'standard',
    fallbackTotalUah: 600,
  });

  // Without explicit opt-in, missing apiUrl returns an error instead of silently saving locally
  const blockedRes = await submitOrderRequest(payload, { apiUrl: null });
  assert.equal(blockedRes.ok, false);

  // Explicit opt-in still allows local-demo saving when requested intentionally
  const optInRes = await submitOrderRequest(payload, {
    apiUrl: null,
    allowLocalDemoFallback: true,
  });
  assert.equal(optInRes.ok, true);
  if (optInRes.ok) {
    assert.equal(optInRes.mode, 'local-demo');
    assert.equal(optInRes.order.status, 'local-demo');
  }
});

test('submitOrderRequest always posts multipart/form-data with Idempotency-Key, mockup files, and parses serverTotalUah + status', async () => {
  const payload = buildOrderSubmissionPayload({
    customer: validCustomer,
    brief: null,
    fallbackMeters: 0.5,
    fallbackItemsCount: 1,
    fallbackFilmType: 'cold-matte',
    fallbackUrgency: 'standard',
    fallbackTotalUah: 600,
    clientOrderId: 'PL-TEST01',
    idempotencyKey: 'idem-12345678',
  });

  let capturedHeader = '';
  const captured: { body: BodyInit | null | undefined } = { body: null };
  const mockPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const mockupFront = new File([mockPng], 'mockup_front.png', { type: 'image/png' });
  const mockupBack = new File([mockPng], 'mockup_back.png', { type: 'image/png' });

  const okRes = await submitOrderRequest(payload, {
    apiUrl: 'https://api.example.invalid/api/orders',
    mockupFiles: { front: mockupFront, back: mockupBack },
    fetchImpl: async (_url, init) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      capturedHeader = headers['Idempotency-Key'] ?? '';
      captured.body = init?.body;
      return new Response(
        JSON.stringify({
          ok: true,
          orderId: 'PL-SRV99',
          serverTotalUah: 740,
          status: 'SENT',
        }),
        {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    },
  });

  assert.equal(capturedHeader, 'idem-12345678');
  assert.equal(captured.body instanceof FormData, true);
  if (captured.body instanceof FormData) {
    assert.ok(typeof captured.body.get('payload') === 'string');
    assert.ok(captured.body.get('mockup_front') instanceof File);
    assert.ok(captured.body.get('mockup_back') instanceof File);
  }

  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.mode, 'api');
    assert.equal(okRes.order.id, 'PL-SRV99');
    assert.equal(okRes.order.totalUah, 740);
    assert.equal(okRes.order.serverStatus, 'SENT');
  }

  // Even without files, body must remain FormData (multipart/form-data) to satisfy /api/orders
  const noFilesCapture: { body: BodyInit | null | undefined } = { body: null };
  const errRes = await submitOrderRequest(payload, {
    apiUrl: 'https://api.example.invalid/api/orders',
    fetchImpl: async (_url, init) => {
      noFilesCapture.body = init?.body;
      return new Response(
        JSON.stringify({
          ok: false,
          error: 'Дані замовлення не пройшли перевірку.',
          fieldErrors: {
            'customer.email': 'Некоректний email.',
            prints: 'Потрібно додати хоча б один активний принт.',
          },
        }),
        { status: 400 }
      );
    },
  });

  assert.equal(noFilesCapture.body instanceof FormData, true);
  assert.equal(errRes.ok, false);
  if (!errRes.ok) {
    assert.equal(errRes.statusCode, 400);
    assert.ok(errRes.error.includes('Потрібно додати хоча б один активний принт.'));
    assert.equal(errRes.fieldErrors?.email, 'Некоректний email.');
  }
});

test('validateOrderCustomer enforces conditional delivery, payment, and terms consent rules', () => {
  const npMissing = validateOrderCustomer({
    ...validCustomer,
    deliveryMethod: 'np_branch',
    deliveryDetails: { city: '', branchOrLocker: '' },
    paymentMethod: 'full',
    termsAccepted: false,
  });
  assert.ok(npMissing.deliveryCity);
  assert.ok(npMissing.deliveryBranch);
  assert.ok(npMissing.termsAccepted);

  const lockerMissing = validateOrderCustomer({
    ...validCustomer,
    deliveryMethod: 'np_locker',
    deliveryDetails: { city: 'Київ', branchOrLocker: '' },
    paymentMethod: 'prepay',
    termsAccepted: true,
  });
  assert.equal(lockerMissing.deliveryCity, undefined);
  assert.ok(lockerMissing.deliveryBranch?.includes('поштомату'));

  const courierMissing = validateOrderCustomer({
    ...validCustomer,
    deliveryMethod: 'np_courier',
    deliveryDetails: { city: 'Львів', address: '12' },
    paymentMethod: 'cod',
    termsAccepted: true,
  });
  assert.ok(courierMissing.deliveryAddress);

  const pickupValid = validateOrderCustomer({
    ...validCustomer,
    deliveryOrCity: '',
    deliveryMethod: 'pickup',
    deliveryDetails: {},
    paymentMethod: 'prepay',
    termsAccepted: true,
  });
  assert.deepEqual(pickupValid, {});

  const badPayment = validateOrderCustomer({
    ...validCustomer,
    deliveryMethod: 'pickup',
    paymentMethod: 'crypto' as never,
    termsAccepted: true,
  });
  assert.ok(badPayment.paymentMethod);
});

test('buildOrderSubmissionPayload serializes delivery/payment fields and sanitizeStoredOrders restores them', async () => {
  const payload = buildOrderSubmissionPayload({
    customer: {
      ...validCustomer,
      deliveryOrCity: '',
      deliveryMethod: 'np_branch',
      deliveryDetails: { city: 'Дніпро', branchOrLocker: '№18' },
      paymentMethod: 'prepay',
      termsAccepted: true,
    },
    brief: null,
    fallbackMeters: 0.5,
    fallbackItemsCount: 1,
    fallbackFilmType: 'cold-matte',
    fallbackUrgency: 'standard',
    fallbackTotalUah: 700,
    clientOrderId: 'PL-DELIV01',
    idempotencyKey: 'idem-deliv-0001',
  });

  assert.equal(payload.delivery_method, 'np_branch');
  assert.deepEqual(payload.delivery_details, { city: 'Дніпро', branchOrLocker: '№18' });
  assert.equal(payload.payment_method, 'prepay');
  assert.equal(payload.terms_accepted, true);
  assert.ok(payload.customer.deliveryOrCity.includes('Дніпро'));

  let sentJson: Record<string, unknown> = {};
  const res = await submitOrderRequest(payload, {
    apiUrl: 'https://api.example.invalid/api/orders',
    fetchImpl: async (_url, init) => {
      if (init?.body instanceof FormData) {
        sentJson = JSON.parse(String(init.body.get('payload'))) as Record<string, unknown>;
      }
      return new Response(
        JSON.stringify({ ok: true, orderId: 'PL-DELIV01', serverTotalUah: 700, status: 'SENT' }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      );
    },
  });

  assert.equal(res.ok, true);
  assert.equal(sentJson.delivery_method, 'np_branch');
  assert.equal(sentJson.payment_method, 'prepay');
  assert.equal(sentJson.terms_accepted, true);

  if (res.ok) {
    const restored = sanitizeStoredOrders([res.order]);
    assert.equal(restored.length, 1);
    assert.equal(restored[0].deliveryMethod, 'np_branch');
    assert.deepEqual(restored[0].deliveryDetails, { city: 'Дніпро', branchOrLocker: '№18' });
    assert.equal(restored[0].paymentMethod, 'prepay');
  }
});

