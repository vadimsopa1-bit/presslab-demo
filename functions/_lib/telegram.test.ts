import test from 'node:test';
import assert from 'node:assert/strict';
import {
  escapeHtml,
  formatOrderCardHtml,
  getPrintFileStatusBadge,
  hasRequestedEdits,
  sendOrderToTelegram,
} from './telegram';
import { calculateServerPricing, validateOrderPayload } from './pricing';

function makeOrderAndPricing(clientTotalUah = 700) {
  const res = validateOrderPayload({
    schemaVersion: 1,
    clientOrderId: 'PL-TG01',
    idempotencyKey: 'idem-tg-01',
    createdAtIso: '2026-12-19T12:00:00.000Z',
    source: 'presslab-web',
    customer: {
      contactName: '<b>Тарас</b>',
      email: 'taras@example.ua',
      phone: '+380501112233',
      deliveryOrCity: 'Одеса, НП №3',
      comment: 'Без дзвінка <script>alert(1)</script>',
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
        fileName: 'front_clean.png',
        mimeType: 'image/png',
        sizeBytes: 1000,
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
        fileName: 'back_clean.png',
        mimeType: 'image/png',
        sizeBytes: 1000,
        isVector: false,
        naturalPxW: 2000,
        naturalPxH: 2000,
        effectivePxW: 2000,
        effectivePxH: 2000,
        widthMm: 300,
        heightMm: 300,
        rotationDeg: 0,
        scale: 1,
        offsetNx: 0,
        offsetNy: 0,
        dpi: 169,
        status: 'OK',
        outOfSafeZone: false,
      },
    },
    pricing: {
      currency: 'UAH',
      quantity: 1,
      totalUah: clientTotalUah,
    },
  });
  assert.equal(res.ok, true);
  if (!res.ok) throw new Error('Expected valid order');
  return { order: res.value, pricing: calculateServerPricing(res.value) };
}

test('escapeHtml and formatOrderCardHtml escape untrusted HTML and show priceMismatch warning', () => {
  assert.equal(escapeHtml('<a href="x">&</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;');
  const { order, pricing } = makeOrderAndPricing(100);
  const html = formatOrderCardHtml({ orderId: 'PL-TG01', order, pricing });
  assert.ok(html.includes('розбіжність ціни'));
  assert.ok(html.includes('&lt;b&gt;Тарас&lt;/b&gt;'));
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.equal(html.includes('<script>'), false);
  assert.ok(html.includes('700 грн'));
});

test('sendOrderToTelegram sends text card, clean print PNGs, and separate mockups via sendDocument', async () => {
  const { order, pricing } = makeOrderAndPricing(700);
  const calls: Array<{ endpoint: string; bodyType: string; fileName?: string; text?: string }> = [];

  const mockFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    const endpoint = url.split('/').pop() ?? '';
    if (init?.body instanceof FormData) {
      const doc = init.body.get('document') as File | null;
      calls.push({ endpoint, bodyType: 'formdata', fileName: doc?.name });
      return new Response(
        JSON.stringify({ ok: true, result: { document: { file_id: `doc_${doc?.name}` } } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    const json = JSON.parse(String(init?.body)) as { text?: string };
    calls.push({ endpoint, bodyType: 'json', text: json.text });
    return new Response(JSON.stringify({ ok: true, result: { message_id: 101 } }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const res = await sendOrderToTelegram(
    { TELEGRAM_BOT_TOKEN: '123:SECRET_TOKEN', TELEGRAM_CHAT_ID: '-100555' },
    {
      orderId: 'PL-TG01',
      order,
      pricing,
      maxDocumentBytes: 1024,
      printFiles: {
        front: { bytes: pngBytes, fileName: 'front_clean.png', mimeType: 'image/png' },
        back: { bytes: pngBytes, fileName: 'back_clean.png', mimeType: 'image/png' },
      },
      mockupFiles: {
        front: { bytes: pngBytes, fileName: 'mockup_front.png', mimeType: 'image/png' },
        back: {
          bytes: new Uint8Array(2048), // exceeds mock 1024B limit -> fallback note
          fileName: 'mockup_back.png',
          mimeType: 'image/png',
          storageKey: 'orders/PL-TG01/mockup_back.png',
        },
      },
      fetchImpl: mockFetch,
    }
  );

  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.messageId, 101);
  assert.deepEqual(res.sentFiles, ['print_front', 'print_back', 'mockup_front']);
  assert.deepEqual(res.skippedFiles, ['mockup_back']);
  assert.equal(calls[0].endpoint, 'sendMessage');
  assert.equal(calls[1].endpoint, 'sendDocument');
  assert.equal(calls[1].fileName, 'front_clean.png');
  assert.equal(calls[2].endpoint, 'sendDocument');
  assert.equal(calls[2].fileName, 'back_clean.png');
  assert.equal(calls[3].endpoint, 'sendDocument');
  assert.equal(calls[3].fileName, 'mockup_front.png');
  assert.equal(calls[4].endpoint, 'sendMessage');
  assert.ok(calls[4].text?.includes('orders/PL-TG01/mockup_back.png'));
});

test('sendOrderToTelegram redacts bot token on failures and handles missing env', async () => {
  const { order, pricing } = makeOrderAndPricing(700);

  const missingEnv = await sendOrderToTelegram({}, { orderId: 'PL-1', order, pricing });
  assert.equal(missingEnv.ok, false);

  const failingFetch: typeof fetch = async () =>
    new Response(
      JSON.stringify({ ok: false, description: 'Bad token 999:TOP_SECRET_BOT_KEY' }),
      { status: 401, headers: { 'Content-Type': 'application/json' } }
    );

  const failRes = await sendOrderToTelegram(
    { TELEGRAM_BOT_TOKEN: '999:TOP_SECRET_BOT_KEY', TELEGRAM_CHAT_ID: '-1001' },
    { orderId: 'PL-1', order, pricing, fetchImpl: failingFetch }
  );

  assert.equal(failRes.ok, false);
  if (!failRes.ok) {
    assert.equal(failRes.error.includes('TOP_SECRET_BOT_KEY'), false);
    assert.equal(failRes.error.includes('[redacted]'), true);
  }
});

test('sendOrderToTelegram invokes globalThis.fetch with correct this binding when fetchImpl is omitted', async () => {
  const { order, pricing } = makeOrderAndPricing(700);
  const originalFetch = globalThis.fetch;
  let calls = 0;

  globalThis.fetch = async function (this: unknown) {
    if (this !== globalThis) {
      throw new TypeError('Illegal invocation: function called with incorrect this reference.');
    }
    calls += 1;
    return new Response(JSON.stringify({ ok: true, result: { message_id: 77 } }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } as typeof fetch;

  try {
    const res = await sendOrderToTelegram(
      { TELEGRAM_BOT_TOKEN: '123:test', TELEGRAM_CHAT_ID: '-1001' },
      { orderId: 'PL-BIND1', order, pricing }
    );
    assert.equal(res.ok, true);
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('hasRequestedEdits and Telegram captions distinguish [EDITED PNG] from [RAW / НЕ ОБРОБЛЕНО]', async () => {
  const { order, pricing } = makeOrderAndPricing(700);
  const baseFront = order.prints.front!;

  const editedOrder = {
    ...order,
    prints: {
      front: {
        ...baseFront,
        fileName: 'hero_edited.png',
        knockout: { enabled: true, tolerance: 24, softness: 12, strength: 100, knockedOutPct: 35 },
        processed: true,
      },
      back: null,
    },
  };
  assert.equal(hasRequestedEdits(editedOrder.prints.front), true);
  assert.equal(getPrintFileStatusBadge(editedOrder.prints.front), 'EDITED');

  const rawEditedOrder = {
    ...order,
    prints: {
      front: {
        ...baseFront,
        fileName: 'hero.png',
        knockout: { enabled: true, tolerance: 24, softness: 12, strength: 100, knockedOutPct: 0 },
        processed: false,
      },
      back: null,
    },
  };
  assert.equal(getPrintFileStatusBadge(rawEditedOrder.prints.front), 'RAW_UNPROCESSED');

  assert.ok(
    formatOrderCardHtml({ orderId: 'PL-ED1', order: editedOrder, pricing }).includes('[EDITED PNG]')
  );
  assert.ok(
    formatOrderCardHtml({ orderId: 'PL-RAW1', order: rawEditedOrder, pricing }).includes(
      '[RAW / НЕ ОБРОБЛЕНО]'
    )
  );

  const captions: string[] = [];
  const mockFetch: typeof fetch = async (_url, init) => {
    if (init?.body instanceof FormData) {
      captions.push(String(init.body.get('caption') ?? ''));
    }
    return new Response(
      JSON.stringify({ ok: true, result: { message_id: 10, document: { file_id: 'doc-x' } } }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };

  await sendOrderToTelegram(
    { TELEGRAM_BOT_TOKEN: '123:test', TELEGRAM_CHAT_ID: '-1001' },
    {
      orderId: 'PL-ED1',
      order: editedOrder,
      pricing,
      printFiles: {
        front: {
          bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
          fileName: 'hero_edited.png',
          mimeType: 'image/png',
        },
      },
      fetchImpl: mockFetch,
    }
  );
  assert.ok(captions[0]?.includes('[EDITED PNG]'));

  captions.length = 0;
  await sendOrderToTelegram(
    { TELEGRAM_BOT_TOKEN: '123:test', TELEGRAM_CHAT_ID: '-1001' },
    {
      orderId: 'PL-RAW1',
      order: rawEditedOrder,
      pricing,
      printFiles: {
        front: {
          bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
          fileName: 'hero.png',
          mimeType: 'image/png',
        },
      },
      fetchImpl: mockFetch,
    }
  );
  assert.ok(captions[0]?.includes('[RAW / НЕ ОБРОБЛЕНО]'));
});

test('formatOrderCardHtml displays escaped delivery details, pickup address, and 50% prepay amount', () => {
  const { order, pricing } = makeOrderAndPricing(700);

  const npHtml = formatOrderCardHtml({
    orderId: 'PL-DLV1',
    order: {
      ...order,
      delivery_method: 'np_branch',
      delivery_details: { city: 'Харків <script>', branchOrLocker: '№24' },
      payment_method: 'prepay',
    },
    pricing,
  });
  assert.ok(npHtml.includes('Доставка:'));
  assert.ok(npHtml.includes('Нова пошта — відділення'));
  assert.ok(npHtml.includes('Адреса / відділення:'));
  assert.ok(npHtml.includes('Харків &lt;script&gt;, №24'));
  assert.equal(npHtml.includes('<script>'), false);
  assert.ok(npHtml.includes('Оплата:'));
  assert.ok(npHtml.includes('Передплата 50% (350 грн)'));

  const pickupHtml = formatOrderCardHtml({
    orderId: 'PL-DLV2',
    order: {
      ...order,
      delivery_method: 'pickup',
      delivery_details: {},
      payment_method: 'cod',
    },
    pricing,
  });
  assert.ok(pickupHtml.includes('Самовивіз (Київ, вул. Січових Стрільців, 42)'));
  assert.equal(pickupHtml.includes('Адреса / відділення:'), false);
  assert.ok(pickupHtml.includes('Накладений платіж (післяплата)'));
});



