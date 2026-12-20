import type {
  BlankColorId,
  ConfiguratorView,
  DpiStatus,
  GarmentSizeId,
  GarmentTypeId,
  PrintZoneId,
  RunQuantity,
} from '../config/workshopConfig';

export type WorkspaceView = 'roll' | 'tshirt' | 'hoodie';

export type FilmType = 'cold-matte' | 'hot-peel' | 'reflective';

export type UrgencyTier = 'standard' | 'express';

export type GarmentColor = 'obsidian' | 'white' | 'slate' | 'forest';

export type GarmentSide = 'front' | 'back';

export type OrderStatus = 'local-demo' | 'pending' | 'accepted' | 'rejected';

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

export interface DesignTemplate {
  id: string;
  name: string;
  category: string;
  src: string;
  defaultWidthMm: number;
  defaultHeightMm: number;
  sourcePxW: number;
  sourcePxH: number;
  accentLabel: string;
  isVector?: boolean;
}

export interface SheetItem {
  uid: string;
  templateId: string;
  name: string;
  src: string;
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
  rotation: 0 | 90 | 180 | 270;
  sourcePxW: number;
  sourcePxH: number;
  isVector?: boolean;
  isGenerative?: boolean;
  generativeColor?: string;
}

/** Legacy roll-order shape kept for backward compatibility with existing localStorage records. */
export interface DemoOrderRecord {
  id: string;
  createdAt: string;
  companyName: string;
  contactName: string;
  email: string;
  phone: string;
  comment: string;
  meters: number;
  itemsCount: number;
  filmType: FilmType;
  urgency: UrgencyTier;
  totalUah: number;
}

export interface ArtworkKnockoutSpec {
  enabled: boolean;
  tolerance: number;
  softness: number;
  strength: number;
  knockedOutPct: number;
}

export interface ArtworkVignetteSpec {
  shape: 'off' | 'radial' | 'box' | 'bottom';
  strength: number;
  feather: number;
}

export interface ArtworkUpscaleSpec {
  factor: 1 | 2 | 4;
  sharpness: number;
  engine: 'ai' | 'classic';
}

export interface ArtworkPrintSpec {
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
  knockout: ArtworkKnockoutSpec;
  vignette: ArtworkVignetteSpec;
  upscale: ArtworkUpscaleSpec;
  /** True when the uploaded artwork file was rendered with editor effects (lossless PNG with alpha). */
  processed?: boolean;
}

export interface OrderGarmentSpec {
  type: GarmentTypeId;
  label: string;
  modelName: string;
  blankColor: BlankColorId;
  blankColorLabel: string;
  size: GarmentSizeId;
  printCount: 1 | 2;
  sidesLabel: string;
}

export interface OrderPricingEstimate {
  currency: 'UAH';
  quantity: number;
  unitUah: number;
  discountPct: number;
  totalUah: number;
  estimatedMeters: number;
  /** Always advisory on client; backend must recompute authoritative totals. */
  isClientEstimate: true;
}

export interface PrintBriefPayload {
  view: ConfiguratorView;
  zone: PrintZoneId;
  blankColor: BlankColorId;
  blankColorLabel: string;
  garmentType: GarmentTypeId;
  garmentLabel: string;
  modelName: string;
  size: GarmentSizeId;
  printCount: 1 | 2;
  sidesLabel: string;
  artworkLabel: string;
  widthMm: number;
  heightMm: number;
  meters: number;
  quantity: number;
  unitUah: number;
  discountPct: number;
  dpi: number;
  status: DpiStatus;
  totalUah: number;
  prints: {
    front: ArtworkPrintSpec | null;
    back: ArtworkPrintSpec | null;
  };
  /** Live File references ready for FormData upload (never serialized to JSON/localStorage). */
  artworkFiles?: Partial<Record<GarmentSide, File>>;
  /** Optional rendered garment preview mockups (`mockup_front`, `mockup_back`) for FormData upload. */
  mockupFiles?: Partial<Record<GarmentSide, File>>;
}

export interface OrderCustomerContact {
  contactName: string;
  email: string;
  phone: string;
  deliveryOrCity: string;
  comment: string;
  deliveryMethod?: DeliveryMethod;
  deliveryDetails?: DeliveryDetails;
  paymentMethod?: PaymentMethod;
  termsAccepted?: boolean;
}

export interface OrderCustomerErrors {
  contactName?: string;
  email?: string;
  phone?: string;
  deliveryOrCity?: string;
  deliveryMethod?: string;
  deliveryCity?: string;
  deliveryBranch?: string;
  deliveryAddress?: string;
  paymentMethod?: string;
  termsAccepted?: string;
  comment?: string;
}

export interface OrderSubmissionPayload {
  schemaVersion: 1;
  clientOrderId: string;
  idempotencyKey: string;
  createdAtIso: string;
  source: 'presslab-web';
  customer: OrderCustomerContact;
  delivery_method?: DeliveryMethod;
  delivery_details?: DeliveryDetails;
  payment_method?: PaymentMethod;
  terms_accepted?: boolean;
  garment: OrderGarmentSpec | null;
  prints: {
    front: ArtworkPrintSpec | null;
    back: ArtworkPrintSpec | null;
  };
  pricing: OrderPricingEstimate;
  /** Legacy compatibility summary for existing consumers/webhooks. */
  itemsCount: number;
  meters: number;
  filmType: FilmType;
  urgency: UrgencyTier;
  totalUah: number;
}

export interface OrderRecord {
  id: string;
  createdAt: string;
  createdAtIso: string;
  status: OrderStatus;
  source: 'api' | 'local-demo';
  companyName: string;
  contactName: string;
  email: string;
  phone: string;
  comment: string;
  meters: number;
  itemsCount: number;
  filmType: FilmType;
  urgency: UrgencyTier;
  totalUah: number;
  garment?: OrderGarmentSpec | null;
  prints?: {
    front: ArtworkPrintSpec | null;
    back: ArtworkPrintSpec | null;
  };
  pricing?: OrderPricingEstimate;
  deliveryMethod?: DeliveryMethod;
  deliveryDetails?: DeliveryDetails;
  paymentMethod?: PaymentMethod;
  /** Authoritative delivery status returned by /api/orders ('SENT' | 'TG_FAILED'). */
  serverStatus?: 'SENT' | 'TG_FAILED';
}

export type OrderSubmitResult =
  | {
      ok: true;
      order: OrderRecord;
      mode: 'api' | 'local-demo';
      serverStatus?: 'SENT' | 'TG_FAILED';
    }
  | {
      ok: false;
      error: string;
      statusCode?: number;
      fieldErrors?: OrderCustomerErrors;
    };

