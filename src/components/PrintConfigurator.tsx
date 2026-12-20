import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Crosshair,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Maximize2,
  RotateCcw,
  Ruler,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import tshirtFrontUrl from '../assets/images/tshirt_front.png';
import tshirtBackUrl from '../assets/images/tshirt_back.png';
import longsleeveFrontUrl from '../assets/images/longsleeve_front.png';
import longsleeveBackUrl from '../assets/images/longsleeve_back.png';
import {
  BLANK_COLORS,
  DPI_STATUS_LABELS,
  DPI_THRESHOLDS,
  GARMENT_SIZES,
  GARMENT_TYPES,
  PRINT_ZONES,
  RUN_QUANTITIES,
  type BlankColorId,
  type ConfiguratorView,
  type DpiStatus,
  type GarmentSizeId,
  type GarmentTypeId,
  type PrintZoneId,
} from '../config/workshopConfig';
import { FREE_4K_UPSCALERS } from '../config/upscalers';
import {
  calculateRunPriceUah,
  getCornerHandlePositions,
  hitTestRotatedPrint,
  type PrintTransform,
} from '../utils/canvasMath';
import { formatUah } from '../utils/pricing';
import {
  DEFAULT_PRINT_EDITOR_STATE,
  computeUpscaleDimensions,
  renderEditedPrintCanvas,
  type PrintEditorState,
  type UpscaleFactor,
  type VignetteShape,
} from '../utils/printEditor';
import type { ThemeMode } from '../hooks/useTheme';
import type {
  ArtworkPrintSpec,
  GarmentSide,
  PrintBriefPayload,
} from '../types/presslab';
import {
  ARTWORK_INPUT_ACCEPT,
  validateArtworkDimensions,
  validateArtworkFile,
} from '../utils/uploadValidation';
import { BriefModal, type BriefModalData } from './BriefModal';
import { PrintEditorModal, type BigEditorTab } from './PrintEditorModal';
import { SizeGuideModal } from './SizeGuideModal';
import { ShimmerButton, SlidingTabs } from './ui/MotionPrimitives';

export type PrintConfiguratorBriefPayload = PrintBriefPayload;

export interface PrintConfiguratorProps {
  theme?: ThemeMode;
  onOpenBrief: (payload: PrintConfiguratorBriefPayload) => void;
  onSyncMeters?: (meters: number) => void;
}

type ShirtSide = GarmentSide;
type EditorTab = 'layout' | 'effects' | 'run';

interface NormalizedTransform {
  /** Normalized offset inside safe zone center (-0.8..0.8 typical) */
  nx: number;
  ny: number;
  scale: number;
  rotationDeg: number;
}

interface SideState {
  artwork: {
    id: string;
    label: string;
    mimeType: string;
    sizeBytes: number;
    src: string;
    objectUrl: string | null;
    natW: number;
    natH: number;
    isVector: boolean;
  } | null;
  transform: NormalizedTransform;
  editor: PrintEditorState;
  effectiveW: number;
  effectiveH: number;
  knockoutPct: number;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface SideLayout {
  side: ShirtSide;
  shirtRect: Rect;
  safeZone: Rect;
  zoneMmW: number;
  zoneMmH: number;
  pxPerMm: number;
}

interface PointerSnapshot {
  x: number;
  y: number;
}

type DragMode =
  | {
      kind: 'move';
      side: ShirtSide;
      startX: number;
      startY: number;
      originNx: number;
      originNy: number;
    }
  | {
      kind: 'scale';
      side: ShirtSide;
      startDist: number;
      originScale: number;
    }
  | {
      kind: 'rotate';
      side: ShirtSide;
      startAngle: number;
      originRotation: number;
    }
  | {
      kind: 'pinch';
      side: ShirtSide;
      startDist: number;
      startAngle: number;
      originScale: number;
      originRotation: number;
      originNx: number;
      originNy: number;
      startMidX: number;
      startMidY: number;
    };

const GARMENT_TYPE_TABS: Array<{ id: GarmentTypeId; label: string }> = [
  { id: 'tshirt', label: 'Футболка' },
  { id: 'longsleeve', label: 'Лонгслів' },
];

const EDITOR_TABS: Array<{ id: EditorTab; label: string }> = [
  { id: 'layout', label: 'Макет' },
  { id: 'effects', label: 'Обробка' },
  { id: 'run', label: 'Тираж' },
];

const KNOCKOUT_PRESETS = [
  { id: 'soft', label: 'Делікатний', tolerance: 18, softness: 28, strength: 85 },
  { id: 'balanced', label: 'Баланс', tolerance: 30, softness: 34, strength: 100 },
  { id: 'vintage', label: 'Вінтаж', tolerance: 52, softness: 46, strength: 100 },
] as const;

const VIGNETTE_SHAPES: Array<{ id: VignetteShape; label: string }> = [
  { id: 'off', label: 'Немає' },
  { id: 'radial', label: 'Коло' },
  { id: 'box', label: 'Рамка' },
  { id: 'bottom', label: 'Знизу' },
];

const UPSCALE_OPTIONS: Array<{ value: UpscaleFactor; label: string }> = [
  { value: 1, label: '1×' },
  { value: 2, label: '×2' },
  { value: 4, label: '×4' },
];

const MIN_SCALE = 0.25;
const MAX_SCALE = 2.6;
const HANDLE_HIT_RADIUS = 20;

const SHIRT_NATURAL_RATIO = 900 / 840;

const DEFAULT_SIDE_STATE = (): SideState => ({
  artwork: null,
  transform: { nx: 0, ny: 0, scale: 1, rotationDeg: 0 },
  editor: {
    bgRemove: { ...DEFAULT_PRINT_EDITOR_STATE.bgRemove },
    knockout: { ...DEFAULT_PRINT_EDITOR_STATE.knockout },
    vignette: { ...DEFAULT_PRINT_EDITOR_STATE.vignette },
    upscale: { ...DEFAULT_PRINT_EDITOR_STATE.upscale },
    showOriginal: false,
  },
  effectiveW: 0,
  effectiveH: 0,
  knockoutPct: 0,
});

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function normalizeDeg(deg: number): number {
  let n = deg % 360;
  if (n > 180) n -= 360;
  if (n < -180) n += 360;
  return Math.round(n);
}

function computeDualLayouts(
  canvasW: number,
  canvasH: number,
  garmentType: GarmentTypeId = 'tshirt'
): Record<ShirtSide, SideLayout> {
  const padX = Math.max(16, Math.min(36, canvasW * 0.032));
  const padTop = Math.max(18, Math.min(30, canvasH * 0.045));
  const padBottom = Math.max(44, Math.min(54, canvasH * 0.1));
  const gap = Math.max(14, Math.min(34, canvasW * 0.032));

  const slotW = (canvasW - padX * 2 - gap) / 2;
  const slotH = Math.max(160, canvasH - padTop - padBottom);

  let shirtW = slotW;
  let shirtH = shirtW / SHIRT_NATURAL_RATIO;
  if (shirtH > slotH) {
    shirtH = slotH;
    shirtW = shirtH * SHIRT_NATURAL_RATIO;
  }

  const centerY = padTop + slotH / 2;
  const isLongSleeve = garmentType === 'longsleeve';
  const makeSide = (side: ShirtSide, centerX: number): SideLayout => {
    const x = centerX - shirtW / 2;
    const y = centerY - shirtH / 2;
    const isBack = side === 'back';
    const zoneSpec = isBack ? PRINT_ZONES.back : PRINT_ZONES.chest;

    // Realistic print placement boxes aligned to our studio flatlay garments
    const safeW = shirtW * (isLongSleeve ? (isBack ? 0.29 : 0.26) : isBack ? 0.36 : 0.31);
    const safeH = shirtH * (isLongSleeve ? (isBack ? 0.44 : 0.35) : isBack ? 0.48 : 0.38);
    const safeX = x + (shirtW - safeW) / 2;
    const safeY = y + shirtH * (isBack ? 0.22 : 0.27);

    const pxPerMm = Math.min(safeW / zoneSpec.widthMm, safeH / zoneSpec.heightMm);

    return {
      side,
      shirtRect: { x, y, w: shirtW, h: shirtH },
      safeZone: { x: safeX, y: safeY, w: safeW, h: safeH },
      zoneMmW: zoneSpec.widthMm,
      zoneMmH: zoneSpec.heightMm,
      pxPerMm,
    };
  };

  const totalPairW = shirtW * 2 + gap;
  const startX = (canvasW - totalPairW) / 2;

  return {
    front: makeSide('front', startX + shirtW / 2),
    back: makeSide('back', startX + shirtW + gap + shirtW / 2),
  };
}

function getSideDrawMetrics(
  sideState: SideState,
  layout: SideLayout
): { transformPx: PrintTransform; drawW: number; drawH: number; widthMm: number; heightMm: number; outOfZone: boolean } {
  const cx = layout.safeZone.x + layout.safeZone.w / 2;
  const cy = layout.safeZone.y + layout.safeZone.h / 2;

  const natW = Math.max(1, sideState.artwork?.natW ?? 1000);
  const natH = Math.max(1, sideState.artwork?.natH ?? 1000);
  const aspect = natW / natH;

  let baseW = layout.safeZone.w * 0.84;
  let baseH = baseW / aspect;
  if (baseH > layout.safeZone.h * 0.84) {
    baseH = layout.safeZone.h * 0.84;
    baseW = baseH * aspect;
  }

  const drawW = baseW * sideState.transform.scale;
  const drawH = baseH * sideState.transform.scale;
  const x = cx + sideState.transform.nx * layout.safeZone.w;
  const y = cy + sideState.transform.ny * layout.safeZone.h;

  const widthMm = Math.round(drawW / Math.max(0.0001, layout.pxPerMm));
  const heightMm = Math.round(drawH / Math.max(0.0001, layout.pxPerMm));

  const outOfZone =
    x - drawW / 2 < layout.safeZone.x - 4 ||
    x + drawW / 2 > layout.safeZone.x + layout.safeZone.w + 4 ||
    y - drawH / 2 < layout.safeZone.y - 4 ||
    y + drawH / 2 > layout.safeZone.y + layout.safeZone.h + 4;

  return {
    transformPx: { x, y, scale: sideState.transform.scale, rotationDeg: sideState.transform.rotationDeg },
    drawW,
    drawH,
    widthMm,
    heightMm,
    outOfZone,
  };
}

function computeSideDpi(sideState: SideState, widthMm: number, heightMm: number): { dpi: number; status: DpiStatus } {
  if (!sideState.artwork) return { dpi: 0, status: 'OK' };
  if (sideState.artwork.isVector) return { dpi: 300, status: 'OK' };
  const pxW = sideState.effectiveW || sideState.artwork.natW;
  const pxH = sideState.effectiveH || sideState.artwork.natH;
  const inchesW = Math.max(0.25, widthMm / 25.4);
  const inchesH = Math.max(0.25, heightMm / 25.4);
  const dpi = Math.round(Math.min(pxW / inchesW, pxH / inchesH));
  const status: DpiStatus =
    dpi >= DPI_THRESHOLDS.ok ? 'OK' : dpi >= DPI_THRESHOLDS.warn ? 'WARN' : 'FAIL';
  return { dpi, status };
}

/**
 * Generates a realistic tinted garment canvas preserving cotton folds & collar seams.
 * Calibrates true jet-black cotton for 'black' using measured average luminance so front
 * and back tees match seamlessly instead of looking washed-out grey.
 */
function buildTintedGarmentCanvas(
  img: HTMLImageElement,
  colorId: BlankColorId,
  hex: string
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = img.naturalWidth || 900;
  c.height = img.naturalHeight || 840;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return c;

  ctx.drawImage(img, 0, 0, c.width, c.height);
  const imgData = ctx.getImageData(0, 0, c.width, c.height);
  const d = imgData.data;

  // Measure each shirt photo's own midtone cotton luminance so front & back match identically
  let lumaSum = 0;
  let lumaCount = 0;
  const sampleStep = 16 * 4;
  for (let i = 0; i < d.length; i += sampleStep) {
    if (d[i + 3] < 200) continue;
    lumaSum += d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
    lumaCount += 1;
  }
  const baseLuma = Math.max(12, lumaCount > 0 ? lumaSum / lumaCount : 32);

  if (colorId === 'black') {
    // Rich true jet-black cotton (#0a0b0d midtone) while preserving fold & rib highlights
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 4) continue;
      const luma = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
      const norm = luma / baseLuma;
      const targetLuma = clamp(Math.pow(norm, 1.85) * 10.5, 2.5, 32);
      d[i] = clamp(Math.round(targetLuma * 0.96), 0, 255);
      d[i + 1] = clamp(Math.round(targetLuma * 0.98), 0, 255);
      d[i + 2] = clamp(Math.round(targetLuma * 1.05), 0, 255);
    }
    ctx.putImageData(imgData, 0, 0);
    return c;
  }

  const targetR = parseInt(hex.slice(1, 3), 16);
  const targetG = parseInt(hex.slice(3, 5), 16);
  const targetB = parseInt(hex.slice(5, 7), 16);

  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 4) continue;
    const luma = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
    // Normalized shading factor around 1.0 (keeps collar rib & creases natural)
    const shade = clamp(0.68 + (luma / baseLuma) * 0.34, 0.56, 1.18);
    d[i] = clamp(Math.round(targetR * shade), 0, 255);
    d[i + 1] = clamp(Math.round(targetG * shade), 0, 255);
    d[i + 2] = clamp(Math.round(targetB * shade), 0, 255);
  }

  ctx.putImageData(imgData, 0, 0);
  return c;
}

function sliderFillStyle(value: number, min: number, max: number): React.CSSProperties {
  const pct = max > min ? clamp(((value - min) / (max - min)) * 100, 0, 100) : 0;
  return { '--slider-pct': `${pct.toFixed(1)}%` } as React.CSSProperties;
}

export function PrintConfigurator({
  theme = 'dark',
  onOpenBrief,
  onSyncMeters,
}: PrintConfiguratorProps) {
  const isLightTheme = theme === 'light';
  const [garmentType, setGarmentType] = useState<GarmentTypeId>('tshirt');
  const [activeSide, setActiveSide] = useState<ShirtSide>('front');
  const [editorTab, setEditorTab] = useState<EditorTab>('layout');
  const [showKnockoutAdvanced, setShowKnockoutAdvanced] = useState(false);
  const [showExternalUpscalers, setShowExternalUpscalers] = useState(false);
  const [blankColorId, setBlankColorId] = useState<BlankColorId>('black');
  const [selectedSize, setSelectedSize] = useState<GarmentSizeId>('L');
  const [isSizeGuideOpen, setIsSizeGuideOpen] = useState(false);
  const [selectedQty, setSelectedQty] = useState<number>(1);
  const [isCustomQty, setIsCustomQty] = useState(false);
  const [customQtyInput, setCustomQtyInput] = useState('10');
  const [sides, setSides] = useState<Record<ShirtSide, SideState>>({
    front: DEFAULT_SIDE_STATE(),
    back: DEFAULT_SIDE_STATE(),
  });
  const [canvasSize, setCanvasSize] = useState({ w: 860, h: 520 });
  const [isDragging, setIsDragging] = useState(false);
  const [dropSide, setDropSide] = useState<ShirtSide | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [renderTick, setRenderTick] = useState(0);
  const [isBriefOpen, setIsBriefOpen] = useState(false);
  const [briefData, setBriefData] = useState<BriefModalData | null>(null);
  const [isEditorModalOpen, setIsEditorModalOpen] = useState(false);
  const [editorModalTab, setEditorModalTab] = useState<BigEditorTab>('knockout');

  const hostRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadTargetSideRef = useRef<ShirtSide>('front');

  const shirtImgsRef = useRef<Record<GarmentTypeId, Record<ShirtSide, HTMLImageElement | null>>>({
    tshirt: { front: null, back: null },
    longsleeve: { front: null, back: null },
  });
  const tintedShirtsCacheRef = useRef<Map<string, HTMLCanvasElement>>(new Map());
  const sourceArtImgsRef = useRef<Record<ShirtSide, HTMLImageElement | null>>({ front: null, back: null });
  const processedArtRef = useRef<Record<ShirtSide, HTMLCanvasElement | null>>({ front: null, back: null });
  const objectUrlsRef = useRef<Record<ShirtSide, string | null>>({ front: null, back: null });
  const artworkFilesRef = useRef<Record<ShirtSide, File | null>>({ front: null, back: null });
  const loadSeqRef = useRef<Record<ShirtSide, number>>({ front: 0, back: 0 });

  const pointersRef = useRef<Map<number, PointerSnapshot>>(new Map());
  const dragModeRef = useRef<DragMode | null>(null);
  const sidesRef = useRef(sides);
  sidesRef.current = sides;

  const garmentSpec = useMemo(
    () => GARMENT_TYPES.find((g) => g.id === garmentType) ?? GARMENT_TYPES[0],
    [garmentType]
  );
  const garmentGenitive = garmentType === 'longsleeve' ? 'лонгсліва' : 'футболки';

  const blankColor = useMemo(
    () => BLANK_COLORS.find((c) => c.id === blankColorId) ?? BLANK_COLORS[0],
    [blankColorId]
  );

  const layouts = useMemo(
    () => computeDualLayouts(canvasSize.w, canvasSize.h, garmentType),
    [canvasSize.w, canvasSize.h, garmentType]
  );

  const curSideState = sides[activeSide];
  const curLayout = layouts[activeSide];
  const curMetrics = useMemo(
    () => getSideDrawMetrics(curSideState, curLayout),
    [curSideState, curLayout]
  );
  const curDpi = useMemo(
    () => computeSideDpi(curSideState, curMetrics.widthMm, curMetrics.heightMm),
    [curSideState, curMetrics.widthMm, curMetrics.heightMm]
  );

  const otherSide: ShirtSide = activeSide === 'front' ? 'back' : 'front';
  const hasBothPrints = Boolean(sides.front.artwork && sides.back.artwork);
  const hasAnyPrint = Boolean(sides.front.artwork || sides.back.artwork);

  const runPricing = useMemo(() => {
    const frontM = getSideDrawMetrics(sides.front, layouts.front);
    const backM = getSideDrawMetrics(sides.back, layouts.back);
    const printCount: 1 | 2 = hasBothPrints ? 2 : 1;
    return RUN_QUANTITIES.map((qty) => {
      const base = calculateRunPriceUah({
        quantity: qty,
        widthMm: sides.front.artwork ? frontM.widthMm : sides.back.artwork ? backM.widthMm : 220,
        heightMm: sides.front.artwork ? frontM.heightMm : sides.back.artwork ? backM.heightMm : 260,
        view: garmentType,
        printCount,
      });
      return {
        quantity: qty,
        unitUah: base.unitUah,
        totalUah: base.totalUah,
        discountPct: base.discountPct,
      };
    });
  }, [sides.front, sides.back, layouts.front, layouts.back, hasBothPrints, garmentType]);

  const activePrice = useMemo(() => {
    const preset = runPricing.find((p) => p.quantity === selectedQty);
    if (preset) return preset;
    const safeQty = clamp(Math.round(selectedQty || 1), 1, 500);
    const rawUnit = hasBothPrints ? garmentSpec.twoPrintsPriceUah : garmentSpec.onePrintPriceUah;
    const discountPct = safeQty >= 20 ? 18 : safeQty >= 5 ? 9 : 0;
    const unitUah = Math.round(rawUnit * (1 - discountPct / 100));
    return {
      quantity: safeQty,
      unitUah,
      totalUah: unitUah * safeQty,
      discountPct,
    };
  }, [runPricing, selectedQty, hasBothPrints, garmentSpec]);

  const frontMetrics = useMemo(
    () => getSideDrawMetrics(sides.front, layouts.front),
    [sides.front, layouts.front]
  );
  const backMetrics = useMemo(
    () => getSideDrawMetrics(sides.back, layouts.back),
    [sides.back, layouts.back]
  );
  const frontDpi = useMemo(
    () => computeSideDpi(sides.front, frontMetrics.widthMm, frontMetrics.heightMm),
    [sides.front, frontMetrics.widthMm, frontMetrics.heightMm]
  );
  const backDpi = useMemo(
    () => computeSideDpi(sides.back, backMetrics.widthMm, backMetrics.heightMm),
    [sides.back, backMetrics.widthMm, backMetrics.heightMm]
  );

  // Only block ordering when a loaded raster photo is genuinely unprintable (< 90 DPI)
  const unprintableSide: ShirtSide | null =
    sides.front.artwork && !sides.front.artwork.isVector && frontDpi.status === 'FAIL'
      ? 'front'
      : sides.back.artwork && !sides.back.artwork.isVector && backDpi.status === 'FAIL'
        ? 'back'
        : null;
  const isQualityBlocked = Boolean(unprintableSide);

  const isLowQualityWarning = Boolean(
    curSideState.artwork &&
      !curSideState.artwork.isVector &&
      curDpi.status === 'FAIL'
  );

  const canAutoShrinkToSafeDpi = Boolean(
    curSideState.artwork &&
      !curSideState.artwork.isVector &&
      curDpi.dpi > 0 &&
      curSideState.transform.scale > MIN_SCALE &&
      curSideState.transform.scale * (curDpi.dpi / (DPI_THRESHOLDS.warn + 6)) >= MIN_SCALE
  );

  // Load real flatlay front & back garment cutouts once (T-shirt & Long sleeve)
  useEffect(() => {
    let active = true;
    const loaders: HTMLImageElement[] = [];
    const loadGarment = (type: GarmentTypeId, side: ShirtSide, url: string) => {
      const img = new Image();
      loaders.push(img);
      img.onload = () => {
        if (!active) return;
        shirtImgsRef.current[type][side] = img;
        const prefix = `${type}-${side}-`;
        for (const key of Array.from(tintedShirtsCacheRef.current.keys())) {
          if (key.startsWith(prefix)) {
            tintedShirtsCacheRef.current.delete(key);
          }
        }
        setRenderTick((t) => t + 1);
      };
      img.onerror = () => {
        if (!active) return;
        shirtImgsRef.current[type][side] = null;
      };
      img.src = url;
    };
    loadGarment('tshirt', 'front', tshirtFrontUrl);
    loadGarment('tshirt', 'back', tshirtBackUrl);
    loadGarment('longsleeve', 'front', longsleeveFrontUrl);
    loadGarment('longsleeve', 'back', longsleeveBackUrl);
    return () => {
      active = false;
      loaders.forEach((img) => {
        img.onload = null;
        img.onerror = null;
      });
      (['front', 'back'] as ShirtSide[]).forEach((s) => {
        loadSeqRef.current[s] += 1;
        const u = objectUrlsRef.current[s];
        if (u) {
          URL.revokeObjectURL(u);
          objectUrlsRef.current[s] = null;
        }
        sourceArtImgsRef.current[s] = null;
        processedArtRef.current[s] = null;
        artworkFilesRef.current[s] = null;
      });
      tintedShirtsCacheRef.current.clear();
    };
  }, []);

  // Measure responsive canvas container
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const measure = () => {
      const rect = host.getBoundingClientRect();
      const nextW = Math.max(300, Math.round(rect.width));
      const nextH = Math.max(320, Math.round(Math.min(540, Math.max(380, nextW * 0.56))));
      setCanvasSize((prev) =>
        prev.w === nextW && prev.h === nextH ? prev : { w: nextW, h: nextH }
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(host);
    return () => ro.disconnect();
  }, []);

  // Process active side artwork whenever garment-color knockout, vignette, or preview sharpen change
  useEffect(() => {
    const img = sourceArtImgsRef.current[activeSide];
    const sideState = sides[activeSide];
    if (!sideState.artwork || !img || !img.complete) return;

    const { knockout, vignette, upscale } = sideState.editor;

    const needsProcessing =
      knockout.enabled ||
      (vignette.shape !== 'off' && vignette.strength > 0) ||
      (upscale.factor > 1 && upscale.engine === 'classic');

    if (!needsProcessing) {
      processedArtRef.current[activeSide] = null;
      setSides((prev) => {
        const cur = prev[activeSide];
        if (
          !cur.artwork ||
          (cur.effectiveW === cur.artwork.natW &&
            cur.effectiveH === cur.artwork.natH &&
            cur.knockoutPct === 0)
        ) {
          return prev;
        }
        return {
          ...prev,
          [activeSide]: {
            ...cur,
            effectiveW: cur.artwork.natW,
            effectiveH: cur.artwork.natH,
            knockoutPct: 0,
          },
        };
      });
      setIsProcessing(false);
      setRenderTick((t) => t + 1);
      return;
    }

    const targetSide = activeSide;
    const targetArtId = sideState.artwork.id;
    const targetEditor = sideState.editor;
    const targetGarmentHex = blankColor.hex;

    setIsProcessing(true);
    const timer = window.setTimeout(() => {
      if (sidesRef.current[targetSide].artwork?.id !== targetArtId) {
        return;
      }
      try {
        const result = renderEditedPrintCanvas(img, targetEditor, 960, {
          garmentHex: targetGarmentHex,
        });
        if (sidesRef.current[targetSide].artwork?.id !== targetArtId) {
          return;
        }
        processedArtRef.current[targetSide] = result.canvas;
        setSides((prev) => {
          const cur = prev[targetSide];
          if (cur.artwork?.id !== targetArtId) return prev;
          return {
            ...prev,
            [targetSide]: {
              ...cur,
              effectiveW: result.effectiveW,
              effectiveH: result.effectiveH,
              knockoutPct: result.knockedOutPct,
            },
          };
        });
      } catch {
        processedArtRef.current[targetSide] = null;
      } finally {
        setIsProcessing(false);
        setRenderTick((t) => t + 1);
      }
    }, 50);

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activeSide,
    blankColor.hex,
    curSideState.artwork?.id,
    curSideState.editor.knockout.enabled,
    curSideState.editor.knockout.tolerance,
    curSideState.editor.knockout.softness,
    curSideState.editor.knockout.strength,
    curSideState.editor.vignette.shape,
    curSideState.editor.vignette.strength,
    curSideState.editor.vignette.feather,
    curSideState.editor.upscale.factor,
    curSideState.editor.upscale.sharpness,
    curSideState.editor.upscale.engine,
  ]);

  const getGarmentDrawable = useCallback(
    (side: ShirtSide): CanvasImageSource | null => {
      const img = shirtImgsRef.current[garmentType][side];
      if (!img || !img.complete) return null;
      const cacheKey = `${garmentType}-${side}-${blankColor.id}`;
      const cached = tintedShirtsCacheRef.current.get(cacheKey);
      if (cached) return cached;
      const built = buildTintedGarmentCanvas(img, blankColor.id, blankColor.hex);
      tintedShirtsCacheRef.current.set(cacheKey, built);
      return built;
    },
    [garmentType, blankColor.id, blankColor.hex]
  );

  // Main dual-garment studio renderer
  const renderScene = useCallback(
    (ctx: CanvasRenderingContext2D, width: number, height: number, interactive: boolean) => {
      ctx.clearRect(0, 0, width, height);

      const pairLayouts = computeDualLayouts(width, height, garmentType);
      const isLightGarment = blankColor.id === 'white' || blankColor.id === 'silver';
      const darkLineOnCanvas = isLightTheme || isLightGarment;

      // Subtle dividing vertical studio hairline in center
      ctx.save();
      const midX = width / 2;
      const lineGrad = ctx.createLinearGradient(midX, height * 0.14, midX, height * 0.86);
      const divRgb = isLightTheme ? '18,20,24' : '245,245,247';
      lineGrad.addColorStop(0, `rgba(${divRgb},0)`);
      lineGrad.addColorStop(0.5, `rgba(${divRgb},0.1)`);
      lineGrad.addColorStop(1, `rgba(${divRgb},0)`);
      ctx.strokeStyle = lineGrad;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(midX, height * 0.14);
      ctx.lineTo(midX, height * 0.86);
      ctx.stroke();
      ctx.restore();

      (['front', 'back'] as ShirtSide[]).forEach((side) => {
        const layout = pairLayouts[side];
        const sideState = sides[side];
        const isSelected = interactive && side === activeSide;
        const isDropTarget = interactive && dropSide === side;

        // Soft studio rim-light behind garments (dark mode only — light mode uses clean shadow)
        if (!isLightTheme) {
          const gcx = layout.shirtRect.x + layout.shirtRect.w / 2;
          const gcy = layout.shirtRect.y + layout.shirtRect.h * 0.48;
          const rad = Math.max(layout.shirtRect.w, layout.shirtRect.h) * (isSelected || isDropTarget ? 0.6 : 0.54);
          const halo = ctx.createRadialGradient(gcx, gcy, rad * 0.1, gcx, gcy, rad);
          const isBlackTee = blankColor.id === 'black';
          const peakAlpha = isDropTarget
            ? 0.22
            : isSelected
              ? isBlackTee
                ? 0.17
                : 0.11
              : isBlackTee
                ? 0.1
                : 0.05;
          halo.addColorStop(0, `rgba(245, 245, 247, ${peakAlpha})`);
          halo.addColorStop(0.55, `rgba(245, 245, 247, ${(peakAlpha * 0.3).toFixed(3)})`);
          halo.addColorStop(1, 'rgba(245, 245, 247, 0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(gcx, gcy, rad, 0, Math.PI * 2);
          ctx.fill();
        }

        // Real garment cutout with soft ambient contact shadow underneath
        const garment = getGarmentDrawable(side);
        if (garment) {
          ctx.save();
          ctx.shadowColor = isLightTheme
            ? isSelected
              ? 'rgba(18, 20, 24, 0.22)'
              : 'rgba(18, 20, 24, 0.14)'
            : isSelected
              ? 'rgba(0, 0, 0, 0.78)'
              : 'rgba(0, 0, 0, 0.58)';
          ctx.shadowBlur = isLightTheme ? (isSelected ? 26 : 18) : isSelected ? 30 : 20;
          ctx.shadowOffsetY = isLightTheme ? 10 : 12;
          ctx.drawImage(
            garment,
            layout.shirtRect.x,
            layout.shirtRect.y,
            layout.shirtRect.w,
            layout.shirtRect.h
          );
          ctx.restore();
        }

        // Safe print zone box (quiet dashed hairline)
        const metrics = getSideDrawMetrics(sideState, layout);
        if (interactive && (isSelected || isDropTarget || !sideState.artwork)) {
          ctx.save();
          ctx.strokeStyle =
            isDropTarget
              ? isLightGarment
                ? 'rgba(17, 19, 23, 0.78)'
                : 'rgba(245, 245, 247, 0.85)'
              : isSelected
                ? metrics.outOfZone
                  ? isLightGarment
                    ? 'rgba(17, 19, 23, 0.75)'
                    : 'rgba(245, 245, 247, 0.78)'
                  : isLightGarment
                    ? 'rgba(17, 19, 23, 0.34)'
                    : 'rgba(245, 245, 247, 0.28)'
                : isLightGarment
                  ? 'rgba(17, 19, 23, 0.14)'
                  : 'rgba(245, 245, 247, 0.11)';
          ctx.lineWidth = isDropTarget ? 1.5 : 1;
          ctx.setLineDash(metrics.outOfZone ? [4, 3] : [4, 5]);
          ctx.strokeRect(
            layout.safeZone.x,
            layout.safeZone.y,
            layout.safeZone.w,
            layout.safeZone.h
          );
          ctx.restore();
        }

        // Render artwork on garment
        if (sideState.artwork) {
          const processed = processedArtRef.current[side];
          const srcImg = sourceArtImgsRef.current[side];
          const drawable: CanvasImageSource | null =
            !sideState.editor.showOriginal && processed ? processed : srcImg;

          if (drawable) {
            ctx.save();
            ctx.translate(metrics.transformPx.x, metrics.transformPx.y);
            ctx.rotate((metrics.transformPx.rotationDeg * Math.PI) / 180);
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            if (!isLightGarment && sideState.editor.vignette.shape !== 'off' && !sideState.editor.showOriginal) {
              ctx.globalAlpha = 0.96;
            }
            ctx.drawImage(
              drawable,
              -metrics.drawW / 2,
              -metrics.drawH / 2,
              metrics.drawW,
              metrics.drawH
            );
            ctx.restore();

            // Active selection bounding box & clean transform handles
            if (isSelected) {
              const strokeCol = darkLineOnCanvas && isLightGarment ? '#111317' : isLightGarment ? '#111317' : '#F5F5F7';
              const fillCol = isLightGarment ? '#F5F5F7' : '#060708';

              ctx.save();
              ctx.translate(metrics.transformPx.x, metrics.transformPx.y);
              ctx.rotate((metrics.transformPx.rotationDeg * Math.PI) / 180);
              ctx.strokeStyle = isLightGarment
                ? 'rgba(17,19,23,0.65)'
                : 'rgba(245,245,247,0.65)';
              ctx.lineWidth = 1.1;
              if (metrics.outOfZone) ctx.setLineDash([4, 3]);
              ctx.strokeRect(-metrics.drawW / 2, -metrics.drawH / 2, metrics.drawW, metrics.drawH);
              ctx.setLineDash([]);

              ctx.beginPath();
              ctx.moveTo(0, -metrics.drawH / 2);
              ctx.lineTo(0, -metrics.drawH / 2 - 20);
              ctx.stroke();
              ctx.restore();

              const { scaleHandle, rotateHandle } = getCornerHandlePositions(
                metrics.transformPx,
                metrics.drawW,
                metrics.drawH
              );

              ctx.fillStyle = fillCol;
              ctx.strokeStyle = strokeCol;
              ctx.lineWidth = 1.4;
              ctx.fillRect(scaleHandle.x - 5, scaleHandle.y - 5, 10, 10);
              ctx.strokeRect(scaleHandle.x - 5, scaleHandle.y - 5, 10, 10);

              ctx.beginPath();
              ctx.arc(rotateHandle.x, rotateHandle.y, 5, 0, Math.PI * 2);
              ctx.fillStyle = strokeCol;
              ctx.fill();
              ctx.strokeStyle = fillCol;
              ctx.lineWidth = 1.4;
              ctx.stroke();
            }
          }
        }

        // Clean side label underneath each garment
        const labelX = layout.shirtRect.x + layout.shirtRect.w / 2;
        const labelY = Math.min(height - 16, layout.shirtRect.y + layout.shirtRect.h + 22);
        const labelText = side === 'front' ? 'ПЕРЕД' : 'ЗАД';

        ctx.save();
        ctx.font = '500 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = isSelected
          ? isLightTheme
            ? '#121418'
            : '#F5F5F7'
          : isLightTheme
            ? 'rgba(18, 20, 24, 0.48)'
            : 'rgba(138, 142, 150, 0.68)';
        ctx.fillText(labelText, labelX, labelY);

        if (isSelected) {
          ctx.beginPath();
          ctx.arc(labelX - 30, labelY, 2.2, 0, Math.PI * 2);
          ctx.fillStyle = isLightTheme ? '#121418' : '#F5F5F7';
          ctx.fill();
        }
        ctx.restore();
      });
    },
    [sides, activeSide, dropSide, blankColor.id, garmentType, isLightTheme, getGarmentDrawable]
  );

  // Paint canvas crisp at devicePixelRatio
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const nextW = Math.round(canvasSize.w * dpr);
    const nextH = Math.round(canvasSize.h * dpr);
    if (canvas.width !== nextW) canvas.width = nextW;
    if (canvas.height !== nextH) canvas.height = nextH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderScene(ctx, canvasSize.w, canvasSize.h, true);
  }, [canvasSize, renderScene, renderTick]);

  const loadFileForSide = useCallback((file: File, targetSide: ShirtSide) => {
    const validation = validateArtworkFile(file);
    if (!validation.ok) {
      setUploadError(validation.message);
      return;
    }

    setUploadError(null);
    setActiveSide(targetSide);

    const seq = ++loadSeqRef.current[targetSide];
    const url = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      if (loadSeqRef.current[targetSide] !== seq) {
        URL.revokeObjectURL(url);
        return;
      }

      const natW = Math.round(img.naturalWidth || 0);
      const natH = Math.round(img.naturalHeight || 0);
      const dimCheck = validateArtworkDimensions(natW, natH);
      if (!dimCheck.ok) {
        URL.revokeObjectURL(url);
        setUploadError(dimCheck.message);
        return;
      }

      if (objectUrlsRef.current[targetSide]) {
        URL.revokeObjectURL(objectUrlsRef.current[targetSide]!);
      }
      objectUrlsRef.current[targetSide] = url;
      artworkFilesRef.current[targetSide] = file;
      sourceArtImgsRef.current[targetSide] = img;
      processedArtRef.current[targetSide] = null;

      setSides((prev) => ({
        ...prev,
        [targetSide]: {
          artwork: {
            id: `art-${Date.now()}-${seq}-${targetSide}`,
            label: validation.safeName,
            mimeType: validation.resolvedMime,
            sizeBytes: file.size,
            src: url,
            objectUrl: url,
            natW,
            natH,
            isVector: validation.isVector,
          },
          transform: { nx: 0, ny: 0, scale: 1, rotationDeg: 0 },
          editor: {
            bgRemove: { ...DEFAULT_PRINT_EDITOR_STATE.bgRemove },
            knockout: { ...DEFAULT_PRINT_EDITOR_STATE.knockout },
            vignette: { ...DEFAULT_PRINT_EDITOR_STATE.vignette },
            upscale: { ...DEFAULT_PRINT_EDITOR_STATE.upscale },
            showOriginal: false,
          },
          effectiveW: natW,
          effectiveH: natH,
          knockoutPct: 0,
        },
      }));
      setRenderTick((t) => t + 1);
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      if (loadSeqRef.current[targetSide] !== seq) return;
      setUploadError('Не вдалося прочитати зображення — файл пошкоджено.');
    };

    img.src = url;
  }, []);

  const triggerUpload = (side: ShirtSide) => {
    uploadTargetSideRef.current = side;
    fileInputRef.current?.click();
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) loadFileForSide(file, uploadTargetSideRef.current);
  };

  const updateActiveEditor = (updater: (prev: PrintEditorState) => PrintEditorState) => {
    setSides((prev) => ({
      ...prev,
      [activeSide]: {
        ...prev[activeSide],
        editor: updater(prev[activeSide].editor),
      },
    }));
  };



  // Pointer & touch handling across both shirts
  const getLocalPoint = (e: React.PointerEvent<HTMLCanvasElement>): PointerSnapshot => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getLocalPoint(e);
    const clickedSide: ShirtSide = pt.x < canvasSize.w / 2 ? 'front' : 'back';

    if (clickedSide !== activeSide) {
      setActiveSide(clickedSide);
    }

    const sideState = sidesRef.current[clickedSide];
    if (!sideState.artwork) return;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore WebKit synthetic capture errors
    }
    pointersRef.current.set(e.pointerId, pt);

    const layout = layouts[clickedSide];
    const metrics = getSideDrawMetrics(sideState, layout);

    if (pointersRef.current.size === 2) {
      const [p1, p2] = Array.from(pointersRef.current.values());
      dragModeRef.current = {
        kind: 'pinch',
        side: clickedSide,
        startDist: Math.max(12, Math.hypot(p2.x - p1.x, p2.y - p1.y)),
        startAngle: (Math.atan2(p2.y - p1.y, p2.x - p1.x) * 180) / Math.PI,
        originScale: sideState.transform.scale,
        originRotation: sideState.transform.rotationDeg,
        originNx: sideState.transform.nx,
        originNy: sideState.transform.ny,
        startMidX: (p1.x + p2.x) / 2,
        startMidY: (p1.y + p2.y) / 2,
      };
      setIsDragging(true);
      return;
    }

    const { scaleHandle, rotateHandle } = getCornerHandlePositions(
      metrics.transformPx,
      metrics.drawW,
      metrics.drawH
    );

    if (Math.hypot(pt.x - scaleHandle.x, pt.y - scaleHandle.y) <= HANDLE_HIT_RADIUS) {
      dragModeRef.current = {
        kind: 'scale',
        side: clickedSide,
        startDist: Math.max(14, Math.hypot(pt.x - metrics.transformPx.x, pt.y - metrics.transformPx.y)),
        originScale: sideState.transform.scale,
      };
      setIsDragging(true);
      return;
    }

    if (Math.hypot(pt.x - rotateHandle.x, pt.y - rotateHandle.y) <= HANDLE_HIT_RADIUS) {
      dragModeRef.current = {
        kind: 'rotate',
        side: clickedSide,
        startAngle: (Math.atan2(pt.y - metrics.transformPx.y, pt.x - metrics.transformPx.x) * 180) / Math.PI,
        originRotation: sideState.transform.rotationDeg,
      };
      setIsDragging(true);
      return;
    }

    if (hitTestRotatedPrint(pt.x, pt.y, metrics.transformPx, metrics.drawW, metrics.drawH)) {
      dragModeRef.current = {
        kind: 'move',
        side: clickedSide,
        startX: pt.x,
        startY: pt.y,
        originNx: sideState.transform.nx,
        originNy: sideState.transform.ny,
      };
      setIsDragging(true);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    const pt = getLocalPoint(e);
    pointersRef.current.set(e.pointerId, pt);
    const mode = dragModeRef.current;
    if (!mode) return;

    const layout = layouts[mode.side];
    const sideState = sidesRef.current[mode.side];
    const metrics = getSideDrawMetrics(sideState, layout);

    if (mode.kind === 'pinch') {
      const pts = Array.from(pointersRef.current.values());
      if (pts.length < 2) return;
      const [p1, p2] = pts;
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const angle = (Math.atan2(p2.y - p1.y, p2.x - p1.x) * 180) / Math.PI;
      setSides((prev) => ({
        ...prev,
        [mode.side]: {
          ...prev[mode.side],
          transform: {
            nx: mode.originNx + ((p1.x + p2.x) / 2 - mode.startMidX) / layout.safeZone.w,
            ny: mode.originNy + ((p1.y + p2.y) / 2 - mode.startMidY) / layout.safeZone.h,
            scale: clamp(mode.originScale * (dist / mode.startDist), MIN_SCALE, MAX_SCALE),
            rotationDeg: normalizeDeg(mode.originRotation + (angle - mode.startAngle)),
          },
        },
      }));
      return;
    }

    if (mode.kind === 'move') {
      setSides((prev) => ({
        ...prev,
        [mode.side]: {
          ...prev[mode.side],
          transform: {
            ...prev[mode.side].transform,
            nx: clamp(mode.originNx + (pt.x - mode.startX) / layout.safeZone.w, -1.2, 1.2),
            ny: clamp(mode.originNy + (pt.y - mode.startY) / layout.safeZone.h, -1.2, 1.2),
          },
        },
      }));
      return;
    }

    if (mode.kind === 'scale') {
      const dist = Math.hypot(pt.x - metrics.transformPx.x, pt.y - metrics.transformPx.y);
      setSides((prev) => ({
        ...prev,
        [mode.side]: {
          ...prev[mode.side],
          transform: {
            ...prev[mode.side].transform,
            scale: clamp(mode.originScale * (dist / mode.startDist), MIN_SCALE, MAX_SCALE),
          },
        },
      }));
      return;
    }

    if (mode.kind === 'rotate') {
      const ang = (Math.atan2(pt.y - metrics.transformPx.y, pt.x - metrics.transformPx.x) * 180) / Math.PI;
      setSides((prev) => ({
        ...prev,
        [mode.side]: {
          ...prev[mode.side],
          transform: {
            ...prev[mode.side].transform,
            rotationDeg: normalizeDeg(mode.originRotation + (ang - mode.startAngle)),
          },
        },
      }));
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointersRef.current.delete(e.pointerId);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore already released pointer
    }
    dragModeRef.current = null;
    setIsDragging(false);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    setDropSide(e.clientX - rect.left < rect.width / 2 ? 'front' : 'back');
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const targetSide: ShirtSide = e.clientX - rect.left < rect.width / 2 ? 'front' : 'back';
    setDropSide(null);
    const file = e.dataTransfer.files?.[0];
    if (file) loadFileForSide(file, targetSide);
  };

  const handleCenter = () => {
    setSides((prev) => ({
      ...prev,
      [activeSide]: {
        ...prev[activeSide],
        transform: { ...prev[activeSide].transform, nx: 0, ny: 0 },
      },
    }));
  };

  const handleReset = () => {
    setSides((prev) => ({
      ...prev,
      [activeSide]: {
        ...prev[activeSide],
        transform: { nx: 0, ny: 0, scale: 1, rotationDeg: 0 },
        editor: {
          bgRemove: { ...DEFAULT_PRINT_EDITOR_STATE.bgRemove },
          knockout: { ...DEFAULT_PRINT_EDITOR_STATE.knockout },
          vignette: { ...DEFAULT_PRINT_EDITOR_STATE.vignette },
          upscale: { ...DEFAULT_PRINT_EDITOR_STATE.upscale },
          showOriginal: false,
        },
        effectiveW: prev[activeSide].artwork?.natW ?? 0,
        effectiveH: prev[activeSide].artwork?.natH ?? 0,
        knockoutPct: 0,
      },
    }));
    processedArtRef.current[activeSide] = null;
  };

  const handleClearSide = () => {
    loadSeqRef.current[activeSide] += 1;
    if (objectUrlsRef.current[activeSide]) {
      URL.revokeObjectURL(objectUrlsRef.current[activeSide]!);
      objectUrlsRef.current[activeSide] = null;
    }
    artworkFilesRef.current[activeSide] = null;
    sourceArtImgsRef.current[activeSide] = null;
    processedArtRef.current[activeSide] = null;
    setSides((prev) => ({ ...prev, [activeSide]: DEFAULT_SIDE_STATE() }));
  };

  const buildMockupPngDataUrl = (): string => {
    try {
      const out = document.createElement('canvas');
      const scale = 2;
      out.width = Math.round(canvasSize.w * scale);
      out.height = Math.round(canvasSize.h * scale);
      const ctx = out.getContext('2d');
      if (!ctx) return '';
      ctx.fillStyle = isLightTheme ? '#ECECE7' : '#090A0D';
      ctx.fillRect(0, 0, out.width, out.height);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      renderScene(ctx, canvasSize.w, canvasSize.h, false);
      return out.toDataURL('image/png');
    } catch {
      return '';
    }
  };

  const buildBothSideMockupFiles = (): Partial<Record<GarmentSide, File>> => {
    const result: Partial<Record<GarmentSide, File>> = {};
    try {
      const scale = 2;
      const fullW = Math.round(canvasSize.w * scale);
      const fullH = Math.round(canvasSize.h * scale);
      const halfW = Math.floor(fullW / 2);
      if (halfW <= 0 || fullH <= 0) return result;

      const fullCanvas = document.createElement('canvas');
      fullCanvas.width = fullW;
      fullCanvas.height = fullH;
      const fullCtx = fullCanvas.getContext('2d');
      if (!fullCtx) return result;
      fullCtx.fillStyle = isLightTheme ? '#ECECE7' : '#090A0D';
      fullCtx.fillRect(0, 0, fullW, fullH);
      fullCtx.setTransform(scale, 0, 0, scale, 0, 0);
      renderScene(fullCtx, canvasSize.w, canvasSize.h, false);

      (['front', 'back'] as const).forEach((side) => {
        const crop = document.createElement('canvas');
        crop.width = halfW;
        crop.height = fullH;
        const cropCtx = crop.getContext('2d');
        if (!cropCtx) return;
        const srcX = side === 'front' ? 0 : fullW - halfW;
        cropCtx.drawImage(fullCanvas, srcX, 0, halfW, fullH, 0, 0, halfW, fullH);
        const dataUrl = crop.toDataURL('image/png');
        if (!dataUrl.startsWith('data:image/png;base64,')) return;
        const base64 = dataUrl.slice('data:image/png;base64,'.length);
        const binary = window.atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) {
          bytes[i] = binary.charCodeAt(i);
        }
        result[side] = new File([bytes], `mockup_${side}.png`, { type: 'image/png' });
      });
    } catch {
      // Ignore mockup conversion errors; artwork files still submit cleanly
    }
    return result;
  };

  const buildActiveAlphaPng = (): string => {
    try {
      const drawable =
        processedArtRef.current[activeSide] ?? sourceArtImgsRef.current[activeSide];
      if (!drawable) return '';
      const w = drawable instanceof HTMLCanvasElement ? drawable.width : drawable.naturalWidth;
      const h = drawable instanceof HTMLCanvasElement ? drawable.height : drawable.naturalHeight;
      if (!w || !h) return '';
      const out = document.createElement('canvas');
      out.width = w;
      out.height = h;
      const ctx = out.getContext('2d');
      if (!ctx) return '';
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(drawable, 0, 0, w, h);
      return out.toDataURL('image/png');
    } catch {
      return '';
    }
  };

  const handleDownloadPrintPng = () => {
    const url = buildActiveAlphaPng();
    if (!url) return;
    const link = document.createElement('a');
    link.download = `presslab-print-${activeSide}-${blankColorId}.png`;
    link.href = url;
    link.click();
  };

  const handleExportPng = () => {
    const url = buildMockupPngDataUrl();
    if (!url) return;
    const link = document.createElement('a');
    link.download = `presslab-${garmentType}-${blankColorId}.png`;
    link.href = url;
    link.click();
  };

  const handleOpenBigEditor = (tab: BigEditorTab = 'knockout') => {
    if (!curSideState.artwork) {
      triggerUpload(activeSide);
      return;
    }
    setEditorModalTab(tab);
    setIsEditorModalOpen(true);
  };

  const handleAutoFitToMinDpi = () => {
    if (!curSideState.artwork || curSideState.artwork.isVector || curDpi.dpi <= 0) return;
    const targetDpi = DPI_THRESHOLDS.warn + 12;
    const nextScale = clamp(
      curSideState.transform.scale * (curDpi.dpi / targetDpi),
      MIN_SCALE,
      MAX_SCALE
    );
    setSides((prev) => ({
      ...prev,
      [activeSide]: {
        ...prev[activeSide],
        transform: {
          ...prev[activeSide].transform,
          scale: Number(nextScale.toFixed(2)),
        },
      },
    }));
  };

  const handleOpenOrderBrief = () => {
    if (unprintableSide) {
      setActiveSide(unprintableSide);
      return;
    }
    const hasFrontPrint = Boolean(sides.front.artwork);
    const hasBackPrint = Boolean(sides.back.artwork);
    const printSideLabel =
      hasFrontPrint && hasBackPrint
        ? 'Перед + Зад'
        : hasFrontPrint
          ? 'Перед'
          : hasBackPrint
            ? 'Зад'
            : 'Без файлу';
    const sideLabel = activeSide === 'front' ? 'Перед' : 'Зад';
    const meters = Math.max(0.5, Number((((curMetrics.heightMm * (hasBothPrints ? 2 : 1)) * selectedQty) / 1000).toFixed(1)));
    const sidesText = printSideLabel;
    const payload = {
      generator: 'PRESSLAB',
      garmentType,
      blankColor: blankColor.id,
      size: selectedSize,
      sides: sidesText,
      quantity: selectedQty,
      totalUah: activePrice.totalUah,
      front: sides.front.artwork
        ? {
            file: sides.front.artwork.label,
            px: `${sides.front.effectiveW}×${sides.front.effectiveH}`,
            knockout: sides.front.editor.knockout.enabled ? `${sides.front.knockoutPct}%` : 'off',
            vignette: sides.front.editor.vignette.shape,
          }
        : null,
      back: sides.back.artwork
        ? {
            file: sides.back.artwork.label,
            px: `${sides.back.effectiveW}×${sides.back.effectiveH}`,
            knockout: sides.back.editor.knockout.enabled ? `${sides.back.knockoutPct}%` : 'off',
            vignette: sides.back.editor.vignette.shape,
          }
        : null,
    };

    const jsonPayload = JSON.stringify(payload, null, 2);
    const textSummary = [
      'PRESSLAB — Замовлення',
      `${garmentSpec.label} · ${blankColor.label} · Розмір ${selectedSize} · ${sidesText}`,
      `Принт (${sideLabel}): ${curSideState.artwork?.label ?? '—'}`,
      `Якість: ${curDpi.dpi || 0} DPI (${DPI_STATUS_LABELS[curDpi.status]})`,
      `Просвіт тканини: ${curSideState.editor.knockout.enabled ? `${curSideState.knockoutPct}%` : 'ні'} · Віньєтка: ${curSideState.editor.vignette.shape}`,
      `Тираж: ${selectedQty} шт · ${formatUah(activePrice.totalUah)}`,
    ].join('\n');

    setBriefData({
      view: garmentType,
      viewLabel: garmentSpec.label,
      zone: activeSide === 'front' ? 'chest' : 'back',
      zoneLabel: sidesText,
      blankColor: blankColor.id,
      blankColorLabel: blankColor.label,
      sizeLabel: selectedSize,
      artworkLabel: curSideState.artwork?.label ?? (hasAnyPrint ? sides[otherSide].artwork?.label ?? 'Макет' : 'Без файлу'),
      isVector: Boolean(curSideState.artwork?.isVector),
      widthMm: curMetrics.widthMm,
      heightMm: curMetrics.heightMm,
      rotationDeg: curSideState.transform.rotationDeg,
      scalePct: Math.round(curSideState.transform.scale * 100),
      dpi: curDpi.dpi,
      minDpi: DPI_THRESHOLDS.ok,
      warnDpi: DPI_THRESHOLDS.warn,
      status: curDpi.status,
      outOfSafeZone: curMetrics.outOfZone,
      alphaThreshold: curSideState.editor.knockout.enabled ? curSideState.editor.knockout.tolerance : 0,
      edgeTrim: 0,
      previewMode: curSideState.editor.showOriginal ? 'before' : 'after',
      quantity: selectedQty,
      unitUah: activePrice.unitUah,
      totalUah: activePrice.totalUah,
      meters,
      alphaPreviewUrl: buildActiveAlphaPng(),
      mockupPreviewUrl: buildMockupPngDataUrl(),
      jsonPayload,
      textSummary,
    });
    setIsBriefOpen(true);
    onSyncMeters?.(meters);
  };

  const needsSideProcessing = (editor: PrintEditorState): boolean =>
    Boolean(
      (editor.knockout.enabled && editor.knockout.strength > 0) ||
        (editor.vignette.shape !== 'off' && editor.vignette.strength > 0) ||
        (editor.upscale.factor > 1 && editor.upscale.engine === 'classic') ||
        editor.bgRemove.mode === 'black' ||
        editor.bgRemove.mode === 'white' ||
        editor.bgRemove.mode === 'custom'
    );

  const buildEditedPrintFileName = (rawName: string): string => {
    const clean = (rawName || 'print.png').trim();
    const dotIdx = clean.lastIndexOf('.');
    const base = dotIdx > 0 ? clean.slice(0, dotIdx) : clean;
    const normalized = base.replace(/_edited$/i, '') || 'print';
    return `${normalized}_edited.png`;
  };

  const canvasToPngBlob = (canvas: HTMLCanvasElement): Promise<Blob | null> =>
    new Promise((resolve) => {
      try {
        canvas.toBlob((blob) => resolve(blob), 'image/png');
      } catch {
        resolve(null);
      }
    });

  const buildSidePrintSpec = (
    side: ShirtSide,
    overrides?: {
      fileName?: string;
      mimeType?: string;
      sizeBytes?: number;
      isVector?: boolean;
      effectiveW?: number;
      effectiveH?: number;
      knockedOutPct?: number;
      processed?: boolean;
    }
  ): ArtworkPrintSpec | null => {
    const s = sides[side];
    if (!s.artwork) return null;
    const m = side === 'front' ? frontMetrics : backMetrics;
    const d = side === 'front' ? frontDpi : backDpi;
    return {
      side,
      fileName: overrides?.fileName ?? s.artwork.label,
      mimeType: overrides?.mimeType ?? s.artwork.mimeType,
      sizeBytes: overrides?.sizeBytes ?? s.artwork.sizeBytes,
      isVector: overrides?.isVector ?? s.artwork.isVector,
      naturalPxW: s.artwork.natW,
      naturalPxH: s.artwork.natH,
      effectivePxW: overrides?.effectiveW ?? (s.effectiveW || s.artwork.natW),
      effectivePxH: overrides?.effectiveH ?? (s.effectiveH || s.artwork.natH),
      widthMm: m.widthMm,
      heightMm: m.heightMm,
      rotationDeg: s.transform.rotationDeg,
      scale: Number(s.transform.scale.toFixed(3)),
      offsetNx: Number(s.transform.nx.toFixed(4)),
      offsetNy: Number(s.transform.ny.toFixed(4)),
      dpi: d.dpi,
      status: d.status,
      outOfSafeZone: m.outOfZone,
      knockout: {
        enabled: s.editor.knockout.enabled,
        tolerance: s.editor.knockout.tolerance,
        softness: s.editor.knockout.softness,
        strength: s.editor.knockout.strength,
        knockedOutPct: overrides?.knockedOutPct ?? s.knockoutPct,
      },
      vignette: {
        shape: s.editor.vignette.shape,
        strength: s.editor.vignette.strength,
        feather: s.editor.vignette.feather,
      },
      upscale: {
        factor: s.editor.upscale.factor,
        sharpness: s.editor.upscale.sharpness,
        engine: s.editor.upscale.engine,
      },
      processed: Boolean(overrides?.processed),
    };
  };

  const handleOpenLeadFromBrief = async () => {
    const hasFrontPrint = Boolean(sidesRef.current.front.artwork);
    const hasBackPrint = Boolean(sidesRef.current.back.artwork);
    const meters = Math.max(0.5, Number((((curMetrics.heightMm * (hasFrontPrint && hasBackPrint ? 2 : 1)) * selectedQty) / 1000).toFixed(1)));
    const sidesText =
      hasFrontPrint && hasBackPrint
        ? 'Перед + Зад'
        : hasFrontPrint
          ? 'Перед'
          : hasBackPrint
            ? 'Зад'
            : 'Без файлу';
    const artworkFiles: Partial<Record<GarmentSide, File>> = {};
    const sideSpecOverrides: Partial<Record<GarmentSide, Parameters<typeof buildSidePrintSpec>[1]>> = {};

    const MAX_EXPORT_PNG_DIM = 4096;
    const FALLBACK_EXPORT_PNG_DIM = 2400;
    const MAX_EXPORT_PNG_BYTES = 24 * 1024 * 1024;

    setUploadError(null);

    for (const side of ['front', 'back'] as const) {
      const s = sidesRef.current[side];
      if (!s.artwork) continue;

      if (needsSideProcessing(s.editor)) {
        const img = sourceArtImgsRef.current[side];
        if (!img || !img.complete || img.naturalWidth <= 0) {
          setUploadError(
            `Не вдалося підготувати оброблений макет (${side === 'front' ? 'перед' : 'спина'}). Спробуйте перезавантажити файл.`
          );
          return;
        }

        try {
          const targetDim = Math.max(MAX_EXPORT_PNG_DIM, img.naturalWidth, img.naturalHeight);
          let rendered = renderEditedPrintCanvas(img, s.editor, targetDim, {
            garmentHex: blankColor.hex,
          });
          let blob = await canvasToPngBlob(rendered.canvas);

          // If a very large lossless PNG exceeds upload ceiling, re-render at 2400px (still PNG with alpha, never JPEG)
          if (blob && blob.size > MAX_EXPORT_PNG_BYTES) {
            rendered = renderEditedPrintCanvas(img, s.editor, FALLBACK_EXPORT_PNG_DIM, {
              garmentHex: blankColor.hex,
            });
            blob = await canvasToPngBlob(rendered.canvas);
          }

          if (!blob || blob.size === 0) {
            throw new Error('empty_png_blob');
          }
          if (blob.size > 25 * 1024 * 1024) {
            setUploadError(
              `Оброблений PNG (${side === 'front' ? 'перед' : 'спина'}) перевищує ліміт 25 МБ.`
            );
            return;
          }

          const editedName = buildEditedPrintFileName(s.artwork.label);
          const editedFile = new File([blob], editedName, { type: 'image/png' });
          artworkFiles[side] = editedFile;
          sideSpecOverrides[side] = {
            fileName: editedName,
            mimeType: 'image/png',
            sizeBytes: editedFile.size,
            isVector: false,
            effectiveW: rendered.effectiveW,
            effectiveH: rendered.effectiveH,
            knockedOutPct: rendered.knockedOutPct,
            processed: true,
          };
        } catch {
          setUploadError(
            `Не вдалося відрендерити оброблений макет (${side === 'front' ? 'перед' : 'спина'}). Оформлення зупинено, щоб не відправити сирий файл.`
          );
          return;
        }
      } else {
        if (artworkFilesRef.current[side]) {
          artworkFiles[side] = artworkFilesRef.current[side]!;
        }
        sideSpecOverrides[side] = { processed: false };
      }
    }

    const mockupFiles: Partial<Record<GarmentSide, File>> = buildBothSideMockupFiles();

    onOpenBrief({
      view: garmentType,
      zone: activeSide === 'front' ? 'chest' : 'back',
      blankColor: blankColor.id,
      blankColorLabel: blankColor.label,
      garmentType,
      garmentLabel: garmentSpec.label,
      modelName: garmentSpec.modelName,
      size: selectedSize,
      printCount: hasBothPrints ? 2 : 1,
      sidesLabel: sidesText,
      artworkLabel: curSideState.artwork?.label ?? 'Макет',
      widthMm: curMetrics.widthMm,
      heightMm: curMetrics.heightMm,
      meters,
      quantity: selectedQty,
      unitUah: activePrice.unitUah,
      discountPct: activePrice.discountPct,
      dpi: curDpi.dpi,
      status: curDpi.status,
      totalUah: activePrice.totalUah,
      prints: {
        front: buildSidePrintSpec('front', sideSpecOverrides.front),
        back: buildSidePrintSpec('back', sideSpecOverrides.back),
      },
      artworkFiles,
      mockupFiles,
    });
  };

  const statusBadgeClass =
    curDpi.status === 'OK'
      ? 'pl-status-ok'
      : curDpi.status === 'WARN'
        ? 'pl-status-warn'
        : 'pl-status-fail';

  const activeUpscaleFactor = curSideState.editor.upscale.factor;
  const upscalePreviewDims = curSideState.artwork
    ? computeUpscaleDimensions(
        curSideState.artwork.natW,
        curSideState.artwork.natH,
        activeUpscaleFactor
      )
    : null;



  return (
    <div className="flex flex-col gap-4 pl-rise" data-configurator="print-configurator">
      <input
        ref={fileInputRef}
        type="file"
        accept={ARTWORK_INPUT_ACCEPT}
        onChange={handleFileInputChange}
        className="sr-only"
        aria-label="Завантажити фото принта"
      />

      {/* Minimalist studio toolbar: product, side, PNG export, single primary CTA */}
      <div className="pl-studio-toolbar rounded-2xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <SlidingTabs
            options={GARMENT_TYPE_TABS}
            value={garmentType}
            onChange={(nextType) => setGarmentType(nextType)}
            ariaLabel="Тип виробу"
            size="sm"
          />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportPng}
            className="pl-tool-chip h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            PNG
          </button>
          <ShimmerButton
            variant="primary"
            size="sm"
            shimmer={false}
            magnetic={false}
            disabled={isQualityBlocked}
            onClick={handleOpenOrderBrief}
            title={
              isQualityBlocked
                ? 'Занадто мала роздільність для друку — зменш принт або заміни файл'
                : undefined
            }
            className="h-8 px-4 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          >
            {isQualityBlocked ? 'Покращ фото' : 'Замовити'}
          </ShimmerButton>
        </div>
      </div>

      {/* Main studio grid: dual-garment stage + calm 3-tab inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_312px] gap-4 items-stretch">
        {/* LEFT: Dual garment canvas (LEFT = FRONT, RIGHT = BACK) */}
        <div className="relative min-w-0 flex flex-col gap-2">
          <div
            ref={hostRef}
            onDragOver={handleDragOver}
            onDragLeave={() => setDropSide(null)}
            onDrop={handleDrop}
            className="pl-studio-stage relative z-10 w-full rounded-2xl border overflow-hidden"
            style={{ height: canvasSize.h }}
          >
            <canvas
              ref={canvasRef}
              style={{ touchAction: 'none' }}
              aria-label={`Конструктор ${garmentGenitive}: зліва перед, справа зад`}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerEnd}
              onPointerCancel={handlePointerEnd}
              onLostPointerCapture={handlePointerEnd}
              className={`absolute inset-0 w-full h-full block select-none ${
                isDragging ? 'cursor-grabbing' : 'cursor-pointer'
              }`}
            />

            {/* Minimalist inline upload triggers directly on empty sides */}
            {(['front', 'back'] as ShirtSide[]).map((side) => {
              if (sides[side].artwork) return null;
              const layout = layouts[side];
              const leftPct = ((layout.safeZone.x + layout.safeZone.w / 2) / canvasSize.w) * 100;
              const topPct = ((layout.safeZone.y + layout.safeZone.h / 2) / canvasSize.h) * 100;
              const isSelected = activeSide === side;
              return (
                <button
                  key={side}
                  type="button"
                  onClick={() => triggerUpload(side)}
                  style={{
                    left: `${leftPct}%`,
                    top: `${topPct}%`,
                    transform: 'translate(-50%, -50%)',
                  }}
                  className={`pl-upload-chip-canvas absolute rounded-xl px-3.5 py-2.5 flex flex-col items-center gap-1 cursor-pointer ${
                    isSelected ? 'opacity-100' : 'opacity-72 hover:opacity-100'
                  }`}
                  aria-label={`Завантажити принт на ${side === 'front' ? 'перед' : 'зад'}`}
                >
                  <Upload className="w-3.5 h-3.5 text-[#F5F5F7]" aria-hidden="true" />
                  <span className="text-[11px] font-medium text-[#F5F5F7] whitespace-nowrap">
                    {side === 'front' ? 'Перед' : 'Зад'}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Quiet caption below canvas: concise hint only before upload, metrics once loaded */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-1 min-h-[20px] text-[11px] font-mono text-[var(--pl-ink-muted)] tabular-nums">
            {uploadError ? (
              <span className="text-[#DC2626] font-sans">{uploadError}</span>
            ) : !hasAnyPrint ? (
              <span className="font-sans">Перетягніть фото на перед або зад {garmentGenitive}</span>
            ) : (
              <span className="truncate">
                {curSideState.artwork
                  ? `${curSideState.artwork.label}`
                  : activeSide === 'front'
                    ? 'Перед порожній'
                    : 'Зад порожній'}
              </span>
            )}

            <div className="flex items-center gap-2 shrink-0">
              {curSideState.artwork ? (
                <>
                  <span>
                    {curMetrics.widthMm}×{curMetrics.heightMm} мм
                  </span>
                  <span className="opacity-35">·</span>
                  <span>{curSideState.transform.rotationDeg}°</span>
                  <span className="opacity-35">·</span>
                  <span className={`font-semibold ${curDpi.status === 'FAIL' ? 'text-[#DC2626]' : 'text-[var(--pl-ink)]'}`}>
                    {curDpi.dpi} DPI
                  </span>
                </>
              ) : (
                <span>{activeSide === 'front' ? '28×32 см' : '34×42 см'}</span>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT: Minimalist 3-tab inspector with progressive disclosure */}
        <aside className="pl-editor-panel relative z-10 rounded-2xl p-4 flex flex-col gap-4">
          {/* Active side readout (unboxed typography, zero dot clutter) */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--pl-ink)]">
              {activeSide === 'front' ? 'Перед' : 'Зад'}
              {isProcessing && (
                <span className="ml-2 text-[11px] font-normal text-[var(--pl-ink-muted)]">
                  обробка…
                </span>
              )}
            </span>

            {curSideState.artwork ? (
              <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold ${statusBadgeClass}`}>
                {DPI_STATUS_LABELS[curDpi.status]}
              </span>
            ) : (
              <span className="text-[11px] text-[var(--pl-ink-dim)]">Без файлу</span>
            )}
          </div>

          {/* Unprintable quality alert (< 90 DPI) */}
          {isLowQualityWarning && (
            <div className="rounded-xl p-3 border border-[rgba(220,38,38,0.35)] bg-[rgba(220,38,38,0.08)] flex flex-col gap-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#DC2626]">
                  Замало для друку ({curDpi.dpi} DPI)
                </p>
                <p className="text-[11px] leading-snug text-[var(--pl-ink-soft)] mt-0.5">
                  {curSideState.artwork?.natW}×{curSideState.artwork?.natH} px — зменшіть принт або замініть файл.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {canAutoShrinkToSafeDpi && (
                  <button
                    type="button"
                    onClick={handleAutoFitToMinDpi}
                    className="pl-tool-chip pl-tool-chip-active flex-1 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Зменшити
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => triggerUpload(activeSide)}
                  className="pl-tool-chip flex-1 py-1.5 rounded-lg text-[11px] font-medium cursor-pointer whitespace-nowrap"
                >
                  Замінити
                </button>
              </div>
            </div>
          )}

          {/* 3 clear inspector tabs */}
          <SlidingTabs
            options={EDITOR_TABS}
            value={editorTab}
            onChange={(tab) => setEditorTab(tab)}
            ariaLabel="Налаштування макета"
            size="sm"
            className="w-full"
          />

          <div className="flex flex-col gap-4 flex-1">
            {editorTab === 'layout' && (
              <>
                {/* Garment color & size */}
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-[var(--pl-ink-muted)]">Колір</span>
                    <div
                      className="flex items-center gap-2"
                      role="radiogroup"
                      aria-label={`Колір ${garmentGenitive}`}
                    >
                      {BLANK_COLORS.map((swatch) => {
                        const active = swatch.id === blankColorId;
                        return (
                          <button
                            key={swatch.id}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            aria-label={swatch.label}
                            title={swatch.label}
                            onClick={() => setBlankColorId(swatch.id)}
                            className={`w-5 h-5 rounded-full border transition-transform duration-150 cursor-pointer ${
                              active
                                ? 'ring-2 ring-[var(--pl-ink)] ring-offset-2 ring-offset-[var(--pl-bg-elevated)] border-transparent scale-105'
                                : 'border-[var(--pl-line-strong)] hover:scale-110'
                            }`}
                            style={{ backgroundColor: swatch.hex }}
                          />
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-[var(--pl-ink-muted)]">Розмір</span>
                      <button
                        type="button"
                        onClick={() => setIsSizeGuideOpen(true)}
                        className="text-[11px] text-[var(--pl-ink-muted)] hover:text-[var(--pl-ink)] inline-flex items-center gap-1 underline underline-offset-4 cursor-pointer"
                      >
                        <Ruler className="w-3 h-3" aria-hidden="true" />
                        Сітка
                      </button>
                    </div>
                    <div
                      className="grid grid-cols-5 gap-1"
                      role="radiogroup"
                      aria-label={`Розмір ${garmentGenitive}`}
                    >
                      {GARMENT_SIZES.map((sz) => {
                        const active = sz.id === selectedSize;
                        return (
                          <button
                            key={sz.id}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => setSelectedSize(sz.id)}
                            className={`h-8 rounded-lg text-xs font-mono cursor-pointer ${
                              active
                                ? 'pl-tool-chip pl-tool-chip-active font-semibold'
                                : 'pl-tool-chip border-transparent bg-transparent'
                            }`}
                          >
                            {sz.id}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Primary file & editor actions */}
                <div className="pt-3 border-t border-[var(--pl-line-soft)] flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => triggerUpload(activeSide)}
                    className="pl-tool-chip flex-1 h-9 px-3 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    {curSideState.artwork ? 'Замінити' : 'Завантажити'}
                  </button>
                  <button
                    type="button"
                    disabled={!curSideState.artwork}
                    onClick={() => handleOpenBigEditor()}
                    className="pl-tool-chip h-9 px-3 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Редактор
                  </button>
                  {curSideState.artwork && (
                    <button
                      type="button"
                      onClick={() =>
                        updateActiveEditor((ed) => ({ ...ed, showOriginal: !ed.showOriginal }))
                      }
                      title={
                        curSideState.editor.showOriginal
                          ? 'Показати з ефектами'
                          : 'Порівняти з оригіналом'
                      }
                      aria-label={
                        curSideState.editor.showOriginal
                          ? 'Показати з ефектами'
                          : 'Порівняти з оригіналом'
                      }
                      className={`pl-tool-chip h-9 w-9 rounded-xl inline-flex items-center justify-center shrink-0 cursor-pointer ${
                        curSideState.editor.showOriginal ? 'pl-tool-chip-active' : ''
                      }`}
                    >
                      {curSideState.editor.showOriginal ? (
                        <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </button>
                  )}
                </div>

                {/* Transform controls */}
                <div className="pt-3 border-t border-[var(--pl-line-soft)] flex flex-col gap-3">
                  <label className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[var(--pl-ink-muted)]">Масштаб</span>
                      <span className="font-mono tabular-nums text-[var(--pl-ink)]">
                        {Math.round(curSideState.transform.scale * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={MIN_SCALE}
                      max={MAX_SCALE}
                      step={0.02}
                      disabled={!curSideState.artwork}
                      value={curSideState.transform.scale}
                      style={sliderFillStyle(curSideState.transform.scale, MIN_SCALE, MAX_SCALE)}
                      onChange={(e) =>
                        setSides((prev) => ({
                          ...prev,
                          [activeSide]: {
                            ...prev[activeSide],
                            transform: {
                              ...prev[activeSide].transform,
                              scale: Number(e.target.value),
                            },
                          },
                        }))
                      }
                      className="pl-slider w-full"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[var(--pl-ink-muted)]">Поворот</span>
                      <span className="font-mono tabular-nums text-[var(--pl-ink)]">
                        {curSideState.transform.rotationDeg}°
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      step={1}
                      disabled={!curSideState.artwork}
                      value={curSideState.transform.rotationDeg}
                      style={sliderFillStyle(curSideState.transform.rotationDeg, -180, 180)}
                      onChange={(e) =>
                        setSides((prev) => ({
                          ...prev,
                          [activeSide]: {
                            ...prev[activeSide],
                            transform: {
                              ...prev[activeSide].transform,
                              rotationDeg: Number(e.target.value),
                            },
                          },
                        }))
                      }
                      className="pl-slider w-full"
                    />
                  </label>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={!curSideState.artwork}
                      onClick={handleCenter}
                      className="pl-tool-chip flex-1 h-8 rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      <Crosshair className="w-3 h-3" aria-hidden="true" />
                      Центр
                    </button>
                    <button
                      type="button"
                      disabled={!curSideState.artwork}
                      onClick={handleReset}
                      className="pl-tool-chip flex-1 h-8 rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      <RotateCcw className="w-3 h-3" aria-hidden="true" />
                      Скинути
                    </button>
                    <button
                      type="button"
                      disabled={!curSideState.artwork}
                      onClick={handleClearSide}
                      aria-label="Видалити принт"
                      title="Видалити принт"
                      className="pl-tool-chip h-8 w-8 rounded-lg inline-flex items-center justify-center cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </>
            )}

            {editorTab === 'effects' && (
              <>
                {/* Knockout (fabric bleed-through) with 3 presets + collapsible fine controls */}
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[var(--pl-ink)]">Просвіт тканини</p>
                      <p className="text-[11px] text-[var(--pl-ink-muted)] truncate">
                        {blankColor.label} ·{' '}
                        {curSideState.editor.knockout.enabled
                          ? `${curSideState.knockoutPct}%`
                          : 'вимкнено'}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={curSideState.editor.knockout.enabled}
                      aria-label={`Вирізати колір ${garmentGenitive}`}
                      disabled={!curSideState.artwork}
                      onClick={() =>
                        updateActiveEditor((ed) => ({
                          ...ed,
                          knockout: { ...ed.knockout, enabled: !ed.knockout.enabled },
                          showOriginal: false,
                        }))
                      }
                      className="pl-mini-switch shrink-0"
                    >
                      <span className="pl-mini-switch-thumb" />
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {KNOCKOUT_PRESETS.map((preset) => {
                      const active =
                        curSideState.editor.knockout.enabled &&
                        curSideState.editor.knockout.tolerance === preset.tolerance &&
                        curSideState.editor.knockout.softness === preset.softness;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          disabled={!curSideState.artwork}
                          onClick={() =>
                            updateActiveEditor((ed) => ({
                              ...ed,
                              knockout: {
                                enabled: true,
                                tolerance: preset.tolerance,
                                softness: preset.softness,
                                strength: preset.strength,
                              },
                              showOriginal: false,
                            }))
                          }
                          className={`py-1.5 px-1 rounded-lg text-[11px] font-medium cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                            active ? 'pl-tool-chip pl-tool-chip-active' : 'pl-tool-chip'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    aria-expanded={showKnockoutAdvanced}
                    onClick={() => setShowKnockoutAdvanced((prev) => !prev)}
                    className="self-start text-[11px] text-[var(--pl-ink-muted)] hover:text-[var(--pl-ink)] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-150 ${
                        showKnockoutAdvanced ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                    Детальніше
                  </button>

                  {showKnockoutAdvanced && (
                    <div className="flex flex-col gap-2.5 pt-1">
                      <label className="flex flex-col gap-0.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-[var(--pl-ink-muted)]">Чутливість</span>
                          <span className="font-mono tabular-nums text-[var(--pl-ink)]">
                            {curSideState.editor.knockout.tolerance}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={4}
                          max={110}
                          step={1}
                          disabled={!curSideState.artwork || !curSideState.editor.knockout.enabled}
                          value={curSideState.editor.knockout.tolerance}
                          style={sliderFillStyle(curSideState.editor.knockout.tolerance, 4, 110)}
                          onChange={(e) =>
                            updateActiveEditor((ed) => ({
                              ...ed,
                              knockout: { ...ed.knockout, tolerance: Number(e.target.value) },
                              showOriginal: false,
                            }))
                          }
                          className="pl-slider w-full"
                        />
                      </label>

                      <label className="flex flex-col gap-0.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-[var(--pl-ink-muted)]">М’якість</span>
                          <span className="font-mono tabular-nums text-[var(--pl-ink)]">
                            {curSideState.editor.knockout.softness}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={5}
                          max={80}
                          step={1}
                          disabled={!curSideState.artwork || !curSideState.editor.knockout.enabled}
                          value={curSideState.editor.knockout.softness}
                          style={sliderFillStyle(curSideState.editor.knockout.softness, 5, 80)}
                          onChange={(e) =>
                            updateActiveEditor((ed) => ({
                              ...ed,
                              knockout: { ...ed.knockout, softness: Number(e.target.value) },
                              showOriginal: false,
                            }))
                          }
                          className="pl-slider w-full"
                        />
                      </label>

                      <label className="flex flex-col gap-0.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-[var(--pl-ink-muted)]">Прозорість</span>
                          <span className="font-mono tabular-nums text-[var(--pl-ink)]">
                            {curSideState.editor.knockout.strength}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={10}
                          max={100}
                          step={5}
                          disabled={!curSideState.artwork || !curSideState.editor.knockout.enabled}
                          value={curSideState.editor.knockout.strength}
                          style={sliderFillStyle(curSideState.editor.knockout.strength, 10, 100)}
                          onChange={(e) =>
                            updateActiveEditor((ed) => ({
                              ...ed,
                              knockout: { ...ed.knockout, strength: Number(e.target.value) },
                              showOriginal: false,
                            }))
                          }
                          className="pl-slider w-full"
                        />
                      </label>
                    </div>
                  )}
                </div>

                {/* Vignette */}
                <div className="pt-3 border-t border-[var(--pl-line-soft)] flex flex-col gap-2.5">
                  <span className="text-xs font-medium text-[var(--pl-ink)]">Віньєтка</span>
                  <div className="grid grid-cols-4 gap-1">
                    {VIGNETTE_SHAPES.map((s) => {
                      const active = curSideState.editor.vignette.shape === s.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          disabled={!curSideState.artwork}
                          onClick={() =>
                            updateActiveEditor((ed) => ({
                              ...ed,
                              vignette: { ...ed.vignette, shape: s.id },
                              showOriginal: false,
                            }))
                          }
                          className={`py-1.5 px-1 rounded-lg text-[11px] font-medium cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                            active ? 'pl-tool-chip pl-tool-chip-active' : 'pl-tool-chip'
                          }`}
                        >
                          {s.label}
                        </button>
                      );
                    })}
                  </div>

                  {curSideState.editor.vignette.shape !== 'off' && (
                    <div className="flex flex-col gap-2">
                      <label className="flex flex-col gap-0.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-[var(--pl-ink-muted)]">Сила</span>
                          <span className="font-mono tabular-nums text-[var(--pl-ink)]">
                            {curSideState.editor.vignette.strength}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={1}
                          disabled={!curSideState.artwork}
                          value={curSideState.editor.vignette.strength}
                          style={sliderFillStyle(curSideState.editor.vignette.strength, 0, 100)}
                          onChange={(e) =>
                            updateActiveEditor((ed) => ({
                              ...ed,
                              vignette: { ...ed.vignette, strength: Number(e.target.value) },
                              showOriginal: false,
                            }))
                          }
                          className="pl-slider w-full"
                        />
                      </label>

                      <label className="flex flex-col gap-0.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-[var(--pl-ink-muted)]">Ширина</span>
                          <span className="font-mono tabular-nums text-[var(--pl-ink)]">
                            {curSideState.editor.vignette.feather}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={10}
                          max={100}
                          step={1}
                          disabled={!curSideState.artwork}
                          value={curSideState.editor.vignette.feather}
                          style={sliderFillStyle(curSideState.editor.vignette.feather, 10, 100)}
                          onChange={(e) =>
                            updateActiveEditor((ed) => ({
                              ...ed,
                              vignette: { ...ed.vignette, feather: Number(e.target.value) },
                              showOriginal: false,
                            }))
                          }
                          className="pl-slider w-full"
                        />
                      </label>
                    </div>
                  )}
                </div>

                {/* Quality / Upscale */}
                <div className="pt-3 border-t border-[var(--pl-line-soft)] flex flex-col gap-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[var(--pl-ink)] inline-flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      Якість
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-[var(--pl-ink-muted)]">
                      {curSideState.artwork && upscalePreviewDims
                        ? curSideState.artwork.isVector
                          ? 'SVG'
                          : activeUpscaleFactor === 1
                            ? `${curSideState.artwork.natW}×${curSideState.artwork.natH}`
                            : `${upscalePreviewDims.w}×${upscalePreviewDims.h}`
                        : '—'}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {UPSCALE_OPTIONS.map((opt) => {
                      const active = curSideState.editor.upscale.factor === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          disabled={!curSideState.artwork || curSideState.artwork.isVector}
                          onClick={() =>
                            updateActiveEditor((ed) => ({
                              ...ed,
                              upscale: { ...ed.upscale, engine: 'classic', factor: opt.value },
                              showOriginal: false,
                            }))
                          }
                          className={`py-1.5 rounded-lg text-[11px] font-mono font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                            active ? 'pl-tool-chip pl-tool-chip-active' : 'pl-tool-chip'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    aria-expanded={showExternalUpscalers}
                    onClick={() => setShowExternalUpscalers((prev) => !prev)}
                    className="self-start text-[11px] text-[var(--pl-ink-muted)] hover:text-[var(--pl-ink)] inline-flex items-center gap-1 cursor-pointer mt-0.5"
                  >
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-150 ${
                        showExternalUpscalers ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                    Зовнішні апскейлери
                  </button>

                  {showExternalUpscalers && (
                    <div className="flex flex-col gap-1.5">
                      {FREE_4K_UPSCALERS.map((site) => (
                        <a
                          key={site.id}
                          href={site.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="pl-tool-chip rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2 no-underline"
                        >
                          <div className="min-w-0">
                            <p className="text-[11px] font-medium text-[var(--pl-ink)] truncate">
                              {site.name}
                            </p>
                            <p className="text-[10px] font-mono text-[var(--pl-ink-muted)] truncate">
                              {site.badge}
                            </p>
                          </div>
                          <ExternalLink className="w-3 h-3 text-[var(--pl-ink-muted)] shrink-0" aria-hidden="true" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            {editorTab === 'run' && (
              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-2">
                  <span className="text-xs text-[var(--pl-ink-muted)]">Кількість</span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {RUN_QUANTITIES.map((qty) => {
                      const active = !isCustomQty && selectedQty === qty;
                      return (
                        <button
                          key={qty}
                          type="button"
                          onClick={() => {
                            setIsCustomQty(false);
                            setSelectedQty(qty);
                          }}
                          className={`h-9 rounded-lg text-xs font-mono font-semibold tabular-nums cursor-pointer ${
                            active ? 'pl-tool-chip pl-tool-chip-active' : 'pl-tool-chip'
                          }`}
                        >
                          {qty}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => {
                        setIsCustomQty(true);
                        const parsed = clamp(Number.parseInt(customQtyInput, 10) || 10, 1, 500);
                        setCustomQtyInput(String(parsed));
                        setSelectedQty(parsed);
                      }}
                      className={`h-9 rounded-lg text-[11px] font-medium cursor-pointer ${
                        isCustomQty ? 'pl-tool-chip pl-tool-chip-active' : 'pl-tool-chip'
                      }`}
                    >
                      Своє
                    </button>
                  </div>

                  {isCustomQty && (
                    <label className="flex items-center justify-between gap-3 pt-1">
                      <span className="text-xs text-[var(--pl-ink-muted)]">Штук (1–500)</span>
                      <input
                        type="number"
                        min={1}
                        max={500}
                        inputMode="numeric"
                        value={customQtyInput}
                        onChange={(e) => {
                          setCustomQtyInput(e.target.value);
                          const parsed = Number.parseInt(e.target.value, 10);
                          if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 500) {
                            setSelectedQty(parsed);
                          }
                        }}
                        onBlur={() => {
                          const clamped = clamp(Number.parseInt(customQtyInput, 10) || 1, 1, 500);
                          setCustomQtyInput(String(clamped));
                          setSelectedQty(clamped);
                        }}
                        className="w-24 h-8 px-2.5 rounded-lg bg-[var(--pl-bg)] border border-[var(--pl-line-strong)] text-right text-xs font-mono tabular-nums text-[var(--pl-ink)]"
                      />
                    </label>
                  )}
                </div>

                <div className="pt-3 border-t border-[var(--pl-line-soft)] flex flex-col gap-1.5 text-xs text-[var(--pl-ink-muted)]">
                  <div className="flex justify-between">
                    <span>Друк</span>
                    <span className="text-[var(--pl-ink)]">
                      {hasBothPrints ? 'Перед + зад' : activeSide === 'front' ? 'Перед' : 'Зад'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>За штуку</span>
                    <span className="font-mono tabular-nums text-[var(--pl-ink)]">
                      {formatUah(activePrice.unitUah)}
                    </span>
                  </div>
                  {activePrice.discountPct > 0 && (
                    <div className="flex justify-between">
                      <span>Знижка</span>
                      <span className="font-mono tabular-nums text-[var(--pl-ink)]">
                        −{activePrice.discountPct}%
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Single authoritative summary price at bottom of inspector */}
          <div className="pt-3 border-t border-[var(--pl-line-soft)] flex items-baseline justify-between gap-2 mt-auto">
            <span className="text-xs text-[var(--pl-ink-muted)] tabular-nums">
              {selectedQty} шт · {hasBothPrints ? '2 сторони' : '1 сторона'}
            </span>
            <span className="text-lg font-mono font-bold tabular-nums text-[var(--pl-ink)]">
              {formatUah(activePrice.totalUah)}
            </span>
          </div>
        </aside>
      </div>

      <PrintEditorModal
        isOpen={isEditorModalOpen}
        initialTab={editorModalTab}
        sideLabel={activeSide === 'front' ? 'Перед' : 'Зад'}
        blankColor={blankColor}
        artworkLabel={curSideState.artwork?.label ?? 'Макет'}
        natW={curSideState.artwork?.natW ?? 0}
        natH={curSideState.artwork?.natH ?? 0}
        isVector={Boolean(curSideState.artwork?.isVector)}
        dpi={curDpi.dpi}
        dpiStatus={curDpi.status}
        knockedOutPct={curSideState.knockoutPct}
        editor={curSideState.editor}
        sourceImg={sourceArtImgsRef.current[activeSide]}
        processedCanvas={processedArtRef.current[activeSide]}
        onClose={() => setIsEditorModalOpen(false)}
        onUpdateEditor={updateActiveEditor}
        onResetEffects={handleReset}
        onDownloadPrintPng={handleDownloadPrintPng}
        onReplaceFile={() => triggerUpload(activeSide)}
      />

      <SizeGuideModal
        isOpen={isSizeGuideOpen}
        garmentType={garmentType}
        selectedSize={selectedSize}
        onSelectSize={(size) => setSelectedSize(size)}
        onClose={() => setIsSizeGuideOpen(false)}
      />

      <BriefModal
        isOpen={isBriefOpen}
        data={briefData}
        onClose={() => setIsBriefOpen(false)}
        onOpenWorkshopLead={handleOpenLeadFromBrief}
      />
    </div>
  );
}
