export type ConfiguratorView = 'roll' | 'tshirt' | 'longsleeve' | 'hoodie';

export type GarmentTypeId = 'tshirt' | 'longsleeve';

export type PrintZoneId = 'chest' | 'back' | 'sleeve';

export type BlankColorId = 'black' | 'graphite' | 'silver' | 'white';

export type DpiStatus = 'OK' | 'WARN' | 'FAIL';

export type RunQuantity = 1 | 5 | 20;

export interface ZoneSpec {
  id: PrintZoneId;
  label: string;
  widthMm: number;
  heightMm: number;
  maxPrintMm: number;
  /** Normalized offset inside the garment silhouette (0..1) */
  normX: number;
  normY: number;
  normW: number;
  normH: number;
}

export interface BlankColorOption {
  id: BlankColorId;
  label: string;
  hex: string;
  stroke: string;
  labelOnGarment: string;
}

export interface DemoArtwork {
  id: string;
  label: string;
  zoneHint: PrintZoneId;
  src: string;
  sourcePxW: number;
  sourcePxH: number;
  isVector: boolean;
}

export const WORKSHOP_ROLL = {
  widthMm: 580,
  heightMm: 700,
  marginMm: 10,
  meterBasePriceUah: 350,
} as const;

export const DPI_THRESHOLDS = {
  /** 160+ DPI prints crisp and clean on textured cotton DTF garments */
  ok: 160,
  /** 90–159 DPI stays naturally printable for photos/vintage art without fake AI mush */
  warn: 90,
} as const;

export const DPI_STATUS_LABELS: Record<DpiStatus, string> = {
  OK: 'Чітко',
  WARN: 'Норма',
  FAIL: 'Замало',
};

export const RUN_QUANTITIES: RunQuantity[] = [1, 5, 20];

export type GarmentSizeId = 'S' | 'M' | 'L' | 'XL' | 'XXL';

export interface GarmentSizeSpec {
  id: GarmentSizeId;
  widthCm: number;
  lengthCm: number;
  shoulderSleeveCm: number;
  heightRange: string;
}

export interface GarmentTypeSpec {
  id: GarmentTypeId;
  label: string;
  modelName: string;
  genitivePlural: string;
  blankPriceUah: number;
  onePrintPriceUah: number;
  twoPrintsPriceUah: number;
  fabricNote: string;
  sleeveMeasureLabel: string;
}

export const GARMENT_TYPES: GarmentTypeSpec[] = [
  {
    id: 'tshirt',
    label: 'Футболка',
    modelName: 'Gildan Softstyle® Midweight 65000',
    genitivePlural: 'футболок',
    blankPriceUah: 600,
    onePrintPriceUah: 600,
    twoPrintsPriceUah: 700,
    fabricNote: 'Gildan Softstyle® Midweight 65000 · 183 г/м² (білі 180 г/м²) · заміри в см',
    sleeveMeasureLabel: 'Від центру горловини до краю рукава',
  },
  {
    id: 'longsleeve',
    label: 'Лонгслів',
    modelName: 'Unisex Heavy Cotton Longsleeve',
    genitivePlural: 'лонгслівів',
    blankPriceUah: 740,
    onePrintPriceUah: 740,
    twoPrintsPriceUah: 840,
    fabricNote: 'Unisex Regular · щільна бавовна 240 г/м² · заміри в см',
    sleeveMeasureLabel: 'Довжина рукава',
  },
];

/** Official Gildan Softstyle® Midweight 65000 flat garment size chart (cm, ±1 cm) */
export const GARMENT_SIZES: GarmentSizeSpec[] = [
  { id: 'S', widthCm: 46, lengthCm: 71, shoulderSleeveCm: 41, heightRange: '160–170 см' },
  { id: 'M', widthCm: 51, lengthCm: 74, shoulderSleeveCm: 45, heightRange: '170–177 см' },
  { id: 'L', widthCm: 56, lengthCm: 76, shoulderSleeveCm: 49, heightRange: '177–184 см' },
  { id: 'XL', widthCm: 61, lengthCm: 79, shoulderSleeveCm: 52, heightRange: '184–191 см' },
  { id: 'XXL', widthCm: 66, lengthCm: 81, shoulderSleeveCm: 56, heightRange: '191+ см' },
];

export const LONGSLEEVE_SIZES: GarmentSizeSpec[] = [
  { id: 'S', widthCm: 52, lengthCm: 70, shoulderSleeveCm: 62, heightRange: '160–170 см' },
  { id: 'M', widthCm: 55, lengthCm: 72, shoulderSleeveCm: 64, heightRange: '170–177 см' },
  { id: 'L', widthCm: 58, lengthCm: 75, shoulderSleeveCm: 66, heightRange: '177–184 см' },
  { id: 'XL', widthCm: 61, lengthCm: 77, shoulderSleeveCm: 68, heightRange: '184–191 см' },
  { id: 'XXL', widthCm: 64, lengthCm: 80, shoulderSleeveCm: 70, heightRange: '191+ см' },
];

export function getSizeChartForGarment(garmentType: GarmentTypeId): GarmentSizeSpec[] {
  return garmentType === 'longsleeve' ? LONGSLEEVE_SIZES : GARMENT_SIZES;
}

export const PRINT_ZONES: Record<PrintZoneId, ZoneSpec> = {
  chest: {
    id: 'chest',
    label: 'Груди',
    widthMm: 280,
    heightMm: 320,
    maxPrintMm: 320,
    normX: 0.5,
    normY: 0.43,
    normW: 0.34,
    normH: 0.36,
  },
  back: {
    id: 'back',
    label: 'Спина',
    widthMm: 340,
    heightMm: 420,
    maxPrintMm: 420,
    normX: 0.5,
    normY: 0.46,
    normW: 0.41,
    normH: 0.45,
  },
  sleeve: {
    id: 'sleeve',
    label: 'Рукав',
    widthMm: 95,
    heightMm: 260,
    maxPrintMm: 260,
    normX: 0.25,
    normY: 0.36,
    normW: 0.14,
    normH: 0.34,
  },
};

export const BLANK_COLORS: BlankColorOption[] = [
  {
    id: 'black',
    label: 'Чорний',
    hex: '#0B0C0E',
    stroke: '#25272E',
    labelOnGarment: '#C2C5CB',
  },
  {
    id: 'graphite',
    label: 'Графіт',
    hex: '#2D3036',
    stroke: '#4B4F57',
    labelOnGarment: '#D4D6DB',
  },
  {
    id: 'silver',
    label: 'Сріблястий',
    hex: '#92969E',
    stroke: '#6D7179',
    labelOnGarment: '#111317',
  },
  {
    id: 'white',
    label: 'Білий',
    hex: '#F5F5F7',
    stroke: '#C4C7CE',
    labelOnGarment: '#2D3036',
  },
];

export const DEMO_ARTWORKS: DemoArtwork[] = [
  {
    id: 'demo-back-spec',
    label: 'Формат A3 · Спина',
    zoneHint: 'back',
    src: '/demo/kinetic-type.svg',
    sourcePxW: 3500,
    sourcePxH: 2100,
    isVector: true,
  },
  {
    id: 'demo-chest-crest',
    label: 'Емблема · Груди',
    zoneHint: 'chest',
    src: '/demo/kyiv-heritage-crest.svg',
    sourcePxW: 3600,
    sourcePxH: 3600,
    isVector: true,
  },
  {
    id: 'demo-chest-badge',
    label: 'Бейдж · Центр',
    zoneHint: 'chest',
    src: '/demo/cobalt-wave-badge.svg',
    sourcePxW: 3200,
    sourcePxH: 2100,
    isVector: true,
  },
  {
    id: 'demo-back-vertical',
    label: 'Вертикальний · A4',
    zoneHint: 'back',
    src: '/demo/botanical-mono.svg',
    sourcePxW: 2800,
    sourcePxH: 3400,
    isVector: true,
  },
  {
    id: 'demo-sleeve-tag',
    label: 'Бірка · Комір / Рукав',
    zoneHint: 'sleeve',
    src: '/demo/safety-stripe.svg',
    sourcePxW: 1200,
    sourcePxH: 740,
    isVector: true,
  },
  {
    id: 'demo-chest-stamp',
    label: 'Штамп · Груди',
    zoneHint: 'chest',
    src: '/demo/mountain-stamp.svg',
    sourcePxW: 2400,
    sourcePxH: 2000,
    isVector: true,
  },
];
