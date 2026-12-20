import test from 'node:test';
import assert from 'node:assert/strict';
import { handleOrderRequest } from './orders';
import type { Env, KVNamespaceLike, R2BucketLike } from '../_lib/types';

const SAMPLE_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

function makeMemoryKv(): KVNamespaceLike {
  const store = new Map<string, string>();
  return {
    async get(key: string, type?: 'text' | 'json' | 'arrayBuffer') {
      const val = store.get(key) ?? null;
      if (val === null) return null;
      if (type === 'json') return JSON.parse(val);
      return val as never;
    },
    async put(key: string, value: unknown) {
      store.set(key, String(value));
    },
    async delete(key: string) {
      store.delete(key);
    },
  };
}

function makeOrderForm(clientTotalUah = 700, includeMockup = true): FormData {
  const fd = new FormData();
  fd.append(
    'payload',
    JSON.stringify({
      schemaVersion: 1,
      clientOrderId: 'PL-CLIENT1',
      idempotencyKey: 'idem-form-12345',
      createdAtIso: '2026-12-19T12:00:00.000Z',
      source: 'presslab-web',
      customer: {
        contactName: 'Марія',
        email: 'maria@example.ua',
        phone: '+380671234567',
        deliveryOrCity: 'Київ, НП №1',
        comment: 'Тест',
      },
      garment: {
        type: 'tshirt',
        label: 'Футболка',
        blankColor: 'black',
        blankColorLabel: 'Чорний',
        size: 'M',
        sidesLabel: 'Перед + Спина',
      },
      prints: {
        front: {
          side: 'front',
          fileName: 'front.png',
          mimeType: 'image/png',
          sizeBytes: SAMPLE_PNG.byteLength,
          isVector: false,
          naturalPxW: 2000,
          naturalPxH: 2000,
          effectivePxW: 2000,
          effectivePxH: 2000,
          widthMm: 220,
          heightMm: 220,
          rotationDeg: 0,
          scale: 1,
          offsetNx: 0,
          offsetNy: 0,
          dpi: 230,
          status: 'OK',
          outOfSafeZone: false,
        },
        back: {
          side: 'back',
          fileName: 'back.png',
          mimeType: 'image/png',
          sizeBytes: SAMPLE_PNG.byteLength,
          isVector: false,
          naturalPxW: 2000,
          naturalPxH: 2000,
          effectivePxW: 2000,
          effectivePxH: 2000,
          widthMm: 280,
          heightMm: 280,
          rotationDeg: 0,
          scale: 1,
          offsetNx: 0,
          offsetNy: 0,
          dpi: 181,
          status: 'OK',
          outOfSafeZone: false,
        },
      },
      pricing: {
        currency: 'UAH',
        quantity: 1,
        totalUah: clientTotalUah,
      },
    })
  );
  fd.append('artwork_front', new File([SAMPLE_PNG], 'front.png', { type: 'image/png' }));
  fd.append('artwork_back', new File([SAMPLE_PNG], 'back.png', { type: 'image/png' }));
  if (includeMockup) {
    fd.append('mockup_front', new File([SAMPLE_PNG], 'mockup_front.png', { type: 'image/png' }));
    fd.append('mockup_back', new File([SAMPLE_PNG], 'mockup_back.png', { type: 'image/png' }));
  }
  return fd;
}

test('POST /api/orders executes full pipeline in order and deduplicates by Idempotency-Key', async () => {
  const sequence: string[] = [];
  const storedKeys: string[] = [];
  let pendingRowSent: Record<string, unknown> = {};
  let updateRefsSent: Record<string, unknown> = {};

  const mockBucket: R2BucketLike = {
    async put(key) {
      sequence.push(`r2:${key.split('/').pop()}`);
      storedKeys.push(key);
      return { key, size: SAMPLE_PNG.byteLength };
    },
  };

  const env: Env = {
    ALLOWED_ORIGIN: 'https://presslab.ua',
    TELEGRAM_BOT_TOKEN: '123:TEST_TOKEN',
    TELEGRAM_CHAT_ID: '-100123',
    SHEETS_WEBHOOK_URL: 'https://script.google.com/macros/s/demo/exec',
    SHEETS_WEBHOOK_SECRET: 'sheet-secret',
    ORDERS_KV: makeMemoryKv(),
    ARTWORKS_BUCKET: mockBucket,
  };

  const mockFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    if (url.includes('script.google.com')) {
      const body = JSON.parse(String(init?.body)) as {
        action?: string;
        status?: string;
        row?: Record<string, unknown>;
        refs?: Record<string, unknown>;
      };
      if (body.action === 'append_pending' && body.row) {
        pendingRowSent = body.row;
      }
      if (body.action === 'update_status' && body.refs) {
        updateRefsSent = body.refs;
      }
      sequence.push(`sheets:${body.action}${body.status ? `:${body.status}` : ''}`);
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.includes('api.telegram.org')) {
      const endpoint = url.split('/').pop() ?? '';
      if (init?.body instanceof FormData) {
        const doc = init.body.get('document') as File;
        sequence.push(`tg:${endpoint}:${doc.name}`);
        return new Response(
          JSON.stringify({ ok: true, result: { document: { file_id: `id_${doc.name}` } } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      sequence.push(`tg:${endpoint}`);
      return new Response(JSON.stringify({ ok: true, result: { message_id: 77 } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    throw new Error(`Unexpected fetch URL: ${url}`);
  };

  const req1 = new Request('https://presslab.ua/api/orders', {
    method: 'POST',
    headers: {
      Origin: 'https://presslab.ua',
      'Idempotency-Key': 'idem-unique-0001',
      'CF-Connecting-IP': '203.0.113.10',
    },
    body: makeOrderForm(100), // tampered client price; server must compute 700
  });

  const res1 = await handleOrderRequest(req1, env, { fetchImpl: mockFetch });
  assert.equal(res1.status, 201);
  assert.equal(res1.headers.get('Access-Control-Allow-Origin'), 'https://presslab.ua');
  const data1 = (await res1.json()) as {
    ok: boolean;
    orderId: string;
    serverTotalUah: number;
    status: string;
  };
  assert.equal(data1.ok, true);
  assert.equal(data1.serverTotalUah, 700);
  assert.equal(data1.status, 'SENT');
  assert.ok(data1.orderId.startsWith('PL-'));
  assert.equal(storedKeys.length, 4);

  // Verify strict execution order: PENDING -> R2 -> TG -> update SENT
  assert.equal(sequence[0], 'sheets:append_pending');
  assert.equal(pendingRowSent.mockup_front_file, 'mockup_front.png');
  assert.equal(pendingRowSent.mockup_back_file, 'mockup_back.png');
  assert.ok(sequence[1].startsWith('r2:'));
  assert.ok(sequence.includes('tg:sendMessage'));
  assert.ok(sequence.includes('tg:sendDocument:front.png'));
  assert.ok(sequence.includes('tg:sendDocument:back.png'));
  assert.ok(sequence.includes('tg:sendDocument:mockup_front.png'));
  assert.ok(sequence.includes('tg:sendDocument:mockup_back.png'));
  assert.equal(sequence[sequence.length - 1], 'sheets:update_status:SENT');

  // Verify all 4 R2 keys were persisted into Sheets update_status refs
  assert.equal(updateRefsSent.front_storage_key, `orders/${data1.orderId}/front-front.png`);
  assert.equal(updateRefsSent.back_storage_key, `orders/${data1.orderId}/back-back.png`);
  assert.equal(
    updateRefsSent.mockup_front_key,
    `orders/${data1.orderId}/mockup_front-mockup_front.png`
  );
  assert.equal(
    updateRefsSent.mockup_back_key,
    `orders/${data1.orderId}/mockup_back-mockup_back.png`
  );

  // Replay with same Idempotency-Key -> no extra Sheets/R2/TG calls
  const countBeforeReplay = sequence.length;
  const req2 = new Request('https://presslab.ua/api/orders', {
    method: 'POST',
    headers: {
      Origin: 'https://presslab.ua',
      'Idempotency-Key': 'idem-unique-0001',
      'CF-Connecting-IP': '203.0.113.10',
    },
    body: makeOrderForm(700),
  });

  const res2 = await handleOrderRequest(req2, env, { fetchImpl: mockFetch });
  assert.equal(res2.status, 200);
  const data2 = (await res2.json()) as { orderId: string; status: string; deduplicated?: boolean };
  assert.equal(data2.orderId, data1.orderId);
  assert.equal(data2.status, 'SENT');
  assert.equal(data2.deduplicated, true);
  assert.equal(sequence.length, countBeforeReplay);
});

test('POST /api/orders marks TG_FAILED when Telegram fails after Sheets PENDING', async () => {
  const actions: string[] = [];
  const env: Env = {
    ALLOWED_ORIGIN: 'https://presslab.ua',
    TELEGRAM_BOT_TOKEN: '123:TEST_TOKEN',
    TELEGRAM_CHAT_ID: '-100123',
    SHEETS_WEBHOOK_URL: 'https://script.google.com/macros/s/demo/exec',
    ORDERS_KV: makeMemoryKv(),
  };

  const mockFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    if (url.includes('script.google.com')) {
      const body = JSON.parse(String(init?.body)) as { action?: string; status?: string };
      actions.push(`${body.action}:${body.status ?? 'PENDING'}`);
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ ok: false, description: 'Chat not found' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  const req = new Request('https://presslab.ua/api/orders', {
    method: 'POST',
    headers: {
      Origin: 'https://presslab.ua',
      'Idempotency-Key': 'idem-tg-fail-0001',
      'CF-Connecting-IP': '203.0.113.20',
    },
    body: makeOrderForm(700, false),
  });

  const res = await handleOrderRequest(req, env, { fetchImpl: mockFetch });
  assert.equal(res.status, 201);
  const json = (await res.json()) as { ok: boolean; status: string };
  assert.equal(json.ok, true);
  assert.equal(json.status, 'TG_FAILED');
  assert.deepEqual(actions, ['append_pending:PENDING', 'update_status:TG_FAILED']);
});

test('POST /api/orders enforces method, Origin, Content-Type, file signatures, and rate limit', async () => {
  const env: Env = {
    ALLOWED_ORIGIN: 'https://presslab.ua',
    ORDERS_KV: makeMemoryKv(),
  };

  // GET -> 405
  const rGet = await handleOrderRequest(
    new Request('https://presslab.ua/api/orders', { method: 'GET' }),
    env
  );
  assert.equal(rGet.status, 405);

  // Wrong Origin -> 403
  const rOrigin = await handleOrderRequest(
    new Request('https://presslab.ua/api/orders', {
      method: 'POST',
      headers: { Origin: 'https://evil.example', 'Idempotency-Key': 'idem-bad-0001' },
    }),
    env
  );
  assert.equal(rOrigin.status, 403);

  // Wrong Content-Type -> 415
  const rJson = await handleOrderRequest(
    new Request('https://presslab.ua/api/orders', {
      method: 'POST',
      headers: {
        Origin: 'https://presslab.ua',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'idem-bad-0002',
      },
      body: '{}',
    }),
    env
  );
  assert.equal(rJson.status, 415);

  // Fake PNG bytes -> 400
  const badForm = makeOrderForm(700, false);
  badForm.set(
    'artwork_front',
    new File([new TextEncoder().encode('<script>alert(1)</script>')], 'fake.png', {
      type: 'image/png',
    })
  );
  const rBadFile = await handleOrderRequest(
    new Request('https://presslab.ua/api/orders', {
      method: 'POST',
      headers: {
        Origin: 'https://presslab.ua',
        'Idempotency-Key': 'idem-bad-0003',
        'CF-Connecting-IP': '198.51.100.5',
      },
      body: badForm,
    }),
    env
  );
  assert.equal(rBadFile.status, 400);

  // Rate limit exceeded -> 429
  const rRl1 = await handleOrderRequest(
    new Request('https://presslab.ua/api/orders', {
      method: 'POST',
      headers: { Origin: 'https://presslab.ua', 'CF-Connecting-IP': '198.51.100.9' },
    }),
    env,
    { rateLimitMax: 1 }
  );
  assert.equal(rRl1.status, 415);

  const rRl2 = await handleOrderRequest(
    new Request('https://presslab.ua/api/orders', {
      method: 'POST',
      headers: { Origin: 'https://presslab.ua', 'CF-Connecting-IP': '198.51.100.9' },
    }),
    env,
    { rateLimitMax: 1 }
  );
  assert.equal(rRl2.status, 429);
});

test('POST /api/orders returns 409 for IN_PROGRESS lock and releases lock on Sheets PENDING failure', async () => {
  const kv = makeMemoryKv();
  await kv.put(
    'idem:idem-inflight-01',
    JSON.stringify({ state: 'IN_PROGRESS', orderId: 'PL-BUSY', createdAtIso: new Date().toISOString() })
  );

  const env: Env = {
    ALLOWED_ORIGIN: 'https://presslab.ua',
    SHEETS_WEBHOOK_URL: 'https://script.google.com/macros/s/demo/exec',
    TELEGRAM_BOT_TOKEN: '123:TEST_TOKEN',
    TELEGRAM_CHAT_ID: '-100123',
    ORDERS_KV: kv,
  };

  const rConflict = await handleOrderRequest(
    new Request('https://presslab.ua/api/orders', {
      method: 'POST',
      headers: {
        Origin: 'https://presslab.ua',
        'Idempotency-Key': 'idem-inflight-01',
        'CF-Connecting-IP': '198.51.100.30',
      },
      body: makeOrderForm(700, false),
    }),
    env
  );
  assert.equal(rConflict.status, 409);

  // First attempt fails at Sheets PENDING -> lock must be released so retry succeeds
  let attempt = 0;
  const flakyFetch: typeof fetch = async (input) => {
    const url = String(input);
    if (url.includes('script.google.com')) {
      attempt += 1;
      if (attempt === 1) {
        return new Response('boom', { status: 500 });
      }
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ ok: true, result: { message_id: 90 } }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  const firstFail = await handleOrderRequest(
    new Request('https://presslab.ua/api/orders', {
      method: 'POST',
      headers: {
        Origin: 'https://presslab.ua',
        'Idempotency-Key': 'idem-retry-0001',
        'CF-Connecting-IP': '198.51.100.31',
      },
      body: makeOrderForm(700, false),
    }),
    env,
    { fetchImpl: flakyFetch }
  );
  assert.equal(firstFail.status, 502);

  const retryOk = await handleOrderRequest(
    new Request('https://presslab.ua/api/orders', {
      method: 'POST',
      headers: {
        Origin: 'https://presslab.ua',
        'Idempotency-Key': 'idem-retry-0001',
        'CF-Connecting-IP': '198.51.100.31',
      },
      body: makeOrderForm(700, false),
    }),
    env,
    { fetchImpl: flakyFetch }
  );
  assert.equal(retryOk.status, 201);
  const retryJson = (await retryOk.json()) as { ok: boolean; status: string };
  assert.equal(retryJson.ok, true);
  assert.equal(retryJson.status, 'SENT');
});

test('POST /api/orders rejects JPEG when processed artwork requires alpha transparency', async () => {
  const env: Env = {
    ALLOWED_ORIGIN: 'https://presslab.ua',
    SHEETS_WEBHOOK_URL: 'https://script.google.com/macros/s/demo/exec',
    TELEGRAM_BOT_TOKEN: '123:bot',
    TELEGRAM_CHAT_ID: '-100999',
  };

  const form = new FormData();
  form.append(
    'payload',
    JSON.stringify({
      schemaVersion: 1,
      clientOrderId: 'PL-ALPHA1',
      idempotencyKey: 'idem-alpha-check-01',
      createdAtIso: '2026-12-19T12:00:00.000Z',
      source: 'presslab-web',
      customer: {
        contactName: 'Марія',
        email: 'maria@example.ua',
        phone: '+380671112233',
        deliveryOrCity: 'Київ',
        comment: '',
      },
      garment: {
        type: 'tshirt',
        blankColor: 'black',
        size: 'M',
      },
      prints: {
        front: {
          side: 'front',
          fileName: 'photo_edited.jpg',
          mimeType: 'image/jpeg',
          sizeBytes: 16,
          isVector: false,
          widthMm: 220,
          heightMm: 260,
          dpi: 250,
          status: 'OK',
          knockout: {
            enabled: true,
            tolerance: 24,
            softness: 12,
            strength: 100,
            knockedOutPct: 30,
          },
          processed: true,
        },
        back: null,
      },
      pricing: { currency: 'UAH', quantity: 1, totalUah: 600 },
    })
  );

  // Valid JPEG magic bytes (FF D8 FF E0)
  const jpegBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
  form.append('artwork_front', new File([jpegBytes], 'photo_edited.jpg', { type: 'image/jpeg' }));

  const res = await handleOrderRequest(
    new Request('https://presslab.ua/api/orders', {
      method: 'POST',
      headers: {
        Origin: 'https://presslab.ua',
        'Idempotency-Key': 'idem-alpha-check-01',
        'CF-Connecting-IP': '198.51.100.77',
      },
      body: form,
    }),
    env
  );

  assert.equal(res.status, 400);
  const body = (await res.json()) as { ok: boolean; code?: string };
  assert.equal(body.ok, false);
  assert.equal(body.code, 'processed_requires_alpha');
});

test('POST /api/orders rejects invalid delivery_method, missing np_branch details, and terms_accepted: false', async () => {
  const env: Env = {
    ALLOWED_ORIGIN: 'https://presslab.ua',
    SHEETS_WEBHOOK_URL: 'https://script.google.com/macros/s/demo/exec',
    TELEGRAM_BOT_TOKEN: '123:bot',
    TELEGRAM_CHAT_ID: '-100999',
  };

  const makeCustomForm = (extra: Record<string, unknown>): FormData => {
    const fd = makeOrderForm(700, false);
    const rawPayload = JSON.parse(String(fd.get('payload'))) as Record<string, unknown>;
    fd.set('payload', JSON.stringify({ ...rawPayload, ...extra }));
    return fd;
  };

  const badMethodRes = await handleOrderRequest(
    new Request('https://presslab.ua/api/orders', {
      method: 'POST',
      headers: {
        Origin: 'https://presslab.ua',
        'Idempotency-Key': 'idem-dlv-bad-method',
        'CF-Connecting-IP': '198.51.100.81',
      },
      body: makeCustomForm({ delivery_method: 'drone_drop' }),
    }),
    env
  );
  assert.equal(badMethodRes.status, 400);
  const badMethodBody = (await badMethodRes.json()) as { fieldErrors?: Record<string, string> };
  assert.ok(badMethodBody.fieldErrors?.delivery_method);

  const missingBranchRes = await handleOrderRequest(
    new Request('https://presslab.ua/api/orders', {
      method: 'POST',
      headers: {
        Origin: 'https://presslab.ua',
        'Idempotency-Key': 'idem-dlv-no-branch',
        'CF-Connecting-IP': '198.51.100.82',
      },
      body: makeCustomForm({
        delivery_method: 'np_branch',
        delivery_details: { city: 'Київ', branchOrLocker: '' },
        payment_method: 'prepay',
        terms_accepted: false,
      }),
    }),
    env
  );
  assert.equal(missingBranchRes.status, 400);
  const missingBranchBody = (await missingBranchRes.json()) as {
    fieldErrors?: Record<string, string>;
  };
  assert.ok(missingBranchBody.fieldErrors?.['delivery_details.branchOrLocker']);
  assert.ok(missingBranchBody.fieldErrors?.terms_accepted);
});


