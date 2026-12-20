/**
 * Minimal structural interface for Cloudflare Workers KVNamespace binding.
 * Structurally compatible with @cloudflare/workers-types KVNamespace without
 * requiring extra ambient type packages in the Vite client tsconfig.
 */
export interface KVNamespaceLike {
  get(key: string, type?: 'text'): Promise<string | null>;
  get<ExpectedValue = unknown>(key: string, type: 'json'): Promise<ExpectedValue | null>;
  get(key: string, type: 'arrayBuffer'): Promise<ArrayBuffer | null>;
  put(
    key: string,
    value: string | ArrayBuffer | ArrayBufferView | ReadableStream,
    options?: {
      expiration?: number;
      expirationTtl?: number;
      metadata?: unknown;
    }
  ): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface R2HttpMetadataLike {
  contentType?: string;
  contentDisposition?: string;
  contentEncoding?: string;
  cacheControl?: string;
}

export interface R2PutOptionsLike {
  httpMetadata?: R2HttpMetadataLike;
  customMetadata?: Record<string, string>;
}

export interface R2ObjectLike {
  key: string;
  size: number;
  etag?: string;
}

/**
 * Minimal structural interface for Cloudflare R2Bucket binding.
 * Structurally compatible with @cloudflare/workers-types R2Bucket.
 */
export interface R2BucketLike {
  put(
    key: string,
    value: ReadableStream | ArrayBuffer | ArrayBufferView | string | null | Blob,
    options?: R2PutOptionsLike
  ): Promise<R2ObjectLike | null>;
  get?(key: string): Promise<{
    arrayBuffer(): Promise<ArrayBuffer>;
    text(): Promise<string>;
    size: number;
    httpMetadata?: R2HttpMetadataLike;
    customMetadata?: Record<string, string>;
  } | null>;
  delete?(keys: string | string[]): Promise<void>;
}

/**
 * Cloudflare Pages Functions environment bindings for PRESSLAB backend.
 * Keep all secret tokens/URLs strictly in server-side Cloudflare env/secrets.
 */
export interface Env {
  ALLOWED_ORIGIN?: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
  SHEETS_WEBHOOK_URL?: string;
  SHEETS_WEBHOOK_SECRET?: string;
  ORDERS_KV?: KVNamespaceLike;
  ARTWORKS_BUCKET?: R2BucketLike;
}

export type GarmentType = 'tshirt' | 'longsleeve';

export type GarmentSize = 'S' | 'M' | 'L' | 'XL' | 'XXL';

export type BlankColor = 'black' | 'graphite' | 'silver' | 'white';

export type GarmentSide = 'front' | 'back';

export type DpiStatus = 'OK' | 'WARN' | 'FAIL';

export type OrderStatus = 'PENDING' | 'SENT' | 'TG_FAILED';

export type DeliveryMethod =
  | 'np_branch'
  | 'np_locker'
  | 'np_courier'
  | 'ukrposhta'
  | 'pickup';

export type PaymentMethod = 'full' | 'prepay' | 'cod';

export interface DeliveryDetails {
  city?: string;
  branchOrLocker?: string;
  address?: string;
}

export type AllowedArtworkMime = 'image/png' | 'image/jpeg' | 'image/webp' | 'image/svg+xml';

export interface ArtworkKnockoutPayload {
  enabled: boolean;
  tolerance: number;
  softness: number;
  strength: number;
  knockedOutPct: number;
}

export interface ArtworkVignettePayload {
  shape: 'off' | 'radial' | 'box' | 'bottom';
  strength: number;
  feather: number;
}

export interface ArtworkUpscalePayload {
  factor: 1 | 2 | 4;
  sharpness: number;
  engine: 'ai' | 'classic';
}

export interface ArtworkPrintPayload {
  side: GarmentSide;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  isVector: boolean;
  naturalPxW: number;
  naturalPxH: number;
  effectivePxW: number;
  effectivePxH: number;
  widthMm: number;
  heightMm: number;
  rotationDeg: number;
  scale: number;
  offsetNx: number;
  offsetNy: number;
  dpi: number;
  status: DpiStatus;
  outOfSafeZone: boolean;
  knockout?: ArtworkKnockoutPayload;
  vignette?: ArtworkVignettePayload;
  upscale?: ArtworkUpscalePayload;
  /** True when the uploaded artwork file was rendered with editor effects (lossless PNG/WebP with alpha). */
  processed?: boolean;
}

export interface OrderCustomerPayload {
  contactName: string;
  email: string;
  phone: string;
  deliveryOrCity: string;
  comment: string;
}

export interface OrderGarmentPayload {
  type: GarmentType;
  label?: string;
  modelName?: string;
  blankColor: BlankColor;
  blankColorLabel?: string;
  size: GarmentSize;
  printCount?: 1 | 2;
  sidesLabel?: string;
}

export interface OrderPricingPayload {
  currency: 'UAH';
  quantity: number;
  unitUah?: number;
  discountPct?: number;
  totalUah: number;
  estimatedMeters?: number;
  isClientEstimate?: boolean;
}

export interface OrderPayload {
  schemaVersion: 1;
  clientOrderId: string;
  idempotencyKey: string;
  createdAtIso: string;
  source: 'presslab-web';
  customer: OrderCustomerPayload;
  delivery_method?: DeliveryMethod;
  delivery_details?: DeliveryDetails;
  payment_method?: PaymentMethod;
  terms_accepted?: boolean;
  garment: OrderGarmentPayload;
  prints: {
    front: ArtworkPrintPayload | null;
    back: ArtworkPrintPayload | null;
  };
  pricing: OrderPricingPayload;
  itemsCount?: number;
  meters?: number;
  filmType?: 'cold-matte' | 'hot-peel' | 'reflective';
  urgency?: 'standard' | 'express';
  totalUah?: number;
}

export interface ValidatedOrderPayload extends OrderPayload {
  activeSides: GarmentSide[];
  printCount: 1 | 2;
  clientReportedTotalUah: number | null;
}

export interface ServerPricingResult {
  currency: 'UAH';
  garmentType: GarmentType;
  printCount: 1 | 2;
  activeSides: GarmentSide[];
  quantity: number;
  basePrintUah: number;
  garmentSurchargeUah: number;
  rawUnitUah: number;
  discountPct: number;
  unitUah: number;
  totalUah: number;
  clientTotalUah: number | null;
  priceDeltaUah: number | null;
  priceMismatch: boolean;
}

export interface OrderSheetRow {
  orderId: string;
  createdAtIso: string;
  status: OrderStatus;
  source: string;
  garmentType: GarmentType;
  garmentLabel: string;
  size: GarmentSize;
  color: BlankColor;
  sides: string;
  printCount: 1 | 2;
  quantity: number;
  unitUah: number;
  discountPct: number;
  serverTotalUah: number;
  clientTotalUah: number | '';
  priceMismatch: boolean;
  contactName: string;
  email: string;
  phone: string;
  deliveryOrCity: string;
  deliveryMethod?: string;
  deliveryDetails?: string;
  paymentMethod?: string;
  comment: string;
  frontFile: string;
  frontStorageKey: string;
  backFile: string;
  backStorageKey: string;
  idempotencyKey: string;
  telegramError?: string;
}

export type OrderValidationResult =
  | {
      ok: true;
      value: ValidatedOrderPayload;
    }
  | {
      ok: false;
      error: string;
      fieldErrors: Record<string, string>;
    };

export interface VerifiedFileInfo {
  side: GarmentSide;
  originalName: string;
  safeName: string;
  mimeType: AllowedArtworkMime;
  extension: '.png' | '.jpg' | '.webp' | '.svg';
  sizeBytes: number;
  isVector: boolean;
  sha256: string;
}

export interface StoredArtworkResult extends VerifiedFileInfo {
  stored: boolean;
  storage: 'r2' | 'none';
  key: string | null;
  fallbackReason?: 'r2_not_bound';
}

export type FileCheckErrorCode =
  | 'empty'
  | 'too_large'
  | 'invalid_signature'
  | 'unsupported_type'
  | 'mime_mismatch'
  | 'svg_disallowed'
  | 'unsafe_svg'
  | 'storage_error';

export type FileProcessResult =
  | {
      ok: true;
      file: StoredArtworkResult;
    }
  | {
      ok: false;
      side: GarmentSide;
      code: FileCheckErrorCode;
      message: string;
    };
