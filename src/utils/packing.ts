import type { SheetItem } from '../types/presslab';

export interface PackingOptions {
  rollWidthMm?: number;
  marginMm?: number;
  gapMm?: number;
  allowRotate?: boolean;
}

export interface SheetMetrics {
  usedLengthMm: number;
  usedMeters: number;
  totalAreaMm2: number;
  rollAreaMm2: number;
  efficiencyPct: number;
  overlapsCount: number;
  outOfBoundsCount: number;
}

export function getOrientedSize(item: Pick<SheetItem, 'widthMm' | 'heightMm' | 'rotation'>): {
  w: number;
  h: number;
} {
  const isRotated = item.rotation === 90 || item.rotation === 270;
  return isRotated
    ? { w: item.heightMm, h: item.widthMm }
    : { w: item.widthMm, h: item.heightMm };
}

/**
 * Deterministic shelf bin-packer tailored for 580mm DTF gang sheets.
 * Sorts items tallest-first to minimize vertical waste and optionally rotates
 * wide items 90° when that fits the current shelf or reduces height.
 */
export function autoPackSheet(
  items: SheetItem[],
  options: PackingOptions = {}
): SheetItem[] {
  const rollWidth = options.rollWidthMm ?? 580;
  const margin = options.marginMm ?? 10;
  const gap = options.gapMm ?? 12;
  const allowRotate = options.allowRotate ?? true;
  const maxUsableWidth = Math.max(50, rollWidth - margin * 2);

  if (items.length === 0) {
    return [];
  }

  const normalized = items.map((item) => {
    let rotation: 0 | 90 | 180 | 270 = item.rotation === 90 || item.rotation === 270 ? 90 : 0;
    const origW = item.widthMm;
    const origH = item.heightMm;

    if (allowRotate) {
      const fitsNormal = origW <= maxUsableWidth;
      const fitsRotated = origH <= maxUsableWidth;
      if (!fitsNormal && fitsRotated) {
        rotation = 90;
      } else if (fitsNormal && fitsRotated && origH > origW) {
        // Prefer landscape orientation to reduce shelf height
        rotation = 90;
      } else {
        rotation = 0;
      }
    }

    const eff = getOrientedSize({ widthMm: origW, heightMm: origH, rotation });
    return {
      item: { ...item, rotation },
      effW: eff.w,
      effH: eff.h,
    };
  });

  // Sort tallest first, then widest first, then stable uid tie-breaker
  normalized.sort((a, b) => {
    if (b.effH !== a.effH) return b.effH - a.effH;
    if (b.effW !== a.effW) return b.effW - a.effW;
    return a.item.uid.localeCompare(b.item.uid);
  });

  const shelves: Array<{ y: number; height: number; cursorX: number }> = [];
  const placed: SheetItem[] = [];

  for (const entry of normalized) {
    const { item, effW, effH } = entry;

    // Try to fit into an existing shelf with minimal wasted vertical space
    let bestShelfIndex = -1;
    let bestHeightWaste = Number.POSITIVE_INFINITY;

    for (let i = 0; i < shelves.length; i++) {
      const shelf = shelves[i];
      const remainingW = rollWidth - margin - shelf.cursorX;
      if (effW <= remainingW && effH <= shelf.height) {
        const waste = shelf.height - effH;
        if (waste < bestHeightWaste) {
          bestHeightWaste = waste;
          bestShelfIndex = i;
        }
      }
    }

    if (bestShelfIndex !== -1) {
      const shelf = shelves[bestShelfIndex];
      placed.push({
        ...item,
        xMm: Math.round(shelf.cursorX),
        yMm: Math.round(shelf.y),
      });
      shelf.cursorX += effW + gap;
    } else {
      const nextY =
        shelves.length === 0
          ? margin
          : shelves[shelves.length - 1].y + shelves[shelves.length - 1].height + gap;
      shelves.push({
        y: nextY,
        height: effH,
        cursorX: margin + effW + gap,
      });
      placed.push({
        ...item,
        xMm: Math.round(margin),
        yMm: Math.round(nextY),
      });
    }
  }

  return placed;
}

export function rectsOverlap(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number }
): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function calculateSheetMetrics(
  items: SheetItem[],
  rollWidthMm = 580,
  marginMm = 10
): SheetMetrics {
  if (items.length === 0) {
    return {
      usedLengthMm: 0,
      usedMeters: 0,
      totalAreaMm2: 0,
      rollAreaMm2: 0,
      efficiencyPct: 0,
      overlapsCount: 0,
      outOfBoundsCount: 0,
    };
  }

  let maxBottomMm = 0;
  let totalAreaMm2 = 0;
  let outOfBoundsCount = 0;
  const boxes = items.map((item) => {
    const { w, h } = getOrientedSize(item);
    const box = { x: item.xMm, y: item.yMm, w, h };
    if (box.y + box.h > maxBottomMm) {
      maxBottomMm = box.y + box.h;
    }
    totalAreaMm2 += w * h;
    if (
      box.x < marginMm - 1 ||
      box.y < marginMm - 1 ||
      box.x + box.w > rollWidthMm - marginMm + 1
    ) {
      outOfBoundsCount += 1;
    }
    return box;
  });

  let overlapsCount = 0;
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      if (rectsOverlap(boxes[i], boxes[j])) {
        overlapsCount += 1;
      }
    }
  }

  const usedLengthMm = Math.ceil(maxBottomMm + marginMm);
  const usedMeters = Number(Math.max(0.5, usedLengthMm / 1000).toFixed(2));
  const rollAreaMm2 = rollWidthMm * usedLengthMm;
  const rawEfficiency = rollAreaMm2 > 0 ? (totalAreaMm2 / rollAreaMm2) * 100 : 0;

  return {
    usedLengthMm,
    usedMeters,
    totalAreaMm2: Math.round(totalAreaMm2),
    rollAreaMm2: Math.round(rollAreaMm2),
    efficiencyPct: Number(Math.min(100, rawEfficiency).toFixed(1)),
    overlapsCount,
    outOfBoundsCount,
  };
}

export interface DpiCheckResult {
  dpi: number;
  level: 'good' | 'warn' | 'low';
  label: string;
}

export function evaluateItemDpi(item: SheetItem): DpiCheckResult {
  if (item.isVector) {
    return {
      dpi: 300,
      level: 'good',
      label: 'Вектор · 300+ DPI',
    };
  }
  const widthInches = Math.max(0.1, item.widthMm / 25.4);
  const heightInches = Math.max(0.1, item.heightMm / 25.4);
  const dpi = Math.round(Math.min(item.sourcePxW / widthInches, item.sourcePxH / heightInches));

  if (dpi >= 240) {
    return { dpi, level: 'good', label: `${dpi} DPI · Норма` };
  }
  if (dpi >= 150) {
    return { dpi, level: 'warn', label: `${dpi} DPI · Межова` };
  }
  return { dpi, level: 'low', label: `${dpi} DPI · Ризик` };
}
