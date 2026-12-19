/**
 * Pure client-side image editing utilities for the PRESSLAB dual t-shirt configurator:
 * - Color-key background removal (black, white, or custom picked color) with edge flood-fill
 * - Soft feathered vignette blending (radial, rounded box, bottom fade)
 * - Progressive multi-step upscaling with luminance unsharp mask
 */

export type BgRemoveMode = 'off' | 'ai' | 'black' | 'white' | 'custom';
export type VignetteShape = 'off' | 'radial' | 'box' | 'bottom';
export type UpscaleFactor = 1 | 2 | 4;
export type UpscaleEngine = 'ai' | 'classic';
export type AiCutoutQuality = 'isnet_fp16' | 'isnet_quint8';

export interface BgRemoveSettings {
  mode: BgRemoveMode;
  targetHex: string;
  tolerance: number; // 0..140
  softness: number; // 0..70
  edgeOnly: boolean;
  edgeTrimPx: number; // 0..4
  aiModel: AiCutoutQuality;
  dehalo: number; // 0..100 edge color decontamination for AI cutouts
}

export interface VignetteSettings {
  shape: VignetteShape;
  strength: number; // 0..100
  feather: number; // 10..100
}

export interface UpscaleSettings {
  factor: UpscaleFactor;
  sharpness: number; // 0..100
  engine: UpscaleEngine;
}

export interface GarmentKnockoutSettings {
  enabled: boolean;
  /** Color distance threshold matching selected shirt color (0..120) */
  tolerance: number;
  /** Smooth feather ramp so gradients dissolve naturally into the cotton fabric (5..90) */
  softness: number;
  /** Maximum transparency strength on matched garment color (0..100) */
  strength: number;
}

export interface PrintEditorState {
  bgRemove: BgRemoveSettings;
  knockout: GarmentKnockoutSettings;
  vignette: VignetteSettings;
  upscale: UpscaleSettings;
  showOriginal: boolean;
}

export const DEFAULT_PRINT_EDITOR_STATE: PrintEditorState = {
  bgRemove: {
    mode: 'off',
    targetHex: '#000000',
    tolerance: 42,
    softness: 24,
    edgeOnly: true,
    edgeTrimPx: 0,
    aiModel: 'isnet_fp16',
    dehalo: 40,
  },
  knockout: {
    enabled: false,
    tolerance: 28,
    softness: 32,
    strength: 100,
  },
  vignette: {
    shape: 'off',
    strength: 75,
    feather: 55,
  },
  upscale: {
    factor: 1,
    sharpness: 38,
    engine: 'classic',
  },
  showOriginal: false,
};

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export const MAX_UPSCALE_DIMENSION = 2400;

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function hexToRgb(hex: string): RgbColor {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return { r: Number.isNaN(r) ? 0 : r, g: Number.isNaN(g) ? 0 : g, b: Number.isNaN(b) ? 0 : b };
  }
  const num = parseInt(clean.slice(0, 6), 16);
  if (Number.isNaN(num)) return { r: 0, g: 0, b: 0 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function resolveBgTargetRgb(settings: BgRemoveSettings): RgbColor | null {
  if (settings.mode === 'off' || settings.mode === 'ai') return null;
  if (settings.mode === 'black') return { r: 0, g: 0, b: 0 };
  if (settings.mode === 'white') return { r: 255, g: 255, b: 255 };
  return hexToRgb(settings.targetHex);
}

/** Perceptually weighted Euclidean RGB distance. */
export function colorDistance(a: RgbColor, b: RgbColor): number {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  const rMean = (a.r + b.r) * 0.5;
  const wr = 2 + rMean / 256;
  const wg = 4;
  const wb = 2 + (255 - rMean) / 256;
  return Math.sqrt(wr * dr * dr + wg * dg * dg + wb * db * db) * 0.58;
}

/** Maps a color distance to an opacity multiplier in [0..1]. */
export function computeKeyAlphaFactor(
  distance: number,
  tolerance: number,
  softness: number
): number {
  const tol = Math.max(0, tolerance);
  const soft = Math.max(0.001, softness);
  if (distance <= tol) return 0;
  if (distance >= tol + soft) return 1;
  const t = (distance - tol) / soft;
  return t * t * (3 - 2 * t);
}

/**
 * Pure pixel-array background removal (safe for Node unit tests without DOM).
 * Mutates `data` in place (RGBA Uint8ClampedArray).
 */
export function applyColorKeyToPixels(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  settings: BgRemoveSettings
): void {
  const target = resolveBgTargetRgb(settings);
  if (!target || width <= 0 || height <= 0) return;

  const total = width * height;
  const tolerance = clamp(settings.tolerance, 0, 180);
  const softness = clamp(settings.softness, 0, 90);
  const maxMatchDist = tolerance + softness;

  if (!settings.edgeOnly) {
    for (let i = 0; i < total; i++) {
      const idx = i * 4;
      const a = data[idx + 3];
      if (a === 0) continue;
      const dist = colorDistance(
        { r: data[idx], g: data[idx + 1], b: data[idx + 2] },
        target
      );
      const factor = computeKeyAlphaFactor(dist, tolerance, softness);
      if (factor < 1) {
        data[idx + 3] = Math.round(a * factor);
      }
    }
  } else {
    const visited = new Uint8Array(total);
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;

    const trySeed = (x: number, y: number) => {
      const p = y * width + x;
      if (visited[p]) return;
      const idx = p * 4;
      if (data[idx + 3] < 8) {
        visited[p] = 1;
        queue[tail++] = p;
        return;
      }
      const dist = colorDistance(
        { r: data[idx], g: data[idx + 1], b: data[idx + 2] },
        target
      );
      if (dist <= maxMatchDist) {
        visited[p] = 1;
        queue[tail++] = p;
      }
    };

    for (let x = 0; x < width; x++) {
      trySeed(x, 0);
      if (height > 1) trySeed(x, height - 1);
    }
    for (let y = 1; y < height - 1; y++) {
      trySeed(0, y);
      if (width > 1) trySeed(width - 1, y);
    }

    while (head < tail) {
      const p = queue[head++];
      const idx = p * 4;
      const a = data[idx + 3];
      const dist = colorDistance(
        { r: data[idx], g: data[idx + 1], b: data[idx + 2] },
        target
      );

      if (a > 0) {
        const factor = computeKeyAlphaFactor(dist, tolerance, softness);
        if (factor < 1) {
          data[idx + 3] = Math.round(a * factor);
        }
      }

      if (a < 8 || dist <= tolerance + softness * 0.45) {
        const x = p % width;
        const y = (p - x) / width;
        if (x > 0 && !visited[p - 1]) {
          visited[p - 1] = 1;
          queue[tail++] = p - 1;
        }
        if (x + 1 < width && !visited[p + 1]) {
          visited[p + 1] = 1;
          queue[tail++] = p + 1;
        }
        if (y > 0 && !visited[p - width]) {
          visited[p - width] = 1;
          queue[tail++] = p - width;
        }
        if (y + 1 < height && !visited[p + width]) {
          visited[p + width] = 1;
          queue[tail++] = p + width;
        }
      }
    }
  }

  const trimPasses = Math.round(clamp(settings.edgeTrimPx, 0, 4));
  if (trimPasses > 0) {
    const srcAlpha = new Uint8Array(total);
    for (let pass = 0; pass < trimPasses; pass++) {
      for (let i = 0; i < total; i++) srcAlpha[i] = data[i * 4 + 3];
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const p = y * width + x;
          let minA = srcAlpha[p];
          if (minA === 0) continue;
          if (x > 0) minA = Math.min(minA, srcAlpha[p - 1]);
          if (x + 1 < width) minA = Math.min(minA, srcAlpha[p + 1]);
          if (y > 0) minA = Math.min(minA, srcAlpha[p - width]);
          if (y + 1 < height) minA = Math.min(minA, srcAlpha[p + width]);
          data[p * 4 + 3] = minA;
        }
      }
    }
  }
}

/**
 * Garment-color knockout (fabric show-through):
 * Detects pixels across the ENTIRE artwork whose color matches the selected shirt color
 * (e.g. black on a black tee, white on a white tee) and smoothly fades them transparent
 * so the real cotton breathes through instead of printing a heavy solid sticker.
 * Returns percentage [0..100] of previously visible print area knocked out.
 */
export function applyGarmentKnockoutToPixels(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  garmentHex: string,
  settings: GarmentKnockoutSettings
): { knockedOutPct: number } {
  if (!settings.enabled || settings.strength <= 0 || width <= 0 || height <= 0) {
    return { knockedOutPct: 0 };
  }

  const target = hexToRgb(garmentHex);
  const tolerance = clamp(settings.tolerance, 0, 120);
  const softness = clamp(settings.softness, 5, 90);
  const strength = clamp(settings.strength, 0, 100) / 100;
  const total = width * height;

  let visibleBefore = 0;
  let alphaRemoved = 0;

  for (let i = 0; i < total; i++) {
    const idx = i * 4;
    const a = data[idx + 3];
    if (a < 8) continue;
    visibleBefore += a;

    const dist = colorDistance(
      { r: data[idx], g: data[idx + 1], b: data[idx + 2] },
      target
    );
    const keepFactor = computeKeyAlphaFactor(dist, tolerance, softness);
    if (keepFactor < 1) {
      const targetMult = 1 - (1 - keepFactor) * strength;
      const nextA = Math.round(a * targetMult);
      alphaRemoved += a - nextA;
      data[idx + 3] = nextA;
    }
  }

  if (visibleBefore <= 0) return { knockedOutPct: 0 };
  return {
    knockedOutPct: clamp(Math.round((alphaRemoved / visibleBefore) * 100), 0, 100),
  };
}

/**
 * Computes vignette alpha multiplier [0..1] for normalized pixel coords (u, v in [0..1]).
 */
export function computeVignetteAlpha(
  u: number,
  v: number,
  settings: VignetteSettings
): number {
  if (settings.shape === 'off' || settings.strength <= 0) return 1;

  const strength = clamp(settings.strength, 0, 100) / 100;
  const featherNorm = clamp(settings.feather, 10, 100) / 100;

  let edgeFade = 0;

  if (settings.shape === 'radial') {
    const dx = (u - 0.5) * 2;
    const dy = (v - 0.5) * 2;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const inner = Math.max(0.05, 0.96 - featherNorm * 0.72);
    const outer = 1.02;
    if (dist > inner) {
      const t = clamp((dist - inner) / Math.max(0.01, outer - inner), 0, 1);
      edgeFade = t * t * (3 - 2 * t);
    }
  } else if (settings.shape === 'box') {
    const edgeMargin = Math.max(0.04, featherNorm * 0.42);
    const distX = Math.min(u, 1 - u);
    const distY = Math.min(v, 1 - v);
    const tx = clamp(1 - distX / edgeMargin, 0, 1);
    const ty = clamp(1 - distY / edgeMargin, 0, 1);
    const combined = 1 - (1 - tx * tx * (3 - 2 * tx)) * (1 - ty * ty * (3 - 2 * ty));
    edgeFade = clamp(combined, 0, 1);
  } else if (settings.shape === 'bottom') {
    const start = Math.max(0.15, 0.92 - featherNorm * 0.65);
    if (v > start) {
      const t = clamp((v - start) / Math.max(0.01, 1 - start), 0, 1);
      edgeFade = t * t * (3 - 2 * t);
    }
  }

  return clamp(1 - edgeFade * strength, 0, 1);
}

export function applyVignetteToPixels(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  settings: VignetteSettings
): void {
  if (settings.shape === 'off' || settings.strength <= 0 || width <= 0 || height <= 0) return;
  const invW = width > 1 ? 1 / (width - 1) : 1;
  const invH = height > 1 ? 1 / (height - 1) : 1;

  for (let y = 0; y < height; y++) {
    const v = y * invH;
    for (let x = 0; x < width; x++) {
      const u = x * invW;
      const mult = computeVignetteAlpha(u, v, settings);
      if (mult < 1) {
        const idx = (y * width + x) * 4 + 3;
        data[idx] = Math.round(data[idx] * mult);
      }
    }
  }
}

export function computeUpscaleDimensions(
  srcW: number,
  srcH: number,
  factor: UpscaleFactor,
  maxDim = MAX_UPSCALE_DIMENSION
): { w: number; h: number; effectiveFactor: number } {
  const safeW = Math.max(1, Math.round(srcW));
  const safeH = Math.max(1, Math.round(srcH));
  if (factor <= 1) return { w: safeW, h: safeH, effectiveFactor: 1 };

  const targetW = safeW * factor;
  const targetH = safeH * factor;
  const longest = Math.max(targetW, targetH);

  if (longest <= maxDim) {
    return { w: targetW, h: targetH, effectiveFactor: factor };
  }

  const ratio = maxDim / longest;
  const w = Math.max(1, Math.round(targetW * ratio));
  const h = Math.max(1, Math.round(targetH * ratio));
  return {
    w,
    h,
    effectiveFactor: Number(Math.max(w / safeW, h / safeH).toFixed(2)),
  };
}

export function applyUnsharpMask(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  amountPct: number,
  threshold = 5
): void {
  const amount = (clamp(amountPct, 0, 100) / 100) * 1.35;
  if (amount <= 0.01 || width < 3 || height < 3) return;

  const src = new Uint8ClampedArray(data);
  const stride = width * 4;

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * stride + x * 4;
      if (src[idx + 3] < 8) continue;

      for (let c = 0; c < 3; c++) {
        const blur =
          (src[idx - stride - 4 + c] +
            src[idx - stride + c] * 2 +
            src[idx - stride + 4 + c] +
            src[idx - 4 + c] * 2 +
            src[idx + c] * 4 +
            src[idx + 4 + c] * 2 +
            src[idx + stride - 4 + c] +
            src[idx + stride + c] * 2 +
            src[idx + stride + 4 + c]) *
          0.0625;

        const diff = src[idx + c] - blur;
        if (Math.abs(diff) >= threshold) {
          data[idx + c] = clamp(Math.round(src[idx + c] + diff * amount), 0, 255);
        }
      }
    }
  }
}

export function buildUpscaledSourceCanvas(
  source: HTMLImageElement,
  upscale: UpscaleSettings
): HTMLCanvasElement {
  const srcW = Math.max(1, source.naturalWidth || source.width || 1);
  const srcH = Math.max(1, source.naturalHeight || source.height || 1);
  const target = computeUpscaleDimensions(srcW, srcH, upscale.factor);

  const first = document.createElement('canvas');
  first.width = srcW;
  first.height = srcH;
  const fCtx = first.getContext('2d');
  if (!fCtx) return first;
  fCtx.imageSmoothingEnabled = true;
  fCtx.imageSmoothingQuality = 'high';
  fCtx.drawImage(source, 0, 0, srcW, srcH);

  if (upscale.factor <= 1 || (target.w <= srcW && target.h <= srcH)) {
    return first;
  }

  let current = first;
  let curW = srcW;
  let curH = srcH;

  while (curW < target.w || curH < target.h) {
    const nextW = Math.min(target.w, curW * 2);
    const nextH = Math.min(target.h, curH * 2);
    const step = document.createElement('canvas');
    step.width = nextW;
    step.height = nextH;
    const sCtx = step.getContext('2d', { willReadFrequently: true });
    if (!sCtx) break;
    sCtx.imageSmoothingEnabled = true;
    sCtx.imageSmoothingQuality = 'high';
    sCtx.drawImage(current, 0, 0, curW, curH, 0, 0, nextW, nextH);
    current = step;
    curW = nextW;
    curH = nextH;
  }

  if (upscale.sharpness > 0 && curW * curH <= MAX_UPSCALE_DIMENSION * MAX_UPSCALE_DIMENSION) {
    const ctx = current.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      const imgData = ctx.getImageData(0, 0, curW, curH);
      applyUnsharpMask(imgData.data, curW, curH, upscale.sharpness);
      ctx.putImageData(imgData, 0, 0);
    }
  }

  return current;
}

export function applyEdgeTrimAlpha(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  trimPasses: number
): void {
  const passes = Math.round(clamp(trimPasses, 0, 4));
  if (passes <= 0 || width <= 0 || height <= 0) return;
  const total = width * height;
  const srcAlpha = new Uint8Array(total);
  for (let pass = 0; pass < passes; pass++) {
    for (let i = 0; i < total; i++) srcAlpha[i] = data[i * 4 + 3];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const p = y * width + x;
        let minA = srcAlpha[p];
        if (minA === 0) continue;
        if (x > 0) minA = Math.min(minA, srcAlpha[p - 1]);
        if (x + 1 < width) minA = Math.min(minA, srcAlpha[p + 1]);
        if (y > 0) minA = Math.min(minA, srcAlpha[p - width]);
        if (y + 1 < height) minA = Math.min(minA, srcAlpha[p + width]);
        data[p * 4 + 3] = minA;
      }
    }
  }
}

export interface RenderEditedOptions {
  /** Precomputed AI cutout canvas (used when bgRemove.mode === 'ai') */
  aiCutoutCanvas?: HTMLCanvasElement | null;
  /** Precomputed AI upscaled canvas (optional legacy cache) */
  aiUpscaledCanvas?: HTMLCanvasElement | null;
  /** Current selected shirt hex color for fabric knockout (show-through) */
  garmentHex?: string;
  /** Optional edge decontamination hook for AI cutouts */
  decontaminateFn?: (data: Uint8ClampedArray, w: number, h: number, strengthPct: number) => void;
}

export function renderEditedPrintCanvas(
  source: HTMLImageElement,
  editor: PrintEditorState,
  maxPreviewDim = 1000,
  options?: RenderEditedOptions
): { canvas: HTMLCanvasElement; effectiveW: number; effectiveH: number; knockedOutPct: number } {
  const srcW = Math.max(1, source.naturalWidth || source.width || 1);
  const srcH = Math.max(1, source.naturalHeight || source.height || 1);

  const aiCutout = editor.bgRemove.mode === 'ai' ? options?.aiCutoutCanvas ?? null : null;
  const aiUpscaled =
    editor.upscale.engine === 'ai' && editor.upscale.factor > 1
      ? options?.aiUpscaledCanvas ?? null
      : null;

  // Choose highest-fidelity starting canvas available
  const baseDrawable: HTMLCanvasElement | HTMLImageElement = aiUpscaled ?? aiCutout ?? source;
  const baseW =
    baseDrawable instanceof HTMLCanvasElement
      ? baseDrawable.width
      : Math.max(1, baseDrawable.naturalWidth || baseDrawable.width || 1);
  const baseH =
    baseDrawable instanceof HTMLCanvasElement
      ? baseDrawable.height
      : Math.max(1, baseDrawable.naturalHeight || baseDrawable.height || 1);

  const needsClassicUpscale =
    editor.upscale.factor > 1 && editor.upscale.engine === 'classic' && !aiUpscaled;
  const upscaledMeta = aiUpscaled
    ? { w: aiUpscaled.width, h: aiUpscaled.height }
    : needsClassicUpscale
      ? computeUpscaleDimensions(baseW, baseH, editor.upscale.factor)
      : { w: baseW, h: baseH };

  const needsClassicBg =
    editor.bgRemove.mode === 'black' ||
    editor.bgRemove.mode === 'white' ||
    editor.bgRemove.mode === 'custom';
  const needsAiPolish = Boolean(
    aiCutout && (editor.bgRemove.dehalo > 0 || editor.bgRemove.edgeTrimPx > 0)
  );
  const needsKnockout = Boolean(
    editor.knockout?.enabled && editor.knockout.strength > 0 && options?.garmentHex
  );
  const needsVignette = editor.vignette.shape !== 'off' && editor.vignette.strength > 0;
  const needsAiSharpness = Boolean(aiUpscaled && editor.upscale.sharpness > 0);

  let rawCanvas: HTMLCanvasElement;
  if (needsClassicUpscale && baseDrawable instanceof HTMLImageElement) {
    rawCanvas = buildUpscaledSourceCanvas(baseDrawable, editor.upscale);
  } else if (needsClassicUpscale && baseDrawable instanceof HTMLCanvasElement) {
    const tmp = document.createElement('canvas');
    const ratio = Math.min(1, MAX_UPSCALE_DIMENSION / Math.max(upscaledMeta.w, upscaledMeta.h));
    tmp.width = Math.max(1, Math.round(upscaledMeta.w * ratio));
    tmp.height = Math.max(1, Math.round(upscaledMeta.h * ratio));
    const tCtx = tmp.getContext('2d', { willReadFrequently: true });
    if (tCtx) {
      tCtx.imageSmoothingEnabled = true;
      tCtx.imageSmoothingQuality = 'high';
      tCtx.drawImage(baseDrawable, 0, 0, tmp.width, tmp.height);
      if (editor.upscale.sharpness > 0) {
        const d = tCtx.getImageData(0, 0, tmp.width, tmp.height);
        applyUnsharpMask(d.data, tmp.width, tmp.height, editor.upscale.sharpness);
        tCtx.putImageData(d, 0, 0);
      }
    }
    rawCanvas = tmp;
  } else {
    const c = document.createElement('canvas');
    const cap = aiUpscaled
      ? Math.min(MAX_UPSCALE_DIMENSION, Math.max(maxPreviewDim, baseW, baseH))
      : maxPreviewDim;
    const ratio = Math.min(1, cap / Math.max(baseW, baseH));
    c.width = Math.max(1, Math.round(baseW * ratio));
    c.height = Math.max(1, Math.round(baseH * ratio));
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(baseDrawable, 0, 0, c.width, c.height);
    }
    rawCanvas = c;
  }

  let knockedOutPct = 0;

  if (needsClassicBg || needsAiPolish || needsKnockout || needsVignette || needsAiSharpness) {
    const ctx = rawCanvas.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      const imgData = ctx.getImageData(0, 0, rawCanvas.width, rawCanvas.height);
      if (needsClassicBg) {
        applyColorKeyToPixels(imgData.data, rawCanvas.width, rawCanvas.height, editor.bgRemove);
      }
      if (needsAiPolish) {
        if (editor.bgRemove.dehalo > 0 && options?.decontaminateFn) {
          options.decontaminateFn(
            imgData.data,
            rawCanvas.width,
            rawCanvas.height,
            editor.bgRemove.dehalo
          );
        }
        if (editor.bgRemove.edgeTrimPx > 0) {
          applyEdgeTrimAlpha(
            imgData.data,
            rawCanvas.width,
            rawCanvas.height,
            editor.bgRemove.edgeTrimPx
          );
        }
      }
      if (needsKnockout && options?.garmentHex) {
        const res = applyGarmentKnockoutToPixels(
          imgData.data,
          rawCanvas.width,
          rawCanvas.height,
          options.garmentHex,
          editor.knockout
        );
        knockedOutPct = res.knockedOutPct;
      }
      if (
        needsAiSharpness &&
        rawCanvas.width * rawCanvas.height <= MAX_UPSCALE_DIMENSION * MAX_UPSCALE_DIMENSION
      ) {
        applyUnsharpMask(
          imgData.data,
          rawCanvas.width,
          rawCanvas.height,
          editor.upscale.sharpness * 0.65
        );
      }
      if (needsVignette) {
        applyVignetteToPixels(imgData.data, rawCanvas.width, rawCanvas.height, editor.vignette);
      }
      ctx.putImageData(imgData, 0, 0);
    }
  }

  return {
    canvas: rawCanvas,
    effectiveW: upscaledMeta.w || srcW,
    effectiveH: upscaledMeta.h || srcH,
    knockedOutPct,
  };
}
