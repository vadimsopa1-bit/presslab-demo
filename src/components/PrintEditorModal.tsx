import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Download,
  ExternalLink,
  Layers,
  Maximize2,
  RotateCcw,
  Sparkles,
  SunMedium,
  Upload,
  X,
} from 'lucide-react';
import {
  DPI_STATUS_LABELS,
  DPI_THRESHOLDS,
  type BlankColorOption,
  type DpiStatus,
} from '../config/workshopConfig';
import { FREE_4K_UPSCALERS } from '../config/upscalers';
import type {
  PrintEditorState,
  UpscaleFactor,
  VignetteShape,
} from '../utils/printEditor';
import { computeUpscaleDimensions } from '../utils/printEditor';
import { ShimmerButton, SlidingTabs } from './ui/MotionPrimitives';

export type BigEditorTab = 'knockout' | 'vignette' | 'quality';
type PreviewBgMode = 'garment' | 'checker' | 'split';
type ZoomMode = 'fit' | '1x' | '2x';

export interface PrintEditorModalProps {
  isOpen: boolean;
  initialTab?: BigEditorTab;
  sideLabel: string;
  blankColor: BlankColorOption;
  artworkLabel: string;
  natW: number;
  natH: number;
  isVector: boolean;
  dpi: number;
  dpiStatus: DpiStatus;
  knockedOutPct: number;
  editor: PrintEditorState;
  sourceImg: HTMLImageElement | null;
  processedCanvas: HTMLCanvasElement | null;
  onClose: () => void;
  onUpdateEditor: (updater: (prev: PrintEditorState) => PrintEditorState) => void;
  onResetEffects: () => void;
  onDownloadPrintPng: () => void;
  onReplaceFile: () => void;
}

const MODAL_TABS: Array<{ id: BigEditorTab; label: string }> = [
  { id: 'knockout', label: 'Тканина' },
  { id: 'vignette', label: 'Віньєтка' },
  { id: 'quality', label: 'Якість' },
];

const VIGNETTE_SHAPES: Array<{ id: VignetteShape; label: string }> = [
  { id: 'off', label: 'Немає' },
  { id: 'radial', label: 'Коло' },
  { id: 'box', label: 'Рамка' },
  { id: 'bottom', label: 'Знизу' },
];

const CLASSIC_UPSCALE_OPTIONS: Array<{ value: UpscaleFactor; label: string }> = [
  { value: 1, label: '1×' },
  { value: 2, label: '×2' },
  { value: 4, label: '×4' },
];

const KNOCKOUT_PRESETS = [
  { id: 'soft', label: 'Делікатний', tolerance: 18, softness: 28, strength: 85 },
  { id: 'balanced', label: 'Баланс', tolerance: 30, softness: 34, strength: 100 },
  { id: 'vintage', label: 'Вінтаж', tolerance: 52, softness: 46, strength: 100 },
] as const;

export function PrintEditorModal({
  isOpen,
  initialTab = 'knockout',
  sideLabel,
  blankColor,
  artworkLabel,
  natW,
  natH,
  isVector,
  dpi,
  dpiStatus,
  knockedOutPct,
  editor,
  sourceImg,
  processedCanvas,
  onClose,
  onUpdateEditor,
  onResetEffects,
  onDownloadPrintPng,
  onReplaceFile,
}: PrintEditorModalProps) {
  const [tab, setTab] = useState<BigEditorTab>(initialTab);
  const [previewBg, setPreviewBg] = useState<PreviewBgMode>('garment');
  const [zoom, setZoom] = useState<ZoomMode>('fit');
  const [splitPct, setSplitPct] = useState<number>(52);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDraggingSplitRef = useRef(false);

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, onClose]);

  // Paint crisp large preview canvas (supports garment backdrop, transparency checker, and Before/After split)
  useEffect(() => {
    if (!isOpen || !sourceImg) return;
    const canvas = previewCanvasRef.current;
    if (!canvas) return;

    const srcW = Math.max(1, sourceImg.naturalWidth || natW || 800);
    const srcH = Math.max(1, sourceImg.naturalHeight || natH || 800);

    const maxFit = 760;
    let drawW = srcW;
    let drawH = srcH;

    if (zoom === 'fit') {
      const ratio = Math.min(maxFit / srcW, (maxFit * 0.82) / srcH);
      drawW = Math.max(240, Math.round(srcW * ratio));
      drawH = Math.max(200, Math.round(srcH * ratio));
    } else if (zoom === '1x') {
      const cap = Math.min(1, 1100 / Math.max(srcW, srcH));
      drawW = Math.max(1, Math.round(srcW * cap));
      drawH = Math.max(1, Math.round(srcH * cap));
    } else {
      const cap = Math.min(2, 1600 / Math.max(srcW, srcH));
      drawW = Math.max(1, Math.round(srcW * cap));
      drawH = Math.max(1, Math.round(srcH * cap));
    }

    canvas.width = drawW;
    canvas.height = drawH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, drawW, drawH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const afterDrawable: CanvasImageSource = processedCanvas ?? sourceImg;

    if (previewBg === 'split') {
      const splitX = Math.round((splitPct / 100) * drawW);
      // Left: Original
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, splitX, drawH);
      ctx.clip();
      ctx.drawImage(sourceImg, 0, 0, drawW, drawH);
      ctx.restore();

      // Right: Edited (after)
      ctx.save();
      ctx.beginPath();
      ctx.rect(splitX, 0, drawW - splitX, drawH);
      ctx.clip();
      ctx.drawImage(afterDrawable, 0, 0, drawW, drawH);
      ctx.restore();

      // Crisp split hairline
      ctx.save();
      ctx.strokeStyle = 'rgba(245, 245, 247, 0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(splitX, 0);
      ctx.lineTo(splitX, drawH);
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.drawImage(afterDrawable, 0, 0, drawW, drawH);
    }
  }, [isOpen, sourceImg, processedCanvas, previewBg, splitPct, zoom, natW, natH]);

  if (!isOpen) return null;

  const statusBadgeClass =
    dpiStatus === 'OK' ? 'pl-status-ok' : dpiStatus === 'WARN' ? 'pl-status-warn' : 'pl-status-fail';
  const classicPreviewDims = computeUpscaleDimensions(natW, natH, editor.upscale.factor);

  const updateSplitFromPointer = (clientX: number) => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = Math.max(4, Math.min(96, ((clientX - rect.left) / rect.width) * 100));
    setSplitPct(pct);
  };

  const previewSurfaceStyle: React.CSSProperties | undefined =
    previewBg === 'garment' || previewBg === 'split'
      ? { backgroundColor: blankColor.hex }
      : undefined;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-2 sm:p-4 lg:p-6 bg-black/84 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Великий редактор принту"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="pl-editor-panel w-full max-w-[1320px] h-[94dvh] sm:h-[88vh] rounded-2xl sm:rounded-3xl flex flex-col overflow-hidden shell-modal-enter">
        {/* Top bar */}
        <header className="px-4 sm:px-6 py-3.5 border-b border-[rgba(245,245,247,0.12)] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-[rgba(245,245,247,0.1)] border border-[rgba(245,245,247,0.18)] flex items-center justify-center shrink-0">
              <Maximize2 className="w-4 h-4 text-[#F5F5F7]" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-[#F5F5F7] tracking-[-0.015em] flex items-center gap-2">
                <span>Редактор принту</span>
                <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-md bg-[rgba(245,245,247,0.1)] text-[#C2C5CB]">
                  {sideLabel}
                </span>
              </h3>
              <p className="text-[11px] font-mono text-[#8A8E96] truncate max-w-[340px]">
                {artworkLabel} · {natW}×{natH} px
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[rgba(245,245,247,0.14)] text-[11px] font-mono text-[#C2C5CB]"
              title="Поточний колір футболки для просвіту тканини"
            >
              <span
                className="w-3 h-3 rounded-full border border-[rgba(245,245,247,0.35)]"
                style={{ backgroundColor: blankColor.hex }}
              />
              {blankColor.label}
            </span>
            {editor.knockout.enabled && knockedOutPct > 0 && (
              <span className="hidden md:inline-flex px-2 py-1 rounded-lg bg-[rgba(245,245,247,0.12)] text-[11px] font-mono text-[#F5F5F7]">
                Просвіт {knockedOutPct}%
              </span>
            )}
            <span className={`px-2 py-1 rounded-lg text-[11px] font-mono font-semibold ${statusBadgeClass}`}>
              {dpi} DPI · {DPI_STATUS_LABELS[dpiStatus]}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрити редактор"
              className="pl-tool-chip p-2 rounded-xl cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Body: Spacious Preview + Comfortable Controls */}
        <div className="flex-1 min-h-0 flex flex-col overflow-y-auto lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:overflow-hidden">
          {/* LEFT: Large interactive canvas stage */}
          <div className="min-w-0 shrink-0 lg:shrink min-h-[250px] lg:min-h-0 flex flex-col bg-[#060708] border-b lg:border-b-0 lg:border-r border-[rgba(245,245,247,0.12)] overflow-hidden">
            {/* Stage toolbar */}
            <div className="px-4 py-2.5 border-b border-[rgba(245,245,247,0.08)] flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1" role="tablist" aria-label="Фон перегляду">
                {(
                  [
                    { id: 'garment', label: 'На футболці' },
                    { id: 'checker', label: 'Прозорий' },
                    { id: 'split', label: 'До / Після' },
                  ] as Array<{ id: PreviewBgMode; label: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    role="tab"
                    aria-selected={previewBg === m.id}
                    onClick={() => setPreviewBg(m.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer ${
                      previewBg === m.id ? 'pl-tool-chip pl-tool-chip-active' : 'pl-tool-chip'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1">
                {(
                  [
                    { id: 'fit', label: 'Вписати' },
                    { id: '1x', label: '100%' },
                    { id: '2x', label: '200%' },
                  ] as Array<{ id: ZoomMode; label: string }>
                ).map((z) => (
                  <button
                    key={z.id}
                    type="button"
                    onClick={() => setZoom(z.id)}
                    className={`px-2 py-1 rounded-lg text-[10px] font-mono cursor-pointer ${
                      zoom === z.id ? 'pl-tool-chip pl-tool-chip-active' : 'pl-tool-chip'
                    }`}
                  >
                    {z.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Canvas viewport */}
            <div
              ref={stageRef}
              onPointerMove={(e) => {
                if (isDraggingSplitRef.current) updateSplitFromPointer(e.clientX);
              }}
              onPointerUp={() => {
                isDraggingSplitRef.current = false;
              }}
              onPointerCancel={() => {
                isDraggingSplitRef.current = false;
              }}
              className="relative flex-1 min-h-0 overflow-auto flex items-center justify-center p-4 sm:p-6"
              style={previewBg === 'checker' ? { backgroundColor: '#0A0B0E' } : previewSurfaceStyle}
            >
              {sourceImg ? (
                <div className="relative inline-flex max-w-full max-h-full items-center justify-center rounded-xl overflow-hidden shadow-[0_24px_70px_-20px_rgba(0,0,0,0.9)] ring-1 ring-[rgba(245,245,247,0.16)]">
                  {previewBg === 'checker' && (
                    <div className="pl-checker-bg absolute inset-0 pointer-events-none" />
                  )}
                  <canvas
                    ref={previewCanvasRef}
                    onPointerDown={(e) => {
                      if (previewBg === 'split') {
                        isDraggingSplitRef.current = true;
                        updateSplitFromPointer(e.clientX);
                      }
                    }}
                    className={`relative z-10 block ${
                      zoom === 'fit' ? 'max-w-full max-h-[42dvh] lg:max-h-[66vh] w-auto h-auto' : 'max-w-none'
                    } ${previewBg === 'split' ? 'cursor-ew-resize' : 'cursor-default'}`}
                  />

                  {previewBg === 'split' && (
                    <>
                      <span className="pointer-events-none absolute top-3 left-3 z-20 px-2 py-0.5 rounded bg-black/75 text-[10px] font-mono text-[#F5F5F7]">
                        Оригінал
                      </span>
                      <span className="pointer-events-none absolute top-3 right-3 z-20 px-2 py-0.5 rounded bg-black/75 text-[10px] font-mono text-[#F5F5F7]">
                        Результат
                      </span>
                    </>
                  )}
                </div>
              ) : (
                <p className="text-sm text-[#8A8E96]">Завантаж фото для редагування.</p>
              )}
            </div>
          </div>

          {/* RIGHT: Spacious Controls Panel */}
          <div className="min-h-0 flex flex-col overflow-y-auto p-4 sm:p-5 gap-4">
            <SlidingTabs
              options={MODAL_TABS}
              value={tab}
              onChange={(next) => setTab(next)}
              ariaLabel="Розділи редактора принту"
              size="sm"
              className="w-full shrink-0"
            />

            {/* TAB 1: Garment Color Knockout (fabric breathes through matching areas) */}
            {tab === 'knockout' && (
              <div className="flex flex-col gap-4">
                <div className="rounded-2xl p-3.5 bg-[rgba(245,245,247,0.05)] border border-[rgba(245,245,247,0.14)] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-8 h-8 rounded-full border border-[rgba(245,245,247,0.4)] shrink-0"
                      style={{ backgroundColor: blankColor.hex }}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#F5F5F7]">
                        Колір футболки: {blankColor.label}
                      </p>
                      <p className="text-[11px] font-mono text-[#8A8E96]">
                        {blankColor.hex.toUpperCase()} · {editor.knockout.enabled ? `${knockedOutPct}% просвіту` : 'вимкнено'}
                      </p>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onUpdateEditor((ed) => ({
                      ...ed,
                      knockout: { ...ed.knockout, enabled: !ed.knockout.enabled },
                      showOriginal: false,
                    }))
                  }
                  className={`pl-ai-action w-full rounded-xl px-4 py-3 flex items-center justify-between gap-2 cursor-pointer ${
                    editor.knockout.enabled ? 'pl-ai-action-active' : ''
                  }`}
                >
                  <span className="inline-flex items-center gap-2 text-xs font-semibold">
                    <Layers className="w-4 h-4 shrink-0" aria-hidden="true" />
                    {editor.knockout.enabled
                      ? 'Просвіт тканини увімкнено'
                      : 'Вирізати колір футболки'}
                  </span>
                  {editor.knockout.enabled && (
                    <Check className="w-4 h-4 text-[#F5F5F7] shrink-0" aria-hidden="true" />
                  )}
                </button>

                <div className="grid grid-cols-3 gap-1.5">
                  {KNOCKOUT_PRESETS.map((preset) => {
                    const active =
                      editor.knockout.enabled &&
                      editor.knockout.tolerance === preset.tolerance &&
                      editor.knockout.softness === preset.softness;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          onUpdateEditor((ed) => ({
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
                        className={`py-2 px-1.5 rounded-xl text-[11px] font-medium cursor-pointer ${
                          active ? 'pl-tool-chip pl-tool-chip-active' : 'pl-tool-chip'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                <label className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#9B9FA8]">Чутливість до кольору</span>
                    <span className="font-mono tabular-nums text-[#F5F5F7]">
                      {editor.knockout.tolerance}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={4}
                    max={110}
                    step={1}
                    disabled={!editor.knockout.enabled}
                    value={editor.knockout.tolerance}
                    onChange={(e) =>
                      onUpdateEditor((ed) => ({
                        ...ed,
                        knockout: { ...ed.knockout, tolerance: Number(e.target.value) },
                        showOriginal: false,
                      }))
                    }
                    className="pl-slider w-full"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#9B9FA8]">М’якість переходу</span>
                    <span className="font-mono tabular-nums text-[#F5F5F7]">
                      {editor.knockout.softness}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={80}
                    step={1}
                    disabled={!editor.knockout.enabled}
                    value={editor.knockout.softness}
                    onChange={(e) =>
                      onUpdateEditor((ed) => ({
                        ...ed,
                        knockout: { ...ed.knockout, softness: Number(e.target.value) },
                        showOriginal: false,
                      }))
                    }
                    className="pl-slider w-full"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#9B9FA8]">Сила прозорості</span>
                    <span className="font-mono tabular-nums text-[#F5F5F7]">
                      {editor.knockout.strength}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    step={5}
                    disabled={!editor.knockout.enabled}
                    value={editor.knockout.strength}
                    onChange={(e) =>
                      onUpdateEditor((ed) => ({
                        ...ed,
                        knockout: { ...ed.knockout, strength: Number(e.target.value) },
                        showOriginal: false,
                      }))
                    }
                    className="pl-slider w-full"
                  />
                </label>

                <p className="text-[11px] leading-relaxed text-[#8A8E96]">
                  Інструмент автоматично знаходить ділянки, близькі до кольору футболки (навіть усередині принта), і робить їх невидимими — малюнок дихає через реальну тканину без ефекту суцільної наклейки.
                </p>
              </div>
            )}

            {/* TAB 3: Vignette blending */}
            {tab === 'vignette' && (
              <div className="flex flex-col gap-4">
                <div className="flex items-center gap-1.5 text-xs text-[#C2C5CB] font-medium">
                  <SunMedium className="w-4 h-4" aria-hidden="true" />
                  Злиття країв із тканиною
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  {VIGNETTE_SHAPES.map((s) => {
                    const active = editor.vignette.shape === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() =>
                          onUpdateEditor((ed) => ({
                            ...ed,
                            vignette: { ...ed.vignette, shape: s.id },
                            showOriginal: false,
                          }))
                        }
                        className={`py-2.5 px-1 rounded-xl text-xs font-medium cursor-pointer ${
                          active ? 'pl-tool-chip pl-tool-chip-active' : 'pl-tool-chip'
                        }`}
                      >
                        {s.label}
                      </button>
                    );
                  })}
                </div>

                <label className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#9B9FA8]">Сила переходу</span>
                    <span className="font-mono tabular-nums text-[#F5F5F7]">
                      {editor.vignette.strength}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    disabled={editor.vignette.shape === 'off'}
                    value={editor.vignette.strength}
                    onChange={(e) =>
                      onUpdateEditor((ed) => ({
                        ...ed,
                        vignette: { ...ed.vignette, strength: Number(e.target.value) },
                        showOriginal: false,
                      }))
                    }
                    className="pl-slider w-full"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#9B9FA8]">Ширина м’якості</span>
                    <span className="font-mono tabular-nums text-[#F5F5F7]">
                      {editor.vignette.feather}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    step={1}
                    disabled={editor.vignette.shape === 'off'}
                    value={editor.vignette.feather}
                    onChange={(e) =>
                      onUpdateEditor((ed) => ({
                        ...ed,
                        vignette: { ...ed.vignette, feather: Number(e.target.value) },
                        showOriginal: false,
                      }))
                    }
                    className="pl-slider w-full"
                  />
                </label>

                <p className="text-[11px] leading-relaxed text-[#8A8E96]">
                  М’яко розчиняє краї принта в бавовну, прибираючи жорсткі кути та межі кадру.
                </p>
              </div>
            )}

            {/* TAB 4: Quality & Free 4K Upscalers */}
            {tab === 'quality' && (
              <div className="flex flex-col gap-4">
                <div className="rounded-2xl p-3.5 bg-[#060708]/80 border border-[rgba(245,245,247,0.12)] flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] text-[#8A8E96]">Поточна роздільність</p>
                    <p className="text-sm font-mono font-semibold text-[#F5F5F7] mt-0.5">
                      {isVector ? 'Вектор (SVG)' : `${natW}×${natH} px`}
                    </p>
                  </div>
                  <span className={`px-2.5 py-1 rounded-lg text-xs font-mono font-semibold ${statusBadgeClass}`}>
                    {dpi} DPI · {DPI_STATUS_LABELS[dpiStatus]}
                  </span>
                </div>

                <div className="rounded-2xl p-3 bg-[rgba(245,245,247,0.04)] border border-[rgba(245,245,247,0.1)] text-[11px] leading-relaxed text-[#A8ACB5] flex flex-col gap-1">
                  <p>
                    <strong className="text-[#F5F5F7]">≥ {DPI_THRESHOLDS.ok} DPI</strong> — чітко на тканині без додаткової обробки.
                  </p>
                  <p>
                    <strong className="text-[#F5F5F7]">{DPI_THRESHOLDS.warn}–{DPI_THRESHOLDS.ok - 1} DPI</strong> — нормально для фото й вінтажу (краще не гнати через 4K AI, щоб не було мильної мазні).
                  </p>
                  <p>
                    <strong className="text-[#FCA5A5]">&lt; {DPI_THRESHOLDS.warn} DPI</strong> — замало: зменш розмір, заміни на оригінал або переведи логотип у SVG.
                  </p>
                </div>

                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F5F5F7]">
                    <Sparkles className="w-4 h-4" aria-hidden="true" />
                    Якщо фото справді замале
                  </div>
                  <p className="text-[11px] leading-relaxed text-[#8A8E96]">
                    Для логотипів і тексту бери безкоштовний SVG-вектор. Для фото — максимум м’яке ×2, без пластикового 4K-згладжування.
                  </p>

                  <div className="flex flex-col gap-2 pt-1">
                    {FREE_4K_UPSCALERS.map((site) => (
                      <a
                        key={site.id}
                        href={site.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="pl-ai-action rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3 no-underline"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#F5F5F7] flex items-center gap-2">
                            <span>{site.name}</span>
                            <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[rgba(245,245,247,0.12)] text-[#D4D6DB]">
                              {site.badge}
                            </span>
                          </p>
                          <p className="text-[10px] text-[#9B9FA8] mt-0.5">{site.note}</p>
                        </div>
                        <ExternalLink className="w-3.5 h-3.5 text-[#C2C5CB] shrink-0" aria-hidden="true" />
                      </a>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={onDownloadPrintPng}
                      className="pl-tool-chip py-2 px-3 rounded-xl text-[11px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      Скачати PNG
                    </button>
                    <button
                      type="button"
                      onClick={onReplaceFile}
                      className="pl-tool-chip py-2 px-3 rounded-xl text-[11px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                      Замінити файл
                    </button>
                  </div>
                </div>

                {/* Compact local quick-sharpen preview */}
                {!isVector && (
                  <div className="pt-3 border-t border-[rgba(245,245,247,0.1)] flex flex-col gap-2.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#8A8E96]">Швидка різкість (прев’ю)</span>
                      <span className="font-mono text-[#C2C5CB]">
                        {classicPreviewDims.w}×{classicPreviewDims.h}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {CLASSIC_UPSCALE_OPTIONS.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() =>
                            onUpdateEditor((ed) => ({
                              ...ed,
                              upscale: { ...ed.upscale, engine: 'classic', factor: opt.value },
                              showOriginal: false,
                            }))
                          }
                          className={`py-1.5 rounded-lg text-xs font-mono font-semibold cursor-pointer ${
                            editor.upscale.factor === opt.value
                              ? 'pl-tool-chip pl-tool-chip-active'
                              : 'pl-tool-chip'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <footer className="px-4 sm:px-6 py-3 border-t border-[rgba(245,245,247,0.12)] flex flex-wrap items-center justify-between gap-2 shrink-0 bg-[#07080B]/90">
          <button
            type="button"
            onClick={onResetEffects}
            className="pl-tool-chip px-3 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Скинути ефекти
          </button>

          <div className="flex items-center gap-2">
            <ShimmerButton variant="secondary" size="sm" onClick={onDownloadPrintPng}>
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Скачати принт
            </ShimmerButton>
            <ShimmerButton variant="primary" size="sm" onClick={onClose} className="px-5">
              Готово
            </ShimmerButton>
          </div>
        </footer>
      </div>
    </div>,
    document.body
  );
}
