import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendPendingOrder,
  buildPendingOrderRow,
  formatProcessingSummary,
  sanitizeSheetString,
  updateOrderStatus,
} from './sheets';
import { calculateServerPricing, validateOrderPayload } from './pricing';

function makeValidatedSample() {
  const res = validateOrderPayload({
    schemaVersion: 1,
    clientOrderId: 'PL-SHEET01',
    idempotencyKey: 'idem-sheet-01',
    createdAtIso: '2026-12-19T12:00:00.000Z',
    source: 'presslab-web',
    customer: {
      contactName: '=HYPERLINK("https://evil.test","Іван")',
      email: 'ivan@example.ua',
      phone: '+380671234567',
      deliveryOrCity: 'Львів, НП №5',
      comment: '+SUM(1,2)',
    },
    garment: {
      type: 'longsleeve',
      label: 'Лонгслів',
      blankColor: 'black',
      size: 'XL',
      sidesLabel: 'Груди',
    },
    prints: {
      front: {
        side: 'front',
        fileName: 'front.png',
        mimeType: 'image/png',
        sizeBytes: 50000,
        isVector: false,
        naturalPxW: 2000,
        naturalPxH: 2000,
        effectivePxW: 4000,
        effectivePxH: 4000,
        widthMm: 250,
        heightMm: 250,
        rotationDeg: 0,
        scale: 1,
        offsetNx: 0,
        offsetNy: 0,
        dpi: 203,
        status: 'OK',
        outOfSafeZone: false,
        knockout: { enabled: true, tolerance: 24, softness: 12, strength: 100, knockedOutPct: 38 },
        vignette: { shape: 'radial', strength: 25, feather: 40 },
        upscale: { factor: 2, sharpness: 35, engine: 'classic' },
      },
      back: null,
    },
    pricing: {
      currency: 'UAH',
      quantity: 2,
      totalUah: 1000,
    },
  });
  assert.equal(res.ok, true);
  if (!res.ok) throw new Error('Expected valid order');
  return { order: res.value, pricing: calculateServerPricing(res.value) };
}

test('sanitizeSheetString neutralizes formula prefixes safely', () => {
  assert.equal(sanitizeSheetString('=1+1'), "'=1+1");
  assert.equal(sanitizeSheetString('+380671234567'), "'+380671234567");
  assert.equal(sanitizeSheetString('@cmd'), "'@cmd");
  assert.equal(sanitizeSheetString('Київ'), 'Київ');
});

test('appendPendingOrder sends PENDING status, pricing mismatch flag, processing summary, and keeps secret out of URL', async () => {
  const { order, pricing } = makeValidatedSample();
  assert.equal(pricing.priceMismatch, true);
  assert.ok(formatProcessingSummary(order.prints.front).includes('knockout('));
  assert.ok(formatProcessingSummary(order.prints.front).includes('upscale(2x'));

  let capturedUrl = '';
  let capturedBody: Record<string, unknown> = {};
  const mockFetch: typeof fetch = async (input, init) => {
    capturedUrl = String(input);
    capturedBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  const row = buildPendingOrderRow({
    orderId: 'PL-SHEET01',
    order,
    pricing,
    frontStorageKey: 'orders/PL-SHEET01/front-front.png',
    mockupFrontFile: 'mockup_front.png',
    mockupFrontKey: 'orders/PL-SHEET01/mockup_front-mockup_front.png',
    mockupBackFile: 'mockup_back.png',
    mockupBackKey: 'orders/PL-SHEET01/mockup_back-mockup_back.png',
  });

  const res = await appendPendingOrder(
    {
      SHEETS_WEBHOOK_URL: 'https://script.google.com/macros/s/test-deploy/exec',
      SHEETS_WEBHOOK_SECRET: 'super-secret-xyz',
    },
    row,
    { fetchImpl: mockFetch }
  );

  assert.equal(res.ok, true);
  assert.equal(capturedUrl.includes('super-secret-xyz'), false);
  assert.equal(capturedBody.action, 'append_pending');
  assert.equal(capturedBody.order_id, 'PL-SHEET01');
  assert.equal(capturedBody.secret, 'super-secret-xyz');
  const sentRow = capturedBody.row as Record<string, unknown>;
  assert.equal(sentRow.status, 'PENDING');
  assert.equal(sentRow.order_id, 'PL-SHEET01');
  assert.equal(sentRow.idempotency_key, 'idem-sheet-01');
  assert.equal(sentRow.price_mismatch_flag, true);
  assert.equal(sentRow.server_total_uah, 1480);
  assert.equal(sentRow.client_total_uah, 1000);
  assert.equal(sentRow.front_storage_key, 'orders/PL-SHEET01/front-front.png');
  assert.equal(sentRow.mockup_front_file, 'mockup_front.png');
  assert.equal(sentRow.mockup_front_key, 'orders/PL-SHEET01/mockup_front-mockup_front.png');
  assert.equal(sentRow.mockup_back_file, 'mockup_back.png');
  assert.equal(sentRow.mockup_back_key, 'orders/PL-SHEET01/mockup_back-mockup_back.png');
  assert.equal(String(sentRow.contact_name).startsWith("'="), true);
  assert.equal(String(sentRow.comment).startsWith("'+"), true);
});

test('updateOrderStatus serializes all four R2 storage keys inside refs', async () => {
  let capturedBody: Record<string, unknown> = {};
  const mockFetch: typeof fetch = async (_input, init) => {
    capturedBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  const res = await updateOrderStatus(
    { SHEETS_WEBHOOK_URL: 'https://script.google.com/macros/s/test/exec' },
    'PL-KEYS1',
    'SENT',
    '',
    {
      tgMessageId: 55,
      tgDocumentIds: ['doc1', 'doc2'],
      frontStorageKey: 'orders/PL-KEYS1/front-f.png',
      backStorageKey: 'orders/PL-KEYS1/back-b.png',
      mockupFrontKey: 'orders/PL-KEYS1/mockup_front-mf.png',
      mockupBackKey: 'orders/PL-KEYS1/mockup_back-mb.png',
    },
    { fetchImpl: mockFetch }
  );

  assert.equal(res.ok, true);
  assert.equal(capturedBody.action, 'update_status');
  assert.equal(capturedBody.status, 'SENT');
  const refs = capturedBody.refs as Record<string, unknown>;
  assert.equal(refs.front_storage_key, 'orders/PL-KEYS1/front-f.png');
  assert.equal(refs.back_storage_key, 'orders/PL-KEYS1/back-b.png');
  assert.equal(refs.mockup_front_key, 'orders/PL-KEYS1/mockup_front-mf.png');
  assert.equal(refs.mockup_back_key, 'orders/PL-KEYS1/mockup_back-mb.png');
});

test('updateOrderStatus updates SENT/TG_FAILED and blocks insecure URLs or secret leakage', async () => {
  // Rejects http:// or localhost
  const badUrlRes = await updateOrderStatus(
    { SHEETS_WEBHOOK_URL: 'http://127.0.0.1:8080/hook' },
    'PL-1',
    'SENT'
  );
  assert.equal(badUrlRes.ok, false);

  // Scrubs secret from webhook error response
  const secretLeakFetch: typeof fetch = async () =>
    new Response(JSON.stringify({ ok: false, error: 'Failed with token my-secret-999' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });

  const leakRes = await updateOrderStatus(
    {
      SHEETS_WEBHOOK_URL: 'https://script.google.com/macros/s/test/exec',
      SHEETS_WEBHOOK_SECRET: 'my-secret-999',
    },
    'PL-1',
    'TG_FAILED',
    'Telegram timeout',
    { tgMessageId: 42 },
    { fetchImpl: secretLeakFetch }
  );

  assert.equal(leakRes.ok, false);
  if (!leakRes.ok) {
    assert.equal(leakRes.error.includes('my-secret-999'), false);
    assert.equal(leakRes.error.includes('[redacted]'), true);
  }
});

test('appendPendingOrder handles request timeout cleanly', async () => {
  const { order, pricing } = makeValidatedSample();
  const slowFetch: typeof fetch = async (_input, init) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        reject(new DOMException('Aborted', 'AbortError'));
      });
    });

  const res = await appendPendingOrder(
    {
      SHEETS_WEBHOOK_URL: 'https://script.google.com/macros/s/test/exec',
      SHEETS_WEBHOOK_SECRET: 'sec',
    },
    buildPendingOrderRow({ orderId: 'PL-SLOW', order, pricing }),
    { fetchImpl: slowFetch, timeoutMs: 25 }
  );

  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.ok(res.error.includes('Таймаут'));
    assert.equal(res.code, 'timeout');
  }
});

test('appendPendingOrder returns safe Apps Script error code without leaking secrets', async () => {
  const { order, pricing } = makeValidatedSample();

  const codeRes = await appendPendingOrder(
    {
      SHEETS_WEBHOOK_URL: 'https://script.google.com/macros/s/test/exec',
      SHEETS_WEBHOOK_SECRET: 'sec-value-123',
    },
    buildPendingOrderRow({ orderId: 'PL-ERR1', order, pricing }),
    {
      fetchImpl: async () =>
        new Response(JSON.stringify({ ok: false, error: 'unauthorized' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    }
  );
  assert.equal(codeRes.ok, false);
  if (!codeRes.ok) {
    assert.equal(codeRes.code, 'unauthorized');
  }

  const leakRes = await appendPendingOrder(
    {
      SHEETS_WEBHOOK_URL: 'https://script.google.com/macros/s/test/exec',
      SHEETS_WEBHOOK_SECRET: 'sec-value-123',
    },
    buildPendingOrderRow({ orderId: 'PL-ERR2', order, pricing }),
    {
      fetchImpl: async () =>
        new Response(JSON.stringify({ ok: false, error: 'sec-value-123' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    }
  );
  assert.equal(leakRes.ok, false);
  if (!leakRes.ok) {
    assert.equal(leakRes.code, 'sheets_rejected');
  }
});

test('appendPendingOrder serializes and formula-sanitizes delivery_method, delivery_details, and payment_method', async () => {
  const res = validateOrderPayload({
    schemaVersion: 1,
    clientOrderId: 'PL-SHEET-DLV',
    idempotencyKey: 'idem-sheet-dlv-01',
    createdAtIso: '2026-12-19T12:00:00.000Z',
    source: 'presslab-web',
    customer: {
      contactName: 'Ольга',
      email: 'olga@example.ua',
      phone: '+380671234567',
      deliveryOrCity: '',
      comment: '',
    },
    delivery_method: 'np_courier',
    delivery_details: {
      city: '=IMPORTXML("https://evil.test","//a")',
      address: 'вул. Хрещатик, 10',
    },
    payment_method: 'prepay',
    terms_accepted: true,
    garment: {
      type: 'tshirt',
      label: 'Футболка',
      blankColor: 'black',
      size: 'M',
    },
    prints: {
      front: {
        side: 'front',
        fileName: 'front.png',
        mimeType: 'image/png',
        sizeBytes: 12000,
        isVector: false,
        widthMm: 200,
        heightMm: 200,
        dpi: 250,
        status: 'OK',
      },
      back: null,
    },
    pricing: {
      currency: 'UAH',
      quantity: 1,
      totalUah: 600,
    },
  });
  assert.equal(res.ok, true);
  if (!res.ok) return;

  const row = buildPendingOrderRow({
    orderId: 'PL-SHEET-DLV',
    order: res.value,
    pricing: calculateServerPricing(res.value),
  });

  let capturedRow: Record<string, unknown> = {};
  const appendRes = await appendPendingOrder(
    {
      SHEETS_WEBHOOK_URL: 'https://script.google.com/macros/s/test/exec',
      SHEETS_WEBHOOK_SECRET: 'sec',
    },
    row,
    {
      fetchImpl: async (_input, init) => {
        const parsed = JSON.parse(String(init?.body)) as { row: Record<string, unknown> };
        capturedRow = parsed.row;
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      },
    }
  );

  assert.equal(appendRes.ok, true);
  assert.ok(String(capturedRow.delivery_method).includes('np_courier'));
  assert.ok(String(capturedRow.payment_method).includes('prepay'));
  assert.equal(String(capturedRow.delivery_details).startsWith("'="), true);
  assert.ok(String(capturedRow.delivery_details).includes('вул. Хрещатик, 10'));
});


