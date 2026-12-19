import {
  MAX_ARTWORK_FILE_BYTES,
  sanitizeOrderId,
  verifyArtworkBytes,
} from '../_lib/files';
import { calculateServerPricing, validateOrderPayload } from '../_lib/pricing';
import {
  appendPendingOrder,
  buildPendingOrderRow,
  updateOrderStatus,
  type SheetsRequestOptions,
} from '../_lib/sheets';
import {
  hasRequestedEdits,
  sendOrderToTelegram,
  type TelegramUploadFile,
} from '../_lib/telegram';
import type {
  Env,
  GarmentSide,
  OrderStatus,
  VerifiedFileInfo,
} from '../_lib/types';

const RATE_LIMIT_WINDOW_SEC = 60;
const RATE_LIMIT_MAX_REQUESTS = 10;
const IDEMPOTENCY_LOCK_TTL_SEC = 120;
const IDEMPOTENCY_COMPLETED_TTL_SEC = 86_400; // 24 hours
const MAX_REQUEST_CONTENT_LENGTH = 60 * 1024 * 1024; // 60 MB ceiling for multipart body
const MAX_MEMORY_CACHE_ENTRIES = 500;
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;

interface IdempotencyRecord {
  state: 'IN_PROGRESS' | 'COMPLETED';
  orderId?: string;
  serverTotalUah?: number;
  status?: Exclude<OrderStatus, 'PENDING'>;
  createdAtIso: string;
}

interface VerifiedUploadEntry {
  kind: 'artwork' | 'mockup';
  side: GarmentSide;
  bytes: Uint8Array;
  info: VerifiedFileInfo;
}

// Bounded per-isolate fallbacks when ORDERS_KV is not bound
const memoryRateLimits = new Map<string, { count: number; resetAt: number }>();
const memoryIdempotency = new Map<string, { record: IdempotencyRecord; expiresAt: number }>();

export interface OrderHandlerDeps {
  fetchImpl?: typeof fetch;
  now?: () => number;
  rateLimitMax?: number;
  rateLimitWindowSec?: number;
  sheetsOptions?: SheetsRequestOptions;
}

export interface PagesFunctionContext {
  request: Request;
  env: Env;
}

function pruneMapIfNeeded<K, V>(map: Map<K, V>, maxEntries = MAX_MEMORY_CACHE_ENTRIES): void {
  if (map.size <= maxEntries) return;
  const overflow = map.size - maxEntries;
  let removed = 0;
  for (const key of map.keys()) {
    map.delete(key);
    removed += 1;
    if (removed >= overflow) break;
  }
}

function parseAllowedOrigins(raw: string | undefined): string[] {
  if (!raw || typeof raw !== 'string') return [];
  const result: string[] = [];
  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    try {
      const origin = new URL(trimmed).origin;
      if (origin && origin !== 'null') result.push(origin);
    } catch {
      // Ignore malformed origin entries
    }
  }
  return result;
}

function checkOrigin(request: Request, env: Env): { allowed: boolean; corsOrigin: string | null } {
  const originHeader = request.headers.get('Origin')?.trim() ?? '';
  const allowedList = parseAllowedOrigins(env.ALLOWED_ORIGIN);

  if (!originHeader) {
    // Non-browser or same-origin callers without an Origin header
    return { allowed: true, corsOrigin: null };
  }

  let normalizedOrigin: string;
  try {
    normalizedOrigin = new URL(originHeader).origin;
  } catch {
    return { allowed: false, corsOrigin: null };
  }

  if (allowedList.length > 0) {
    if (allowedList.includes(normalizedOrigin)) {
      return { allowed: true, corsOrigin: normalizedOrigin };
    }
    return { allowed: false, corsOrigin: null };
  }

  // Fallback when ALLOWED_ORIGIN is unset: allow same-origin only (no wildcard CORS)
  try {
    const requestOrigin = new URL(request.url).origin;
    if (normalizedOrigin === requestOrigin) {
      return { allowed: true, corsOrigin: normalizedOrigin };
    }
  } catch {
    // Fall through to reject
  }

  return { allowed: false, corsOrigin: null };
}

function buildSecurityHeaders(corsOrigin: string | null, extra?: Record<string, string>): Headers {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    Vary: 'Origin',
    ...extra,
  });

  if (corsOrigin) {
    headers.set('Access-Control-Allow-Origin', corsOrigin);
    headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
    headers.set('Access-Control-Allow-Headers', 'Content-Type, Idempotency-Key');
    headers.set('Access-Control-Max-Age', '600');
  }

  return headers;
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  corsOrigin: string | null,
  extraHeaders?: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: buildSecurityHeaders(corsOrigin, extraHeaders),
  });
}

function getClientIp(request: Request): string {
  const cfIp = request.headers.get('CF-Connecting-IP')?.trim();
  if (cfIp) return cfIp.slice(0, 64);

  const forwarded = request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim();
  if (forwarded) return forwarded.slice(0, 64);

  return 'unknown';
}

async function checkRateLimit(
  request: Request,
  env: Env,
  deps?: OrderHandlerDeps
): Promise<{ allowed: boolean; retryAfterSec: number }> {
  const ip = getClientIp(request);
  const windowSec = deps?.rateLimitWindowSec ?? RATE_LIMIT_WINDOW_SEC;
  const maxRequests = deps?.rateLimitMax ?? RATE_LIMIT_MAX_REQUESTS;
  const nowMs = deps?.now ? deps.now() : Date.now();
  const windowBucket = Math.floor(nowMs / (windowSec * 1000));
  const key = `rl:${ip}:${windowBucket}`;
  const retryAfterSec = Math.max(1, windowSec - Math.floor((nowMs / 1000) % windowSec));

  if (env.ORDERS_KV) {
    try {
      const existing = await env.ORDERS_KV.get(key, 'text');
      const count = existing ? Number.parseInt(existing, 10) : 0;
      const safeCount = Number.isFinite(count) && count > 0 ? count : 0;
      if (safeCount >= maxRequests) {
        return { allowed: false, retryAfterSec };
      }
      await env.ORDERS_KV.put(key, String(safeCount + 1), {
        expirationTtl: windowSec + 10,
      });
      return { allowed: true, retryAfterSec };
    } catch {
      // Fall through to in-memory fallback if KV temporarily errors
    }
  }

  const current = memoryRateLimits.get(key);
  if (current && current.resetAt > nowMs) {
    if (current.count >= maxRequests) {
      return { allowed: false, retryAfterSec };
    }
    current.count += 1;
    return { allowed: true, retryAfterSec };
  }

  // Sweep expired buckets opportunistically
  for (const [entryKey, entry] of memoryRateLimits.entries()) {
    if (entry.resetAt <= nowMs) memoryRateLimits.delete(entryKey);
  }
  pruneMapIfNeeded(memoryRateLimits);
  memoryRateLimits.set(key, { count: 1, resetAt: nowMs + windowSec * 1000 });
  return { allowed: true, retryAfterSec };
}

async function readIdempotencyRecord(
  env: Env,
  idemKey: string,
  nowMs: number
): Promise<IdempotencyRecord | null> {
  const kvKey = `idem:${idemKey}`;
  if (env.ORDERS_KV) {
    try {
      const rec = await env.ORDERS_KV.get<IdempotencyRecord>(kvKey, 'json');
      if (rec && (rec.state === 'IN_PROGRESS' || rec.state === 'COMPLETED')) {
        return rec;
      }
    } catch {
      // Fall through to in-memory cache
    }
  }

  const cached = memoryIdempotency.get(kvKey);
  if (!cached) return null;
  if (cached.expiresAt <= nowMs) {
    memoryIdempotency.delete(kvKey);
    return null;
  }
  return cached.record;
}

async function writeIdempotencyRecord(
  env: Env,
  idemKey: string,
  record: IdempotencyRecord,
  ttlSec: number,
  nowMs: number
): Promise<void> {
  const kvKey = `idem:${idemKey}`;
  if (env.ORDERS_KV) {
    try {
      await env.ORDERS_KV.put(kvKey, JSON.stringify(record), {
        expirationTtl: ttlSec,
      });
    } catch {
      // Keep in-memory copy as fallback
    }
  }
  pruneMapIfNeeded(memoryIdempotency);
  memoryIdempotency.set(kvKey, { record, expiresAt: nowMs + ttlSec * 1000 });
}

async function deleteIdempotencyRecord(env: Env, idemKey: string): Promise<void> {
  const kvKey = `idem:${idemKey}`;
  memoryIdempotency.delete(kvKey);
  if (env.ORDERS_KV) {
    try {
      await env.ORDERS_KV.delete(kvKey);
    } catch {
      // Non-fatal cleanup
    }
  }
}

function generateServerOrderId(): string {
  const rand = crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase();
  return `PL-${rand}`;
}

function buildContentDisposition(safeName: string): string {
  const asciiFallback = safeName.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_') || 'artwork';
  if (asciiFallback === safeName) {
    return `attachment; filename="${asciiFallback}"`;
  }
  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(safeName)}`;
}

async function storeVerifiedFileInR2(
  env: Env,
  orderId: string,
  entry: VerifiedUploadEntry
): Promise<{ ok: true; key: string | null } | { ok: false; error: string }> {
  const bucket = env.ARTWORKS_BUCKET;
  if (!bucket) {
    return { ok: true, key: null };
  }

  const safeOrderId = sanitizeOrderId(orderId);
  const prefix = entry.kind === 'mockup' ? `mockup_${entry.side}` : entry.side;
  const key = `orders/${safeOrderId}/${prefix}-${entry.info.safeName}`;

  try {
    await bucket.put(key, entry.bytes, {
      httpMetadata: {
        contentType: entry.info.mimeType,
        contentDisposition: buildContentDisposition(entry.info.safeName),
        cacheControl: 'private, max-age=31536000, immutable',
      },
      customMetadata: {
        orderId: safeOrderId,
        kind: entry.kind,
        side: entry.side,
        originalName: entry.info.safeName,
        verifiedMime: entry.info.mimeType,
        sizeBytes: String(entry.info.sizeBytes),
        sha256: entry.info.sha256,
        nosniff: 'true',
      },
    });
    return { ok: true, key };
  } catch {
    return { ok: false, error: `Не вдалося зберегти файл (${prefix}) у сховищі R2.` };
  }
}

function extractFileField(formData: FormData, fieldName: string): File | null {
  const entry = formData.get(fieldName);
  if (!entry || typeof entry === 'string') return null;
  if (typeof entry.arrayBuffer !== 'function') return null;
  return entry as File;
}

/**
 * Core handler for POST /api/orders.
 * Exported directly so unit tests can invoke it with mocked Env and fetch.
 */
export async function handleOrderRequest(
  request: Request,
  env: Env,
  deps?: OrderHandlerDeps
): Promise<Response> {
  const originCheck = checkOrigin(request, env);

  if (request.method === 'OPTIONS') {
    if (!originCheck.allowed) {
      return jsonResponse({ ok: false, error: 'Недозволений Origin.' }, 403, null);
    }
    return new Response(null, {
      status: 204,
      headers: buildSecurityHeaders(originCheck.corsOrigin),
    });
  }

  if (request.method !== 'POST') {
    return jsonResponse(
      { ok: false, error: 'Метод не підтримується. Використовуйте POST.' },
      405,
      originCheck.corsOrigin,
      { Allow: 'POST, OPTIONS' }
    );
  }

  if (!originCheck.allowed) {
    return jsonResponse({ ok: false, error: 'Недозволений Origin.' }, 403, null);
  }

  const rateLimit = await checkRateLimit(request, env, deps);
  if (!rateLimit.allowed) {
    return jsonResponse(
      { ok: false, error: 'Забагато запитів. Спробуйте трохи пізніше.' },
      429,
      originCheck.corsOrigin,
      { 'Retry-After': String(rateLimit.retryAfterSec) }
    );
  }

  const contentType = request.headers.get('Content-Type') ?? '';
  if (!contentType.toLowerCase().includes('multipart/form-data')) {
    return jsonResponse(
      { ok: false, error: 'Очікується multipart/form-data запит.' },
      415,
      originCheck.corsOrigin
    );
  }

  const contentLengthRaw = request.headers.get('Content-Length');
  if (contentLengthRaw) {
    const contentLength = Number.parseInt(contentLengthRaw, 10);
    if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_CONTENT_LENGTH) {
      return jsonResponse(
        { ok: false, error: 'Загальний розмір запиту перевищує дозволений ліміт.' },
        413,
        originCheck.corsOrigin
      );
    }
  }

  const idemKey = request.headers.get('Idempotency-Key')?.trim() ?? '';
  if (!idemKey || !IDEMPOTENCY_KEY_PATTERN.test(idemKey)) {
    return jsonResponse(
      { ok: false, error: 'Відсутній або некоректний заголовок Idempotency-Key.' },
      400,
      originCheck.corsOrigin
    );
  }

  const nowMs = deps?.now ? deps.now() : Date.now();
  const existing = await readIdempotencyRecord(env, idemKey, nowMs);
  if (existing) {
    if (existing.state === 'COMPLETED' && existing.orderId) {
      return jsonResponse(
        {
          ok: true,
          orderId: existing.orderId,
          serverTotalUah: existing.serverTotalUah ?? 0,
          status: existing.status ?? 'SENT',
          deduplicated: true,
        },
        200,
        originCheck.corsOrigin
      );
    }
    return jsonResponse(
      { ok: false, error: 'Замовлення з цим Idempotency-Key вже обробляється.' },
      409,
      originCheck.corsOrigin
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonResponse(
      { ok: false, error: 'Не вдалося прочитати multipart/form-data тіло запиту.' },
      400,
      originCheck.corsOrigin
    );
  }

  // 1) Parse and validate JSON payload
  const rawPayloadField = formData.get('payload');
  if (typeof rawPayloadField !== 'string' || !rawPayloadField.trim()) {
    return jsonResponse(
      { ok: false, error: 'Відсутнє поле payload із даними замовлення.' },
      400,
      originCheck.corsOrigin
    );
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawPayloadField);
  } catch {
    return jsonResponse(
      { ok: false, error: 'Поле payload містить некоректний JSON.' },
      400,
      originCheck.corsOrigin
    );
  }

  const validation = validateOrderPayload(parsedJson);
  if (!validation.ok) {
    return jsonResponse(
      { ok: false, error: validation.error, fieldErrors: validation.fieldErrors },
      400,
      originCheck.corsOrigin
    );
  }

  const order = {
    ...validation.value,
    idempotencyKey: idemKey,
  };

  // 2) Validate all uploaded artwork & mockup files (size, magic bytes, SVG safety) BEFORE any writes
  const fileFields: Array<{ fieldName: string; kind: 'artwork' | 'mockup'; side: GarmentSide }> = [
    { fieldName: 'artwork_front', kind: 'artwork', side: 'front' },
    { fieldName: 'artwork_back', kind: 'artwork', side: 'back' },
    { fieldName: 'mockup_front', kind: 'mockup', side: 'front' },
    { fieldName: 'mockup_back', kind: 'mockup', side: 'back' },
  ];

  const verifiedUploads: VerifiedUploadEntry[] = [];
  for (const spec of fileFields) {
    const file = extractFileField(formData, spec.fieldName);
    if (!file) continue;

    if (!Number.isFinite(file.size) || file.size <= 0) {
      return jsonResponse(
        { ok: false, error: `Файл ${spec.fieldName} порожній.` },
        400,
        originCheck.corsOrigin
      );
    }

    if (file.size > MAX_ARTWORK_FILE_BYTES) {
      return jsonResponse(
        { ok: false, error: `Файл ${spec.fieldName} перевищує ліміт 25 МБ.` },
        400,
        originCheck.corsOrigin
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const verified = await verifyArtworkBytes(bytes, {
      name: file.name,
      claimedMime: file.type,
      side: spec.side,
      maxBytes: MAX_ARTWORK_FILE_BYTES,
    });

    if (!verified.ok) {
      return jsonResponse(
        {
          ok: false,
          error: `${spec.fieldName}: ${verified.message}`,
          code: verified.code,
        },
        400,
        originCheck.corsOrigin
      );
    }

    const printSpec = order.prints[spec.side];
    if (
      spec.kind === 'artwork' &&
      printSpec?.processed === true &&
      hasRequestedEdits(printSpec) &&
      verified.info.mimeType !== 'image/png' &&
      verified.info.mimeType !== 'image/webp'
    ) {
      return jsonResponse(
        {
          ok: false,
          error: `${spec.fieldName}: оброблений макет із прозорістю має бути у форматі PNG або WebP (не JPEG).`,
          code: 'processed_requires_alpha',
        },
        400,
        originCheck.corsOrigin
      );
    }

    verifiedUploads.push({
      kind: spec.kind,
      side: spec.side,
      bytes,
      info: verified.info,
    });
  }

  // 3) Authoritative server-side price recalculation
  const pricing = calculateServerPricing(order);
  const orderId = generateServerOrderId();

  // Acquire short-lived idempotency lock to prevent concurrent duplicate execution
  await writeIdempotencyRecord(
    env,
    idemKey,
    { state: 'IN_PROGRESS', orderId, createdAtIso: new Date(nowMs).toISOString() },
    IDEMPOTENCY_LOCK_TTL_SEC,
    nowMs
  );

  const sheetsOpts: SheetsRequestOptions = {
    ...deps?.sheetsOptions,
    fetchImpl: deps?.sheetsOptions?.fetchImpl ?? deps?.fetchImpl,
  };

  // 4) Record PENDING row in Google Sheets before storage/Telegram side effects
  const mockupFrontMeta = verifiedUploads.find((u) => u.kind === 'mockup' && u.side === 'front');
  const mockupBackMeta = verifiedUploads.find((u) => u.kind === 'mockup' && u.side === 'back');
  const pendingRow = buildPendingOrderRow({
    orderId,
    order,
    pricing,
    mockupFrontFile: mockupFrontMeta?.info.safeName ?? '',
    mockupBackFile: mockupBackMeta?.info.safeName ?? '',
  });
  const sheetsPendingRes = await appendPendingOrder(env, pendingRow, sheetsOpts);
  if (!sheetsPendingRes.ok) {
    console.error('[orders] sheets append_pending failed', {
      orderId,
      code: sheetsPendingRes.code ?? 'sheets_rejected',
      statusCode: sheetsPendingRes.statusCode ?? null,
      error: sheetsPendingRes.error,
    });
    await deleteIdempotencyRecord(env, idemKey);
    return jsonResponse(
      {
        ok: false,
        error: 'Не вдалося зафіксувати замовлення у таблиці. Спробуйте ще раз.',
        code: sheetsPendingRes.code ?? 'sheets_rejected',
      },
      502,
      originCheck.corsOrigin
    );
  }

  // 5) Persist verified files to R2 (if bound) and collect keys
  const storageKeys: {
    front?: string | null;
    back?: string | null;
    mockup_front?: string | null;
    mockup_back?: string | null;
  } = {};
  const storageErrors: string[] = [];

  for (const upload of verifiedUploads) {
    const storeRes = await storeVerifiedFileInR2(env, orderId, upload);
    if (storeRes.ok) {
      if (upload.kind === 'artwork') {
        storageKeys[upload.side] = storeRes.key;
      } else {
        storageKeys[`mockup_${upload.side}`] = storeRes.key;
      }
    } else {
      storageErrors.push(storeRes.error);
    }
  }

  if (storageErrors.length > 0) {
    const errSummary = storageErrors.join('; ');
    await updateOrderStatus(
      env,
      orderId,
      'TG_FAILED',
      errSummary,
      {
        frontStorageKey: storageKeys.front ?? null,
        backStorageKey: storageKeys.back ?? null,
        mockupFrontKey: storageKeys.mockup_front ?? null,
        mockupBackKey: storageKeys.mockup_back ?? null,
      },
      sheetsOpts
    );
    await writeIdempotencyRecord(
      env,
      idemKey,
      {
        state: 'COMPLETED',
        orderId,
        serverTotalUah: pricing.totalUah,
        status: 'TG_FAILED',
        createdAtIso: new Date(nowMs).toISOString(),
      },
      IDEMPOTENCY_COMPLETED_TTL_SEC,
      nowMs
    );
    return jsonResponse(
      {
        ok: true,
        orderId,
        serverTotalUah: pricing.totalUah,
        status: 'TG_FAILED' as const,
      },
      201,
      originCheck.corsOrigin
    );
  }

  // 6) Send order card + clean print PNGs + mockups separately to Telegram
  const printFiles: Partial<Record<GarmentSide, TelegramUploadFile>> = {};
  const mockupFiles: Partial<Record<GarmentSide, TelegramUploadFile>> = {};

  for (const upload of verifiedUploads) {
    const payloadFile: TelegramUploadFile = {
      bytes: upload.bytes,
      fileName: upload.info.safeName,
      mimeType: upload.info.mimeType,
      storageKey:
        upload.kind === 'artwork'
          ? storageKeys[upload.side] ?? null
          : storageKeys[`mockup_${upload.side}`] ?? null,
    };

    if (upload.kind === 'artwork') {
      printFiles[upload.side] = payloadFile;
    } else {
      mockupFiles[upload.side] = payloadFile;
    }
  }

  const tgRes = await sendOrderToTelegram(env, {
    orderId,
    order,
    pricing,
    printFiles,
    mockupFiles,
    fetchImpl: deps?.fetchImpl,
  });

  const finalStatus: Exclude<OrderStatus, 'PENDING'> = tgRes.ok ? 'SENT' : 'TG_FAILED';

  // 7) Update final status in Google Sheets
  await updateOrderStatus(
    env,
    orderId,
    finalStatus,
    tgRes.ok ? '' : tgRes.error,
    {
      tgMessageId: tgRes.ok ? tgRes.messageId : tgRes.partialMessageId,
      tgDocumentIds: tgRes.ok ? tgRes.documentIds : undefined,
      frontStorageKey: storageKeys.front ?? null,
      backStorageKey: storageKeys.back ?? null,
      mockupFrontKey: storageKeys.mockup_front ?? null,
      mockupBackKey: storageKeys.mockup_back ?? null,
    },
    sheetsOpts
  );

  // 8) Persist completed idempotency result
  await writeIdempotencyRecord(
    env,
    idemKey,
    {
      state: 'COMPLETED',
      orderId,
      serverTotalUah: pricing.totalUah,
      status: finalStatus,
      createdAtIso: new Date(nowMs).toISOString(),
    },
    IDEMPOTENCY_COMPLETED_TTL_SEC,
    nowMs
  );

  return jsonResponse(
    {
      ok: true,
      orderId,
      serverTotalUah: pricing.totalUah,
      status: finalStatus,
    },
    201,
    originCheck.corsOrigin
  );
}

/** Cloudflare Pages Functions entrypoint for OPTIONS /api/orders */
export async function onRequestOptions(context: PagesFunctionContext): Promise<Response> {
  return handleOrderRequest(context.request, context.env);
}

/** Cloudflare Pages Functions entrypoint for POST /api/orders */
export async function onRequestPost(context: PagesFunctionContext): Promise<Response> {
  return handleOrderRequest(context.request, context.env);
}

/** Catch-all ensuring non-POST/OPTIONS methods return clean 405 JSON */
export async function onRequest(context: PagesFunctionContext): Promise<Response> {
  return handleOrderRequest(context.request, context.env);
}
