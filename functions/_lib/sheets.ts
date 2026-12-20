import type {
  ArtworkPrintPayload,
  Env,
  OrderSheetRow,
  OrderStatus,
  ServerPricingResult,
  ValidatedOrderPayload,
} from './types';

export const DEFAULT_SHEETS_TIMEOUT_MS = 10_000;
const MAX_CELL_TEXT_LENGTH = 2_000;
const MAX_ERROR_LENGTH = 500;

export interface PendingOrderSheetRow extends OrderSheetRow {
  frontDpi?: number | '';
  frontDpiStatus?: string;
  frontDimensionsMm?: string;
  frontProcessing?: string;
  backDpi?: number | '';
  backDpiStatus?: string;
  backDimensionsMm?: string;
  backProcessing?: string;
  mockupFrontFile?: string;
  mockupFrontKey?: string;
  mockupBackFile?: string;
  mockupBackKey?: string;
  priceDeltaUah?: number | '';
  filmType?: string;
  urgency?: string;
}

export interface OrderStatusUpdateRefs {
  tgMessageId?: number | string | null;
  tgDocumentIds?: string[];
  frontStorageKey?: string | null;
  backStorageKey?: string | null;
  mockupFrontKey?: string | null;
  mockupBackKey?: string | null;
  updatedAtIso?: string;
}

export interface SheetsRequestOptions {
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export type SheetsResult =
  | {
      ok: true;
      statusCode: number;
    }
  | {
      ok: false;
      error: string;
      code?: string;
      statusCode?: number;
    };

const SAFE_ERROR_CODE_PATTERN = /^[a-z][a-z0-9_:-]{1,63}$/i;

function scrubSecrets(message: string, secrets: Array<string | undefined>): string {
  let clean = message;
  for (const secret of secrets) {
    if (secret && secret.length > 0) {
      clean = clean.split(secret).join('[redacted]');
    }
  }
  return clean.slice(0, MAX_ERROR_LENGTH);
}

function toSafeWebhookErrorCode(
  rawError: unknown,
  secrets: Array<string | undefined>
): string {
  if (typeof rawError !== 'string') return 'sheets_rejected';
  const trimmed = rawError.trim();
  if (!trimmed) return 'sheets_rejected';
  const scrubbed = scrubSecrets(trimmed, secrets);
  if (scrubbed !== trimmed) return 'sheets_rejected';
  if (!SAFE_ERROR_CODE_PATTERN.test(scrubbed)) return 'sheets_rejected';
  return scrubbed.toLowerCase();
}

/**
 * Neutralizes spreadsheet formula prefixes (=, +, -, @, tab, CR) so untrusted
 * user input cannot trigger formula execution when opened in Google Sheets/Excel.
 */
export function sanitizeSheetString(value: string | undefined | null): string {
  if (typeof value !== 'string') return '';
  const cleaned = value.replace(/\u0000/g, '').trim().slice(0, MAX_CELL_TEXT_LENGTH);
  if (!cleaned) return '';
  if (/^[=+\-@\t\r]/.test(cleaned)) {
    return `'${cleaned}`;
  }
  return cleaned;
}

function isBlockedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower === '[::1]' ||
    lower === '0.0.0.0' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }

  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(lower);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
  }

  return false;
}

function parseSafeWebhookUrl(rawUrl: string | undefined): URL | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (isBlockedHostname(parsed.hostname)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function formatProcessingSummary(print: ArtworkPrintPayload | null): string {
  if (!print) return '';
  const parts: string[] = [];

  if (print.knockout?.enabled) {
    parts.push(
      `knockout(tol=${Math.round(print.knockout.tolerance)},soft=${Math.round(print.knockout.softness)},str=${Math.round(print.knockout.strength)},out=${Math.round(print.knockout.knockedOutPct)}%)`
    );
  }

  if (print.vignette && print.vignette.shape !== 'off' && print.vignette.strength > 0) {
    parts.push(
      `vignette(${print.vignette.shape},str=${Math.round(print.vignette.strength)},f=${Math.round(print.vignette.feather)})`
    );
  }

  if (print.upscale && print.upscale.factor > 1) {
    parts.push(
      `upscale(${print.upscale.factor}x,${print.upscale.engine},sh=${Math.round(print.upscale.sharpness)})`
    );
  }

  return parts.join('; ') || 'none';
}

const DELIVERY_METHOD_LABELS: Record<string, string> = {
  np_branch: 'Нова пошта (відділення)',
  np_locker: 'Нова пошта (поштомат)',
  np_courier: 'Нова пошта (кур’єр)',
  ukrposhta: 'Укрпошта (відділення)',
  pickup: 'Самовивіз',
};

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  full: 'Повна оплата',
  prepay: 'Передплата 50%',
  cod: 'Післяплата',
};

function formatDeliveryDetailsForSheet(order: ValidatedOrderPayload): string {
  const d = order.delivery_details;
  if (!d) return '';
  if (order.delivery_method === 'pickup') return 'Київ, вул. Січових Стрільців, 42';
  const parts = [d.city, d.branchOrLocker, d.address]
    .map((p) => (typeof p === 'string' ? p.trim() : ''))
    .filter(Boolean);
  return parts.join(', ');
}

/**
 * Builds a complete PendingOrderSheetRow from validated order data,
 * authoritative server pricing, and optional R2 storage keys.
 */
export function buildPendingOrderRow(params: {
  orderId: string;
  order: ValidatedOrderPayload;
  pricing: ServerPricingResult;
  frontStorageKey?: string | null;
  backStorageKey?: string | null;
  mockupFrontFile?: string | null;
  mockupFrontKey?: string | null;
  mockupBackFile?: string | null;
  mockupBackKey?: string | null;
}): PendingOrderSheetRow {
  const {
    orderId,
    order,
    pricing,
    frontStorageKey,
    backStorageKey,
    mockupFrontFile,
    mockupFrontKey,
    mockupBackFile,
    mockupBackKey,
  } = params;
  const front = order.prints.front;
  const back = order.prints.back;

  return {
    orderId,
    createdAtIso: order.createdAtIso,
    status: 'PENDING',
    source: order.source,
    garmentType: order.garment.type,
    garmentLabel: order.garment.label ?? order.garment.type,
    size: order.garment.size,
    color: order.garment.blankColor,
    sides: order.garment.sidesLabel ?? (pricing.printCount === 2 ? 'Перед + Спина' : pricing.activeSides[0] === 'back' ? 'Спина' : 'Груди'),
    printCount: pricing.printCount,
    quantity: pricing.quantity,
    unitUah: pricing.unitUah,
    discountPct: pricing.discountPct,
    serverTotalUah: pricing.totalUah,
    clientTotalUah: pricing.clientTotalUah ?? '',
    priceDeltaUah: pricing.priceDeltaUah ?? '',
    priceMismatch: pricing.priceMismatch,
    contactName: order.customer.contactName,
    email: order.customer.email,
    phone: order.customer.phone,
    deliveryOrCity: order.customer.deliveryOrCity,
    deliveryMethod: order.delivery_method
      ? `${order.delivery_method} (${DELIVERY_METHOD_LABELS[order.delivery_method] ?? order.delivery_method})`
      : '',
    deliveryDetails: formatDeliveryDetailsForSheet(order),
    paymentMethod: order.payment_method
      ? `${order.payment_method} (${PAYMENT_METHOD_LABELS[order.payment_method] ?? order.payment_method})`
      : '',
    comment: order.customer.comment,
    frontFile: front?.fileName ?? '',
    frontStorageKey: frontStorageKey ?? '',
    frontDpi: front ? front.dpi : '',
    frontDpiStatus: front?.status ?? '',
    frontDimensionsMm: front ? `${front.widthMm}x${front.heightMm}` : '',
    frontProcessing: formatProcessingSummary(front),
    backFile: back?.fileName ?? '',
    backStorageKey: backStorageKey ?? '',
    backDpi: back ? back.dpi : '',
    backDpiStatus: back?.status ?? '',
    backDimensionsMm: back ? `${back.widthMm}x${back.heightMm}` : '',
    backProcessing: formatProcessingSummary(back),
    mockupFrontFile: mockupFrontFile ?? '',
    mockupFrontKey: mockupFrontKey ?? '',
    mockupBackFile: mockupBackFile ?? '',
    mockupBackKey: mockupBackKey ?? '',
    filmType: order.filmType ?? 'cold-matte',
    urgency: order.urgency ?? 'standard',
    idempotencyKey: order.idempotencyKey,
  };
}

function serializePendingRow(row: PendingOrderSheetRow): Record<string, string | number | boolean> {
  return {
    order_id: sanitizeSheetString(row.orderId),
    idempotency_key: sanitizeSheetString(row.idempotencyKey),
    created_at_iso: sanitizeSheetString(row.createdAtIso),
    status: 'PENDING',
    source: sanitizeSheetString(row.source),
    garment_type: sanitizeSheetString(row.garmentType),
    garment_label: sanitizeSheetString(row.garmentLabel),
    size: sanitizeSheetString(row.size),
    color: sanitizeSheetString(row.color),
    sides: sanitizeSheetString(row.sides),
    print_count: row.printCount,
    quantity: row.quantity,
    film_type: sanitizeSheetString(row.filmType ?? ''),
    urgency: sanitizeSheetString(row.urgency ?? ''),
    front_file: sanitizeSheetString(row.frontFile),
    front_storage_key: sanitizeSheetString(row.frontStorageKey),
    front_dpi: typeof row.frontDpi === 'number' && Number.isFinite(row.frontDpi) ? row.frontDpi : '',
    front_dpi_status: sanitizeSheetString(row.frontDpiStatus ?? ''),
    front_dimensions_mm: sanitizeSheetString(row.frontDimensionsMm ?? ''),
    front_processing: sanitizeSheetString(row.frontProcessing ?? ''),
    back_file: sanitizeSheetString(row.backFile),
    back_storage_key: sanitizeSheetString(row.backStorageKey),
    back_dpi: typeof row.backDpi === 'number' && Number.isFinite(row.backDpi) ? row.backDpi : '',
    back_dpi_status: sanitizeSheetString(row.backDpiStatus ?? ''),
    back_dimensions_mm: sanitizeSheetString(row.backDimensionsMm ?? ''),
    back_processing: sanitizeSheetString(row.backProcessing ?? ''),
    mockup_front_file: sanitizeSheetString(row.mockupFrontFile ?? ''),
    mockup_front_key: sanitizeSheetString(row.mockupFrontKey ?? ''),
    mockup_back_file: sanitizeSheetString(row.mockupBackFile ?? ''),
    mockup_back_key: sanitizeSheetString(row.mockupBackKey ?? ''),
    unit_uah: row.unitUah,
    discount_pct: row.discountPct,
    client_total_uah:
      typeof row.clientTotalUah === 'number' && Number.isFinite(row.clientTotalUah)
        ? row.clientTotalUah
        : '',
    server_total_uah: row.serverTotalUah,
    price_delta_uah:
      typeof row.priceDeltaUah === 'number' && Number.isFinite(row.priceDeltaUah)
        ? row.priceDeltaUah
        : '',
    price_mismatch_flag: Boolean(row.priceMismatch),
    contact_name: sanitizeSheetString(row.contactName),
    email: sanitizeSheetString(row.email),
    phone: sanitizeSheetString(row.phone),
    delivery_or_city: sanitizeSheetString(row.deliveryOrCity),
    delivery_method: sanitizeSheetString(row.deliveryMethod ?? ''),
    delivery_details: sanitizeSheetString(row.deliveryDetails ?? ''),
    payment_method: sanitizeSheetString(row.paymentMethod ?? ''),
    comment: sanitizeSheetString(row.comment),
    tg_error: '',
  };
}

async function postSheetsWebhook(
  env: Pick<Env, 'SHEETS_WEBHOOK_URL' | 'SHEETS_WEBHOOK_SECRET'>,
  body: Record<string, unknown>,
  options?: SheetsRequestOptions
): Promise<SheetsResult> {
  const webhookUrl = parseSafeWebhookUrl(env.SHEETS_WEBHOOK_URL);
  if (!webhookUrl) {
    return {
      ok: false,
      code: 'bad_webhook_url',
      error: 'Webhook Google Sheets не налаштовано або він має некоректний HTTPS-формат.',
    };
  }

  const secret = typeof env.SHEETS_WEBHOOK_SECRET === 'string' ? env.SHEETS_WEBHOOK_SECRET.trim() : '';
  const timeoutMs = options?.timeoutMs ?? DEFAULT_SHEETS_TIMEOUT_MS;
  const fetchFn: typeof fetch =
    options?.fetchImpl ?? ((...args) => globalThis.fetch(...args));
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  const payloadWithSecret = secret ? { ...body, secret } : body;

  try {
    const response = await fetchFn(webhookUrl.toString(), {
      method: 'POST',
      redirect: 'follow',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payloadWithSecret),
      signal: controller.signal,
    });

    if (!response.ok) {
      return {
        ok: false,
        code: `http_${response.status}`,
        statusCode: response.status,
        error: `Google Sheets webhook повернув HTTP ${response.status}.`,
      };
    }

    // Apps Script endpoints sometimes return HTTP 200 with { ok: false, error: '...' }
    const contentType = response.headers.get('content-type') ?? '';
    if (contentType.toLowerCase().includes('application/json')) {
      try {
        const json = (await response.json()) as { ok?: unknown; error?: unknown };
        if (json.ok === false) {
          const secrets = [secret, env.SHEETS_WEBHOOK_URL];
          const safeMsg =
            typeof json.error === 'string' && json.error.trim()
              ? scrubSecrets(json.error.trim(), secrets)
              : 'Google Sheets webhook відхилив операцію.';
          return {
            ok: false,
            code: toSafeWebhookErrorCode(json.error, secrets),
            statusCode: response.status,
            error: safeMsg,
          };
        }
      } catch {
        // Ignore unparseable JSON on 2xx responses
      }
    }

    return { ok: true, statusCode: response.status };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return {
        ok: false,
        code: 'timeout',
        error: 'Таймаут запиту до Google Sheets webhook.',
      };
    }
    const rawMsg = err instanceof Error ? err.message : 'Помилка мережі при зверненні до Google Sheets.';
    return {
      ok: false,
      code: 'network_error',
      error: scrubSecrets(rawMsg, [secret, env.SHEETS_WEBHOOK_URL]),
    };
  } finally {
    globalThis.clearTimeout(timer);
  }
}

/**
 * Appends a new order row with status forced to PENDING before Telegram delivery.
 */
export async function appendPendingOrder(
  env: Pick<Env, 'SHEETS_WEBHOOK_URL' | 'SHEETS_WEBHOOK_SECRET'>,
  row: PendingOrderSheetRow,
  options?: SheetsRequestOptions
): Promise<SheetsResult> {
  if (!row.orderId || !row.orderId.trim()) {
    return { ok: false, error: 'Не вказано orderId для запису у Google Sheets.' };
  }

  const serializedRow = serializePendingRow({ ...row, status: 'PENDING' });

  return postSheetsWebhook(
    env,
    {
      action: 'append_pending',
      order_id: serializedRow.order_id,
      row: serializedRow,
    },
    options
  );
}

/**
 * Updates an existing order row status to SENT or TG_FAILED with optional error details and file refs.
 */
export async function updateOrderStatus(
  env: Pick<Env, 'SHEETS_WEBHOOK_URL' | 'SHEETS_WEBHOOK_SECRET'>,
  orderId: string,
  status: Exclude<OrderStatus, 'PENDING'>,
  tgError?: string | null,
  refs?: OrderStatusUpdateRefs,
  options?: SheetsRequestOptions
): Promise<SheetsResult> {
  const cleanOrderId = typeof orderId === 'string' ? orderId.trim() : '';
  if (!cleanOrderId) {
    return { ok: false, error: 'Не вказано orderId для оновлення статусу.' };
  }

  if (status !== 'SENT' && status !== 'TG_FAILED') {
    return { ok: false, error: 'Недозволений статус оновлення (очікується SENT або TG_FAILED).' };
  }

  const sanitizedRefs = refs
    ? {
        tg_message_id: refs.tgMessageId ?? '',
        tg_document_ids: Array.isArray(refs.tgDocumentIds)
          ? refs.tgDocumentIds.slice(0, 10).map((id) => sanitizeSheetString(id))
          : [],
        front_storage_key: sanitizeSheetString(refs.frontStorageKey ?? ''),
        back_storage_key: sanitizeSheetString(refs.backStorageKey ?? ''),
        mockup_front_key: sanitizeSheetString(refs.mockupFrontKey ?? ''),
        mockup_back_key: sanitizeSheetString(refs.mockupBackKey ?? ''),
      }
    : undefined;

  return postSheetsWebhook(
    env,
    {
      action: 'update_status',
      order_id: sanitizeSheetString(cleanOrderId),
      status,
      tg_error: tgError ? sanitizeSheetString(tgError).slice(0, MAX_ERROR_LENGTH) : '',
      updated_at_iso: refs?.updatedAtIso ?? new Date().toISOString(),
      ...(sanitizedRefs ? { refs: sanitizedRefs } : {}),
    },
    options
  );
}
