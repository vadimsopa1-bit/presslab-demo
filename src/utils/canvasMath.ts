import {
  DPI_THRESHOLDS,
  PRINT_ZONES,
  WORKSHOP_ROLL,
  type ConfiguratorView,
  type DpiStatus,
  type PrintZoneId,
  type RunQuantity,
} from '../config/workshopConfig';

export interface SafeZoneRect {
  x: number;
  y: number;
  w: number;
  h: number;
  widthMm: number;
  heightMm: number;
  pxPerMm: number;
}

export interface PrintTransform {
  x: number;
  y: number;
  scale: number;
  rotationDeg: number;
}

export interface EffectiveDpiResult {
  dpi: number;
  status: DpiStatus;
  widthMm: number;
  heightMm: number;
  outOfSafeZone: boolean;
}

export function computeSafeZoneRect(
  canvasW: number,
  canvasH: number,
  view: ConfiguratorView,
  zoneId: PrintZoneId
): SafeZoneRect {
  if (view === 'roll') {
    const padX = 52;
    const padTop = 44;
    const padBottom = 32;
    const availW = Math.max(120, canvasW - padX * 2);
    const availH = Math.max(120, canvasH - padTop - padBottom);
    const pxPerMm = Math.min(
      availW / WORKSHOP_ROLL.widthMm,
      availH / WORKSHOP_ROLL.heightMm
    );
    const w = WORKSHOP_ROLL.widthMm * pxPerMm;
    const h = WORKSHOP_ROLL.heightMm * pxPerMm;
    const x = (canvasW - w) / 2;
    const y = padTop + (availH - h) / 2;
    return {
      x,
      y,
      w,
      h,
      widthMm: WORKSHOP_ROLL.widthMm,
      heightMm: WORKSHOP_ROLL.heightMm,
      pxPerMm,
    };
  }

  const zone = PRINT_ZONES[zoneId];
  const baseUnit = Math.min(canvasW * 0.9, canvasH * 0.88);
  const w = baseUnit * zone.normW;
  const h = baseUnit * zone.normH;
  const x = canvasW * 0.5 - w / 2 + (zone.normX - 0.5) * baseUnit;
  const y = canvasH * 0.5 - h / 2 + (zone.normY - 0.5) * baseUnit;
  const pxPerMm = Math.min(w / zone.widthMm, h / zone.heightMm);

  return {
    x,
    y,
    w,
    h,
    widthMm: zone.widthMm,
    heightMm: zone.heightMm,
    pxPerMm,
  };
}

export function createCenteredTransform(zone: SafeZoneRect): PrintTransform {
  return {
    x: zone.x + zone.w / 2,
    y: zone.y + zone.h / 2,
    scale: 1,
    rotationDeg: 0,
  };
}

export function getPrintDrawDimensions(
  zone: SafeZoneRect,
  sourcePxW: number,
  sourcePxH: number,
  scale: number
): { drawW: number; drawH: number } {
  const safeW = Math.max(1, sourcePxW);
  const safeH = Math.max(1, sourcePxH);
  const fitFactor = Math.min((zone.w * 0.72) / safeW, (zone.h * 0.72) / safeH);
  return {
    drawW: safeW * fitFactor * scale,
    drawH: safeH * fitFactor * scale,
  };
}

export function isPrintOutOfSafeZone(
  transform: PrintTransform,
  drawW: number,
  drawH: number,
  zone: SafeZoneRect
): boolean {
  const rad = (transform.rotationDeg * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  const bboxW = drawW * cos + drawH * sin;
  const bboxH = drawW * sin + drawH * cos;
  const tol = 2;

  return (
    transform.x - bboxW / 2 < zone.x - tol ||
    transform.x + bboxW / 2 > zone.x + zone.w + tol ||
    transform.y - bboxH / 2 < zone.y - tol ||
    transform.y + bboxH / 2 > zone.y + zone.h + tol
  );
}

export function computeEffectiveDpi(params: {
  sourcePxW: number;
  sourcePxH: number;
  isVector: boolean;
  drawW: number;
  drawH: number;
  zone: SafeZoneRect;
  transform: PrintTransform;
}): EffectiveDpiResult {
  const { sourcePxW, sourcePxH, isVector, drawW, drawH, zone, transform } = params;
  const widthMm = Math.max(1, Math.round(drawW / Math.max(0.01, zone.pxPerMm)));
  const heightMm = Math.max(1, Math.round(drawH / Math.max(0.01, zone.pxPerMm)));
  const outOfSafeZone = isPrintOutOfSafeZone(transform, drawW, drawH, zone);

  let dpi = 300;
  if (!isVector) {
    const widthIn = Math.max(0.1, widthMm / 25.4);
    const heightIn = Math.max(0.1, heightMm / 25.4);
    dpi = Math.round(Math.min(sourcePxW / widthIn, sourcePxH / heightIn));
  }

  let status: DpiStatus = 'OK';
  if (dpi < DPI_THRESHOLDS.warn || outOfSafeZone) {
    status = 'FAIL';
  } else if (dpi < DPI_THRESHOLDS.ok) {
    status = 'WARN';
  }

  return {
    dpi,
    status,
    widthMm,
    heightMm,
    outOfSafeZone,
  };
}

export function calculateRunPriceUah(params: {
  quantity: RunQuantity;
  widthMm: number;
  heightMm: number;
  view: ConfiguratorView;
  printCount?: 1 | 2;
}): { unitUah: number; totalUah: number; discountPct: number } {
  const { quantity, view, printCount = 1 } = params;
  const isTwoPrints = printCount === 2;

  const baseUnit =
    view === 'hoodie'
      ? isTwoPrints
        ? 1050
        : 950
      : view === 'longsleeve'
        ? isTwoPrints
          ? 840
          : 740
        : view === 'tshirt'
          ? isTwoPrints
            ? 700
            : 600
          : isTwoPrints
            ? 220
            : 120;

  const discountPct = quantity === 20 ? 18 : quantity === 5 ? 9 : 0;
  const unitUah = Math.round(baseUnit * (1 - discountPct / 100));
  return {
    unitUah,
    totalUah: unitUah * quantity,
    discountPct,
  };
}

export function hitTestRotatedPrint(
  px: number,
  py: number,
  transform: PrintTransform,
  drawW: number,
  drawH: number
): boolean {
  const dx = px - transform.x;
  const dy = py - transform.y;
  const rad = (-transform.rotationDeg * Math.PI) / 180;
  const localX = dx * Math.cos(rad) - dy * Math.sin(rad);
  const localY = dx * Math.sin(rad) + dy * Math.cos(rad);
  return Math.abs(localX) <= drawW / 2 + 8 && Math.abs(localY) <= drawH / 2 + 8;
}

export function getCornerHandlePositions(
  transform: PrintTransform,
  drawW: number,
  drawH: number
): { scaleHandle: { x: number; y: number }; rotateHandle: { x: number; y: number } } {
  const rad = (transform.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const rotatePoint = (lx: number, ly: number) => ({
    x: transform.x + lx * cos - ly * sin,
    y: transform.y + lx * sin + ly * cos,
  });

  return {
    scaleHandle: rotatePoint(drawW / 2, drawH / 2),
    rotateHandle: rotatePoint(0, -drawH / 2 - 26),
  };
}
