import type {
  ArtworkPrintPayload,
  BlankColor,
  DeliveryDetails,
  DeliveryMethod,
  DpiStatus,
  GarmentSide,
  GarmentSize,
  GarmentType,
  OrderCustomerPayload,
  OrderValidationResult,
  PaymentMethod,
  ServerPricingResult,
  ValidatedOrderPayload,
} from './types';

export const ALLOWED_DELIVERY_METHODS: readonly DeliveryMethod[] = [
  'np_branch',
  'np_locker',
  'np_courier',
  'ukrposhta',
  'pickup',
] as const;

export const ALLOWED_PAYMENT_METHODS: readonly PaymentMethod[] = [
  'full',
  'prepay',
  'cod',
] as const;

export const ALLOWED_GARMENT_TYPES: readonly GarmentType[] = ['tshirt', 'longsleeve'] as const;
export const ALLOWED_SIZES: readonly GarmentSize[] = ['S', 'M', 'L', 'XL', 'XXL'] as const;
export const ALLOWED_COLORS: readonly BlankColor[] = [
  'black',
  'graphite',
  'silver',
  'white',
] as const;

export const MIN_ORDER_QUANTITY = 1;
export const MAX_ORDER_QUANTITY = 500;

export const BASE_PRICE_ONE_SIDE_UAH = 600;
export const BASE_PRICE_TWO_SIDES_UAH = 700;
export const LONGSLEEVE_SURCHARGE_UAH = 140;

const MAX_NAME_LENGTH = 100;
const MAX_EMAIL_LENGTH = 254;
const MAX_DELIVERY_LENGTH = 160;
const MAX_COMMENT_LENGTH = 1000;
const MAX_ID_LENGTH = 128;
const MAX_LABEL_LENGTH = 120;

const SAFE_ID_PATTERN = /^[A-Za-z0-9._:-]+$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function readTrimmedString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function readOptionalFiniteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function sanitizeOptionalLabel(value: unknown): string | undefined {
  const trimmed = readTrimmedString(value);
  if (!trimmed) return undefined;
  return trimmed.slice(0, MAX_LABEL_LENGTH);
}

function parseGarmentType(value: unknown): GarmentType | null {
  return typeof value === 'string' && (ALLOWED_GARMENT_TYPES as readonly string[]).includes(value)
    ? (value as GarmentType)
    : null;
}

function parseGarmentSize(value: unknown): GarmentSize | null {
  return typeof value === 'string' && (ALLOWED_SIZES as readonly string[]).includes(value)
    ? (value as GarmentSize)
    : null;
}

function parseBlankColor(value: unknown): BlankColor | null {
  return typeof value === 'string' && (ALLOWED_COLORS as readonly string[]).includes(value)
    ? (value as BlankColor)
    : null;
}

function parseDeliveryMethod(value: unknown): DeliveryMethod | null {
  return typeof value === 'string' &&
    (ALLOWED_DELIVERY_METHODS as readonly string[]).includes(value)
    ? (value as DeliveryMethod)
    : null;
}

function parsePaymentMethod(value: unknown): PaymentMethod | null {
  return typeof value === 'string' &&
    (ALLOWED_PAYMENT_METHODS as readonly string[]).includes(value)
    ? (value as PaymentMethod)
    : null;
}

function parseDpiStatus(value: unknown): DpiStatus {
  if (value === 'OK' || value === 'WARN' || value === 'FAIL') return value;
  return 'WARN';
}

function parseArtworkPrintSpec(
  raw: unknown,
  side: GarmentSide,
  fieldErrors: Record<string, string>
): ArtworkPrintPayload | null {
  if (raw === null || raw === undefined) return null;
  if (!isPlainObject(raw)) {
    fieldErrors[`prints.${side}`] = `Некоректні параметри макета (${side}).`;
    return null;
  }

  const fileName = readTrimmedString(raw.fileName).slice(0, 180) || `${side}-artwork`;
  const mimeType = readTrimmedString(raw.mimeType).slice(0, 100);
  const sizeBytes = readOptionalFiniteNumber(raw.sizeBytes) ?? 0;
  const widthMm = readOptionalFiniteNumber(raw.widthMm) ?? 0;
  const heightMm = readOptionalFiniteNumber(raw.heightMm) ?? 0;
  const dpi = readOptionalFiniteNumber(raw.dpi) ?? 0;

  if (widthMm < 0 || widthMm > 1000 || heightMm < 0 || heightMm > 1000) {
    fieldErrors[`prints.${side}`] = `Некоректні фізичні розміри макета (${side}).`;
    return null;
  }

  if (sizeBytes < 0 || sizeBytes > 25 * 1024 * 1024) {
    fieldErrors[`prints.${side}`] = `Некоректний розмір файлу макета (${side}).`;
    return null;
  }

  const spec: ArtworkPrintPayload = {
    side,
    fileName,
    mimeType,
    sizeBytes: Math.round(sizeBytes),
    isVector: Boolean(raw.isVector),
    naturalPxW: Math.max(0, Math.round(readOptionalFiniteNumber(raw.naturalPxW) ?? 0)),
    naturalPxH: Math.max(0, Math.round(readOptionalFiniteNumber(raw.naturalPxH) ?? 0)),
    effectivePxW: Math.max(0, Math.round(readOptionalFiniteNumber(raw.effectivePxW) ?? 0)),
    effectivePxH: Math.max(0, Math.round(readOptionalFiniteNumber(raw.effectivePxH) ?? 0)),
    widthMm: Math.round(widthMm),
    heightMm: Math.round(heightMm),
    rotationDeg: Math.max(-360, Math.min(360, readOptionalFiniteNumber(raw.rotationDeg) ?? 0)),
    scale: Math.max(0.05, Math.min(10, readOptionalFiniteNumber(raw.scale) ?? 1)),
    offsetNx: Math.max(-2, Math.min(2, readOptionalFiniteNumber(raw.offsetNx) ?? 0)),
    offsetNy: Math.max(-2, Math.min(2, readOptionalFiniteNumber(raw.offsetNy) ?? 0)),
    dpi: Math.max(0, Math.min(10_000, Math.round(dpi))),
    status: parseDpiStatus(raw.status),
    outOfSafeZone: Boolean(raw.outOfSafeZone),
  };

  if (isPlainObject(raw.knockout)) {
    spec.knockout = {
      enabled: Boolean(raw.knockout.enabled),
      tolerance: Math.max(0, Math.min(255, readOptionalFiniteNumber(raw.knockout.tolerance) ?? 0)),
      softness: Math.max(0, Math.min(255, readOptionalFiniteNumber(raw.knockout.softness) ?? 0)),
      strength: Math.max(0, Math.min(100, readOptionalFiniteNumber(raw.knockout.strength) ?? 0)),
      knockedOutPct: Math.max(
        0,
        Math.min(100, readOptionalFiniteNumber(raw.knockout.knockedOutPct) ?? 0)
      ),
    };
  }

  if (isPlainObject(raw.vignette)) {
    const shape = raw.vignette.shape;
    const validShape =
      shape === 'radial' || shape === 'box' || shape === 'bottom' ? shape : 'off';
    spec.vignette = {
      shape: validShape,
      strength: Math.max(0, Math.min(100, readOptionalFiniteNumber(raw.vignette.strength) ?? 0)),
      feather: Math.max(0, Math.min(100, readOptionalFiniteNumber(raw.vignette.feather) ?? 0)),
    };
  }

  if (isPlainObject(raw.upscale)) {
    const rawFactor = raw.upscale.factor;
    const factor: 1 | 2 | 4 = rawFactor === 4 ? 4 : rawFactor === 2 ? 2 : 1;
    spec.upscale = {
      factor,
      sharpness: Math.max(0, Math.min(100, readOptionalFiniteNumber(raw.upscale.sharpness) ?? 0)),
      engine: raw.upscale.engine === 'ai' ? 'ai' : 'classic',
    };
  }

  if (typeof raw.processed === 'boolean') {
    spec.processed = raw.processed;
  }

  return spec;
}

/**
 * Computes authoritative volume discount tier synced with client `src/utils/canvasMath.ts`
 * (`calculateRunPriceUah`) and `src/config/workshopConfig.ts` (`RUN_QUANTITIES = [1, 5, 20]`):
 * - UI uses exact checks: `quantity === 20 ? 18 : quantity === 5 ? 9 : 0`
 * - Server applies identical thresholds as ranges for any qty 1..500:
 *   1..4 items => 0%, 5..19 items => 9%, 20..500 items => 18%.
 */
export function getQuantityDiscountPct(quantity: number): number {
  if (quantity >= 20) return 18;
  if (quantity >= 5) return 9;
  return 0;
}

/**
 * Validates untrusted order payload JSON on the server before pricing or storage.
 * Accepts canonical PRESSLAB OrderSubmissionPayload shape cleanly.
 */
export function validateOrderPayload(raw: unknown): OrderValidationResult {
  if (!isPlainObject(raw)) {
    return {
      ok: false,
      error: 'Очікується JSON-об’єкт із даними замовлення.',
      fieldErrors: { payload: 'Некоректний формат запиту.' },
    };
  }

  const fieldErrors: Record<string, string> = {};

  const garmentObj = isPlainObject(raw.garment) ? raw.garment : null;
  const printsObj = isPlainObject(raw.prints) ? raw.prints : null;
  const pricingObj = isPlainObject(raw.pricing) ? raw.pricing : null;
  const customerObj = isPlainObject(raw.customer) ? raw.customer : null;

  const garmentType = parseGarmentType(garmentObj?.type ?? raw.garmentType);
  if (!garmentType) {
    fieldErrors['garment.type'] = 'Оберіть коректний тип виробу: tshirt або longsleeve.';
  }

  const size = parseGarmentSize(garmentObj?.size ?? raw.size);
  if (!size) {
    fieldErrors['garment.size'] = 'Оберіть коректний розмір: S, M, L, XL або XXL.';
  }

  const blankColor = parseBlankColor(garmentObj?.blankColor ?? raw.color);
  if (!blankColor) {
    fieldErrors['garment.blankColor'] =
      'Оберіть коректний колір: black, graphite, silver або white.';
  }

  const rawQuantity = pricingObj?.quantity ?? raw.quantity ?? raw.itemsCount;
  const quantityNum = readOptionalFiniteNumber(rawQuantity);
  const quantity =
    quantityNum !== null && Number.isInteger(quantityNum) ? quantityNum : Number.NaN;
  if (
    !Number.isInteger(quantity) ||
    quantity < MIN_ORDER_QUANTITY ||
    quantity > MAX_ORDER_QUANTITY
  ) {
    fieldErrors['pricing.quantity'] = `Кількість має бути цілим числом від ${MIN_ORDER_QUANTITY} до ${MAX_ORDER_QUANTITY}.`;
  }

  const frontSpec = parseArtworkPrintSpec(printsObj?.front, 'front', fieldErrors);
  const backSpec = parseArtworkPrintSpec(printsObj?.back, 'back', fieldErrors);

  const activeSides: GarmentSide[] = [];
  if (frontSpec) activeSides.push('front');
  if (backSpec) activeSides.push('back');

  if (activeSides.length === 0) {
    fieldErrors.prints = 'Потрібно додати хоча б один активний принт (front або back).';
  }

  if (!customerObj) {
    fieldErrors.customer = 'Не вказано контактні дані клієнта.';
  }

  const contactName = readTrimmedString(customerObj?.contactName);
  const email = readTrimmedString(customerObj?.email);
  const phone = readTrimmedString(customerObj?.phone);
  const deliveryOrCity = readTrimmedString(customerObj?.deliveryOrCity);
  const comment = readTrimmedString(customerObj?.comment);

  if (contactName.length < 2 || contactName.length > MAX_NAME_LENGTH) {
    fieldErrors['customer.contactName'] =
      `Вкажіть контактне ім’я (${2}–${MAX_NAME_LENGTH} символів).`;
  }

  if (!email || email.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(email)) {
    fieldErrors['customer.email'] = 'Введіть коректний email.';
  }

  const phoneDigits = phone.replace(/\D/g, '');
  if (phoneDigits.length < 10 || phoneDigits.length > 15) {
    fieldErrors['customer.phone'] = 'Введіть коректний номер телефону (10–15 цифр).';
  }

  if (deliveryOrCity.length > MAX_DELIVERY_LENGTH) {
    fieldErrors['customer.deliveryOrCity'] = `Максимум ${MAX_DELIVERY_LENGTH} символів.`;
  }

  if (comment.length > MAX_COMMENT_LENGTH) {
    fieldErrors['customer.comment'] = `Максимум ${MAX_COMMENT_LENGTH} символів.`;
  }

  let parsedDeliveryMethod: DeliveryMethod | undefined;
  let parsedDeliveryDetails: DeliveryDetails | undefined;
  if (raw.delivery_method !== undefined && raw.delivery_method !== null && raw.delivery_method !== '') {
    const dm = parseDeliveryMethod(raw.delivery_method);
    if (!dm) {
      fieldErrors.delivery_method = 'Оберіть коректний спосіб доставки.';
    } else {
      parsedDeliveryMethod = dm;
      const detailsObj = isPlainObject(raw.delivery_details) ? raw.delivery_details : {};
      const city = readTrimmedString(detailsObj.city).slice(0, 100);
      const branchOrLocker = readTrimmedString(detailsObj.branchOrLocker).slice(0, 120);
      const address = readTrimmedString(detailsObj.address).slice(0, 180);

      if (dm === 'pickup') {
        parsedDeliveryDetails = {};
      } else if (dm === 'np_courier') {
        if (city.length < 2) {
          fieldErrors['delivery_details.city'] = 'Вкажіть місто доставки.';
        }
        if (address.length < 5) {
          fieldErrors['delivery_details.address'] = 'Вкажіть адресу доставки для кур’єра.';
        }
        parsedDeliveryDetails = { city, address };
      } else {
        if (city.length < 2) {
          fieldErrors['delivery_details.city'] = 'Вкажіть місто доставки.';
        }
        if (branchOrLocker.length < 1) {
          fieldErrors['delivery_details.branchOrLocker'] =
            dm === 'np_locker'
              ? 'Вкажіть номер поштомату.'
              : 'Вкажіть номер відділення.';
        }
        parsedDeliveryDetails = { city, branchOrLocker };
      }
    }
  }

  let parsedPaymentMethod: PaymentMethod | undefined;
  if (raw.payment_method !== undefined && raw.payment_method !== null && raw.payment_method !== '') {
    const pm = parsePaymentMethod(raw.payment_method);
    if (!pm) {
      fieldErrors.payment_method = 'Оберіть коректний спосіб оплати.';
    } else {
      parsedPaymentMethod = pm;
    }
  }

  if (raw.terms_accepted === false) {
    fieldErrors.terms_accepted = 'Потрібно погодитися з умовами замовлення та друку.';
  }

  const rawClientOrderId = readTrimmedString(raw.clientOrderId);
  if (
    rawClientOrderId &&
    (rawClientOrderId.length > MAX_ID_LENGTH || !SAFE_ID_PATTERN.test(rawClientOrderId))
  ) {
    fieldErrors.clientOrderId = 'Некоректний формат clientOrderId.';
  }

  const rawIdempotencyKey = readTrimmedString(raw.idempotencyKey);
  if (
    rawIdempotencyKey &&
    (rawIdempotencyKey.length > MAX_ID_LENGTH || !SAFE_ID_PATTERN.test(rawIdempotencyKey))
  ) {
    fieldErrors.idempotencyKey = 'Некоректний формат idempotencyKey.';
  }

  const rawClientTotal =
    readOptionalFiniteNumber(pricingObj?.totalUah) ?? readOptionalFiniteNumber(raw.totalUah);
  let clientReportedTotalUah: number | null = null;
  if (rawClientTotal !== null) {
    if (rawClientTotal < 0 || rawClientTotal > 10_000_000) {
      fieldErrors['pricing.totalUah'] = 'Некоректна сума замовлення.';
    } else {
      clientReportedTotalUah = Math.round(rawClientTotal);
    }
  }

  if (Object.keys(fieldErrors).length > 0 || !garmentType || !size || !blankColor) {
    return {
      ok: false,
      error: 'Дані замовлення не пройшли серверну перевірку.',
      fieldErrors,
    };
  }

  const printCount: 1 | 2 = activeSides.length === 2 ? 2 : 1;
  const createdAtRaw = readTrimmedString(raw.createdAtIso);
  const createdAtIso =
    createdAtRaw && !Number.isNaN(Date.parse(createdAtRaw))
      ? new Date(createdAtRaw).toISOString()
      : new Date().toISOString();

  const filmType =
    raw.filmType === 'hot-peel' || raw.filmType === 'reflective' ? raw.filmType : 'cold-matte';
  const urgency = raw.urgency === 'express' ? 'express' : 'standard';

  const resolvedDeliveryOrCity =
    deliveryOrCity ||
    (parsedDeliveryMethod === 'pickup'
      ? 'Самовивіз (Київ, вул. Січових Стрільців, 42)'
      : [
          parsedDeliveryDetails?.city,
          parsedDeliveryDetails?.branchOrLocker,
          parsedDeliveryDetails?.address,
        ]
          .filter(Boolean)
          .join(', '));

  const customer: OrderCustomerPayload = {
    contactName,
    email,
    phone,
    deliveryOrCity: resolvedDeliveryOrCity.slice(0, MAX_DELIVERY_LENGTH),
    comment,
  };

  const value: ValidatedOrderPayload = {
    schemaVersion: 1,
    clientOrderId: rawClientOrderId || '',
    idempotencyKey: rawIdempotencyKey || '',
    createdAtIso,
    source: 'presslab-web',
    customer,
    ...(parsedDeliveryMethod ? { delivery_method: parsedDeliveryMethod } : {}),
    ...(parsedDeliveryDetails ? { delivery_details: parsedDeliveryDetails } : {}),
    ...(parsedPaymentMethod ? { payment_method: parsedPaymentMethod } : {}),
    ...(typeof raw.terms_accepted === 'boolean' ? { terms_accepted: raw.terms_accepted } : {}),
    garment: {
      type: garmentType,
      label: sanitizeOptionalLabel(garmentObj?.label),
      modelName: sanitizeOptionalLabel(garmentObj?.modelName),
      blankColor,
      blankColorLabel: sanitizeOptionalLabel(garmentObj?.blankColorLabel),
      size,
      printCount,
      sidesLabel:
        sanitizeOptionalLabel(garmentObj?.sidesLabel) ??
        (printCount === 2 ? 'Перед + Спина' : activeSides[0] === 'back' ? 'Спина' : 'Груди'),
    },
    prints: {
      front: frontSpec,
      back: backSpec,
    },
    pricing: {
      currency: 'UAH',
      quantity,
      unitUah: Math.max(0, Math.round(readOptionalFiniteNumber(pricingObj?.unitUah) ?? 0)),
      discountPct: Math.max(
        0,
        Math.min(100, readOptionalFiniteNumber(pricingObj?.discountPct) ?? 0)
      ),
      totalUah: clientReportedTotalUah ?? 0,
      estimatedMeters: readOptionalFiniteNumber(pricingObj?.estimatedMeters) ?? undefined,
      isClientEstimate: true,
    },
    itemsCount: quantity,
    meters: readOptionalFiniteNumber(raw.meters) ?? undefined,
    filmType,
    urgency,
    totalUah: clientReportedTotalUah ?? 0,
    activeSides,
    printCount,
    clientReportedTotalUah,
  };

  return { ok: true, value };
}

/**
 * Authoritative server-side pricing calculation.
 * Never trusts client-submitted unitUah, discountPct, or totalUah.
 *
 * Rules:
 * - Base t-shirt: 600 UAH (1 side) / 700 UAH (2 sides)
 * - Longsleeve surcharge: +140 UAH per garment (740 / 840 UAH)
 * - Quantity discounts: 5..19 => 9%, 20..500 => 18%
 */
export function calculateServerPricing(payload: ValidatedOrderPayload): ServerPricingResult {
  const activeSides: GarmentSide[] = [];
  if (payload.prints.front) activeSides.push('front');
  if (payload.prints.back) activeSides.push('back');

  const printCount: 1 | 2 = activeSides.length >= 2 ? 2 : 1;
  const garmentType = payload.garment.type;
  const quantity = payload.pricing.quantity;

  const basePrintUah = printCount === 2 ? BASE_PRICE_TWO_SIDES_UAH : BASE_PRICE_ONE_SIDE_UAH;
  const garmentSurchargeUah = garmentType === 'longsleeve' ? LONGSLEEVE_SURCHARGE_UAH : 0;
  const rawUnitUah = basePrintUah + garmentSurchargeUah;
  const discountPct = getQuantityDiscountPct(quantity);
  const unitUah = Math.round(rawUnitUah * (1 - discountPct / 100));
  const totalUah = unitUah * quantity;

  const clientTotalUah = payload.clientReportedTotalUah;
  const priceDeltaUah = clientTotalUah === null ? null : clientTotalUah - totalUah;
  const priceMismatch = clientTotalUah !== null && priceDeltaUah !== 0;

  return {
    currency: 'UAH',
    garmentType,
    printCount,
    activeSides,
    quantity,
    basePrintUah,
    garmentSurchargeUah,
    rawUnitUah,
    discountPct,
    unitUah,
    totalUah,
    clientTotalUah,
    priceDeltaUah,
    priceMismatch,
  };
}
