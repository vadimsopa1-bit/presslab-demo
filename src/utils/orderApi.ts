import type {
  FilmType,
  GarmentSide,
  OrderCustomerContact,
  OrderCustomerErrors,
  OrderRecord,
  OrderSubmissionPayload,
  OrderSubmitResult,
  PrintBriefPayload,
  UrgencyTier,
} from '../types/presslab';
import type { RunQuantity } from '../config/workshopConfig';

const DEFAULT_API_TIMEOUT_MS = 15_000;
const MAX_COMMENT_LENGTH = 1000;
const MAX_DELIVERY_LENGTH = 160;
const MAX_NAME_LENGTH = 100;

export function generateOrderId(prefix = 'PL'): string {
  const cleanPrefix = prefix.replace(/[^A-Z0-9]/gi, '').toUpperCase() || 'PL';
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    const short = crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase();
    return `${cleanPrefix}-${short}`;
  }
  const timePart = Date.now().toString(36).toUpperCase().slice(-5);
  const randPart = Math.floor(Math.random() * 0xffff)
    .toString(16)
    .toUpperCase()
    .padStart(4, '0');
  return `${cleanPrefix}-${timePart}${randPart}`;
}

export function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function validateOrderCustomer(fields: OrderCustomerContact): OrderCustomerErrors {
  const errors: OrderCustomerErrors = {};
  const name = fields.contactName.trim();
  const email = fields.email.trim();
  const phoneDigits = fields.phone.replace(/\D/g, '');
  const delivery = fields.deliveryOrCity.trim();
  const comment = fields.comment.trim();

  if (name.length < 2) {
    errors.contactName = 'Вкажіть контактне ім’я (мінімум 2 символи).';
  } else if (name.length > MAX_NAME_LENGTH) {
    errors.contactName = `Ім’я задовге (максимум ${MAX_NAME_LENGTH} символів).`;
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    errors.email = 'Введіть коректний email, наприклад manager@print.ua.';
  }

  if (phoneDigits.length < 10 || phoneDigits.length > 15) {
    errors.phone = 'Введіть коректний номер телефону (10–15 цифр).';
  }

  if (delivery.length > MAX_DELIVERY_LENGTH) {
    errors.deliveryOrCity = `Максимум ${MAX_DELIVERY_LENGTH} символів.`;
  }

  if (comment.length > MAX_COMMENT_LENGTH) {
    errors.comment = `Максимум ${MAX_COMMENT_LENGTH} символів.`;
  }

  return errors;
}

export function formatOrderTimestamp(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleString('uk-UA', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function buildOrderSubmissionPayload(params: {
  customer: OrderCustomerContact;
  brief: PrintBriefPayload | null;
  fallbackMeters: number;
  fallbackItemsCount: number;
  fallbackFilmType: FilmType;
  fallbackUrgency: UrgencyTier;
  fallbackTotalUah: number;
  clientOrderId?: string;
  idempotencyKey?: string;
  nowIso?: string;
}): OrderSubmissionPayload {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const clientOrderId = params.clientOrderId ?? generateOrderId();
  const idempotencyKey = params.idempotencyKey ?? generateIdempotencyKey();
  const customer: OrderCustomerContact = {
    contactName: params.customer.contactName.trim(),
    email: params.customer.email.trim(),
    phone: params.customer.phone.trim(),
    deliveryOrCity: params.customer.deliveryOrCity.trim(),
    comment: params.customer.comment.trim(),
  };

  const brief = params.brief;
  const quantity: RunQuantity = brief ? brief.quantity : (1 as RunQuantity);
  const itemsCount = brief ? brief.quantity : Math.max(1, Math.round(params.fallbackItemsCount));
  const meters = Math.max(
    0.5,
    Number((brief ? brief.meters : params.fallbackMeters).toFixed(2))
  );
  const totalUah = Math.max(0, Math.round(brief ? brief.totalUah : params.fallbackTotalUah));
  const unitUah = brief ? Math.round(brief.unitUah) : Math.round(totalUah / itemsCount);

  return {
    schemaVersion: 1,
    clientOrderId,
    idempotencyKey,
    createdAtIso: nowIso,
    source: 'presslab-web',
    customer,
    garment: brief
      ? {
          type: brief.garmentType,
          label: brief.garmentLabel,
          modelName: brief.modelName,
          blankColor: brief.blankColor,
          blankColorLabel: brief.blankColorLabel,
          size: brief.size,
          printCount: brief.printCount,
          sidesLabel: brief.sidesLabel,
        }
      : null,
    prints: brief ? brief.prints : { front: null, back: null },
    pricing: {
      currency: 'UAH',
      quantity,
      unitUah,
      discountPct: brief ? brief.discountPct : 0,
      totalUah,
      estimatedMeters: meters,
      isClientEstimate: true,
    },
    itemsCount,
    meters,
    filmType: params.fallbackFilmType,
    urgency: params.fallbackUrgency,
    totalUah,
  };
}

/**
 * Builds multipart/form-data payload ready for any backend endpoint (REST, worker, Telegram bridge).
 * JSON metadata goes in `payload`, raw uploaded files go in `artwork_front` / `artwork_back`.
 */
export function buildOrderFormData(
  payload: OrderSubmissionPayload,
  artworkFiles?: Partial<Record<GarmentSide, File>>
): FormData {
  const formData = new FormData();
  formData.append('payload', JSON.stringify(payload));
  if (artworkFiles?.front) {
    formData.append('artwork_front', artworkFiles.front, artworkFiles.front.name);
  }
  if (artworkFiles?.back) {
    formData.append('artwork_back', artworkFiles.back, artworkFiles.back.name);
  }
  return formData;
}

export function payloadToOrderRecord(
  payload: OrderSubmissionPayload,
  overrides?: Partial<Pick<OrderRecord, 'id' | 'status' | 'source' | 'totalUah'>>
): OrderRecord {
  const id = overrides?.id ?? payload.clientOrderId;
  const totalUah =
    typeof overrides?.totalUah === 'number' && Number.isFinite(overrides.totalUah)
      ? Math.max(0, Math.round(overrides.totalUah))
      : payload.totalUah;

  return {
    id,
    createdAt: formatOrderTimestamp(payload.createdAtIso),
    createdAtIso: payload.createdAtIso,
    status: overrides?.status ?? 'local-demo',
    source: overrides?.source ?? 'local-demo',
    companyName: payload.customer.deliveryOrCity || 'Самовивіз / уточнюється',
    contactName: payload.customer.contactName,
    email: payload.customer.email,
    phone: payload.customer.phone,
    comment: payload.customer.comment,
    meters: payload.meters,
    itemsCount: payload.itemsCount,
    filmType: payload.filmType,
    urgency: payload.urgency,
    totalUah,
    garment: payload.garment,
    prints: payload.prints,
    pricing: payload.pricing,
  };
}

/**
 * Safely validates and migrates orders loaded from localStorage.
 * Drops malformed entries so corrupted storage can never crash rendering.
 */
export function sanitizeStoredOrders(raw: unknown): OrderRecord[] {
  if (!Array.isArray(raw)) return [];
  const valid: OrderRecord[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    if (
      typeof obj.id !== 'string' ||
      !obj.id.trim() ||
      typeof obj.contactName !== 'string' ||
      typeof obj.email !== 'string' ||
      typeof obj.totalUah !== 'number' ||
      !Number.isFinite(obj.totalUah) ||
      typeof obj.itemsCount !== 'number' ||
      !Number.isFinite(obj.itemsCount)
    ) {
      continue;
    }

    const createdAtIso =
      typeof obj.createdAtIso === 'string' && !Number.isNaN(Date.parse(obj.createdAtIso))
        ? obj.createdAtIso
        : new Date().toISOString();

    const createdAt =
      typeof obj.createdAt === 'string' && obj.createdAt.trim()
        ? obj.createdAt
        : formatOrderTimestamp(createdAtIso);

    const status =
      obj.status === 'pending' || obj.status === 'accepted' || obj.status === 'rejected'
        ? obj.status
        : 'local-demo';

    const source = obj.source === 'api' ? 'api' : 'local-demo';

    const filmType: FilmType =
      obj.filmType === 'hot-peel' || obj.filmType === 'reflective'
        ? obj.filmType
        : 'cold-matte';

    const urgency: UrgencyTier = obj.urgency === 'express' ? 'express' : 'standard';

    valid.push({
      id: obj.id,
      createdAt,
      createdAtIso,
      status,
      source,
      companyName: typeof obj.companyName === 'string' ? obj.companyName : '',
      contactName: obj.contactName,
      email: obj.email,
      phone: typeof obj.phone === 'string' ? obj.phone : '',
      comment: typeof obj.comment === 'string' ? obj.comment : '',
      meters: typeof obj.meters === 'number' && Number.isFinite(obj.meters) ? obj.meters : 0.5,
      itemsCount: Math.max(1, Math.round(obj.itemsCount)),
      filmType,
      urgency,
      totalUah: Math.max(0, Math.round(obj.totalUah)),
      garment: (obj.garment as OrderRecord['garment']) ?? undefined,
      prints: (obj.prints as OrderRecord['prints']) ?? undefined,
      pricing: (obj.pricing as OrderRecord['pricing']) ?? undefined,
    });
  }
  return valid;
}

export function getConfiguredOrderApiUrl(): string | null {
  try {
    const raw = (import.meta as { env?: Record<string, string | undefined> }).env
      ?.VITE_ORDER_API_URL;
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('/')) return trimmed;
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
    return null;
  } catch {
    return null;
  }
}

export interface SubmitOrderOptions {
  apiUrl?: string | null;
  artworkFiles?: Partial<Record<GarmentSide, File>>;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

/**
 * Backend-agnostic order submitter:
 * - When `apiUrl` (or `VITE_ORDER_API_URL`) is configured, sends multipart/form-data with
 *   `Idempotency-Key` header and AbortController timeout.
 * - When no backend URL is configured, saves a local-demo record cleanly.
 */
export async function submitOrderRequest(
  payload: OrderSubmissionPayload,
  options?: SubmitOrderOptions
): Promise<OrderSubmitResult> {
  const fieldErrors = validateOrderCustomer(payload.customer);
  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      error: 'Перевірте коректність заповнених полів.',
      fieldErrors,
    };
  }

  const endpoint =
    options?.apiUrl !== undefined ? options.apiUrl : getConfiguredOrderApiUrl();

  if (!endpoint) {
    return {
      ok: true,
      mode: 'local-demo',
      order: payloadToOrderRecord(payload, { status: 'local-demo', source: 'local-demo' }),
    };
  }

  const fetchFn = options?.fetchImpl ?? fetch;
  const timeoutMs = options?.timeoutMs ?? DEFAULT_API_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const hasFiles = Boolean(options?.artworkFiles?.front || options?.artworkFiles?.back);
    const response = await fetchFn(endpoint, {
      method: 'POST',
      headers: {
        'Idempotency-Key': payload.idempotencyKey,
        ...(hasFiles ? {} : { 'Content-Type': 'application/json' }),
      },
      body: hasFiles
        ? buildOrderFormData(payload, options?.artworkFiles)
        : JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!response.ok) {
      let message = `Помилка сервера (${response.status}). Спробуйте ще раз.`;
      try {
        const body = (await response.json()) as { message?: string; error?: string };
        if (typeof body.message === 'string' && body.message.trim()) {
          message = body.message.trim();
        } else if (typeof body.error === 'string' && body.error.trim()) {
          message = body.error.trim();
        }
      } catch {
        // Ignore non-JSON error responses
      }
      return {
        ok: false,
        error: message,
        statusCode: response.status,
      };
    }

    let serverId: string | undefined;
    let serverTotal: number | undefined;
    try {
      const json = (await response.json()) as { id?: string; orderId?: string; totalUah?: number };
      if (typeof json.orderId === 'string' && json.orderId.trim()) serverId = json.orderId.trim();
      else if (typeof json.id === 'string' && json.id.trim()) serverId = json.id.trim();
      if (typeof json.totalUah === 'number' && Number.isFinite(json.totalUah)) {
        serverTotal = json.totalUah;
      }
    } catch {
      // Allow empty 201/204 responses
    }

    return {
      ok: true,
      mode: 'api',
      order: payloadToOrderRecord(payload, {
        id: serverId ?? payload.clientOrderId,
        totalUah: serverTotal,
        status: 'pending',
        source: 'api',
      }),
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return {
        ok: false,
        error: 'Час очікування відповіді вичерпано. Перевірте з’єднання та спробуйте ще раз.',
      };
    }
    return {
      ok: false,
      error: 'Не вдалося з’єднатися із сервером. Спробуйте ще раз або зателефонуйте нам.',
    };
  } finally {
    globalThis.clearTimeout(timer);
  }
}
