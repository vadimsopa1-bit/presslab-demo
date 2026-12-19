import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileJson,
  FileText,
  Send,
  X,
} from 'lucide-react';
import type {
  BlankColorId,
  ConfiguratorView,
  DpiStatus,
  PrintZoneId,
  RunQuantity,
} from '../config/workshopConfig';
import { formatUah } from '../utils/pricing';
import { BorderBeam, ShimmerButton } from './ui/MotionPrimitives';

export interface BriefModalData {
  view: ConfiguratorView;
  viewLabel: string;
  zone: PrintZoneId;
  zoneLabel: string;
  blankColor: BlankColorId;
  blankColorLabel: string;
  sizeLabel?: string;
  artworkLabel: string;
  isVector: boolean;
  widthMm: number;
  heightMm: number;
  rotationDeg: number;
  scalePct: number;
  dpi: number;
  minDpi: number;
  warnDpi: number;
  status: DpiStatus;
  outOfSafeZone: boolean;
  alphaThreshold: number;
  edgeTrim: number;
  previewMode: 'before' | 'after';
  quantity: RunQuantity;
  unitUah: number;
  totalUah: number;
  meters: number;
  alphaPreviewUrl: string;
  mockupPreviewUrl: string;
  jsonPayload: string;
  textSummary: string;
}

export interface BriefModalProps {
  isOpen: boolean;
  data: BriefModalData | null;
  onClose: () => void;
  onOpenWorkshopLead?: () => void;
}

type CopyTarget = 'json' | 'text' | null;
type PreviewTab = 'alpha' | 'mockup';

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }

  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', 'true');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export function BriefModal({
  isOpen,
  data,
  onClose,
  onOpenWorkshopLead,
}: BriefModalProps) {
  const [rendered, setRendered] = useState(isOpen);
  const [visible, setVisible] = useState(false);
  const [copiedTarget, setCopiedTarget] = useState<CopyTarget>(null);
  const [previewTab, setPreviewTab] = useState<PreviewTab>('alpha');

  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (isOpen) {
      setRendered(true);
      setCopiedTarget(null);
      setPreviewTab('alpha');
      let rafInner = 0;
      const rafOuter = window.requestAnimationFrame(() => {
        rafInner = window.requestAnimationFrame(() => setVisible(true));
      });
      return () => {
        window.cancelAnimationFrame(rafOuter);
        if (rafInner) window.cancelAnimationFrame(rafInner);
      };
    }

    setVisible(false);
    const timer = window.setTimeout(() => setRendered(false), 280);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, onClose]);

  if (!rendered || !data) return null;

  const statusBadgeClass =
    data.status === 'OK'
      ? 'pl-status-ok'
      : data.status === 'WARN'
        ? 'pl-status-warn'
        : 'pl-status-fail';

  const checklist: Array<{ label: string; detail: string; state: DpiStatus }> = [
    {
      label: 'DPI',
      detail: data.isVector
        ? `${data.dpi} DPI · вектор`
        : `${data.dpi} DPI (≥ ${data.minDpi})`,
      state:
        data.dpi < data.warnDpi
          ? 'FAIL'
          : data.dpi < data.minDpi
            ? 'WARN'
            : 'OK',
    },
    {
      label: 'Safe-zone',
      detail: data.outOfSafeZone
        ? 'Виліт за межі зони'
        : data.zoneLabel,
      state: data.outOfSafeZone ? 'FAIL' : 'OK',
    },
    {
      label: 'Край',
      detail:
        data.alphaThreshold > 0 || data.edgeTrim > 0
          ? `поріг ${data.alphaThreshold} · зріз ${data.edgeTrim} px`
          : 'Без обрізки',
      state: 'OK',
    },
    {
      label: 'Тираж',
      detail: `${data.viewLabel} · ${data.blankColorLabel}${data.sizeLabel ? ` · ${data.sizeLabel}` : ''} · ${data.quantity} шт · ${formatUah(data.totalUah)}`,
      state: 'OK',
    },
  ];

  const handleDownloadAlphaPng = () => {
    if (!data.alphaPreviewUrl) return;
    const link = document.createElement('a');
    link.download = `presslab-clean-alpha-${data.view}-${data.zone}.png`;
    link.href = data.alphaPreviewUrl;
    link.click();
  };

  const scheduleCopyReset = () => {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      setCopiedTarget(null);
    }, 1800);
  };

  const handleCopyJson = async () => {
    const ok = await copyTextSafe(data.jsonPayload);
    if (ok) {
      setCopiedTarget('json');
      scheduleCopyReset();
    }
  };

  const handleCopyText = async () => {
    const ok = await copyTextSafe(data.textSummary);
    if (ok) {
      setCopiedTarget('text');
      scheduleCopyReset();
    }
  };

  const activePreviewUrl =
    previewTab === 'alpha' ? data.alphaPreviewUrl : data.mockupPreviewUrl;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="brief-modal-title"
      onClick={onClose}
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/72 backdrop-blur-md transition-opacity duration-300 ease-out motion-reduce:transition-none ${
        visible ? 'opacity-100' : 'opacity-0 pointer-events-none'
      }`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full max-w-4xl max-h-[92vh] rounded-3xl overflow-hidden flex flex-col bg-gradient-to-b from-[#13161C]/98 to-[#08090C]/98 border border-[rgba(245,245,247,0.24)] pl-volumetric-slab text-[#F5F5F7] transition-all duration-380 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
          visible
            ? 'opacity-100 [transform:perspective(1200px)_translate3d(0,0,0)_rotateX(0deg)_scale(1)]'
            : 'opacity-0 [transform:perspective(1200px)_translate3d(0,22px,-40px)_rotateX(5deg)_scale(0.955)]'
        }`}
      >
        <BorderBeam durationSec={9} sizePct={22} opacity={0.65} />
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 pl-rule-b flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2
                id="brief-modal-title"
                className="text-lg sm:text-xl font-bold tracking-[-0.02em] text-[#F5F5F7]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Бриф
              </h2>
              <span
                className={`px-2 py-0.5 rounded text-[11px] font-mono font-semibold ${statusBadgeClass}`}
              >
                {data.status}
              </span>
            </div>
            <p className="text-xs font-mono tabular-nums text-[#8A8E96] mt-1">
              {data.artworkLabel}{data.sizeLabel ? ` · ${data.sizeLabel}` : ''} · {data.widthMm} × {data.heightMm} мм · {data.quantity} шт · {formatUah(data.totalUah)}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Закрити бриф"
            className="p-2 rounded-md text-[#8A8E96] hover:text-[#F5F5F7] hover:bg-[rgba(245,245,247,0.08)] transition-colors duration-200 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto grid grid-cols-1 lg:grid-cols-[1.05fr_1fr] gap-6">
          {/* Left: Clean preview with alpha checkerboard */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div
                className="inline-flex items-center p-1 rounded-lg bg-[#060708] border border-[rgba(245,245,247,0.14)]"
                role="tablist"
                aria-label="Режим прев’ю"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={previewTab === 'alpha'}
                  onClick={() => setPreviewTab('alpha')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors duration-200 cursor-pointer ${
                    previewTab === 'alpha'
                      ? 'bg-[#F5F5F7] text-[#060708]'
                      : 'text-[#8A8E96] hover:text-[#F5F5F7]'
                  }`}
                >
                  Чистий PNG
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={previewTab === 'mockup'}
                  onClick={() => setPreviewTab('mockup')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors duration-200 cursor-pointer ${
                    previewTab === 'mockup'
                      ? 'bg-[#F5F5F7] text-[#060708]'
                      : 'text-[#8A8E96] hover:text-[#F5F5F7]'
                  }`}
                >
                  Мокап
                </button>
              </div>

              <span className="text-[11px] font-mono text-[#8A8E96] tabular-nums">
                {data.dpi} DPI
              </span>
            </div>

            <div
              className="aspect-[4/3] rounded-xl border border-[rgba(245,245,247,0.16)] overflow-hidden flex items-center justify-center p-4"
              style={
                previewTab === 'alpha'
                  ? {
                      backgroundColor: '#111317',
                      backgroundImage:
                        'linear-gradient(45deg, rgba(245,245,247,0.06) 25%, transparent 25%), linear-gradient(-45deg, rgba(245,245,247,0.06) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(245,245,247,0.06) 75%), linear-gradient(-45deg, transparent 75%, rgba(245,245,247,0.06) 75%)',
                      backgroundSize: '18px 18px',
                      backgroundPosition: '0 0, 0 9px, 9px -9px, -9px 0',
                    }
                  : { backgroundColor: '#121418' }
              }
            >
              {activePreviewUrl ? (
                <img
                  src={activePreviewUrl}
                  alt={
                    previewTab === 'alpha'
                      ? 'Фінальний принт із прозорим фоном'
                      : 'Прев’ю принта на макеті'
                  }
                  className="max-w-full max-h-full object-contain"
                />
              ) : (
                <span className="text-xs font-mono text-[#8A8E96]">
                  Немає прев’ю
                </span>
              )}
            </div>

            <ShimmerButton
              variant="primary"
              size="md"
              onClick={handleDownloadAlphaPng}
              disabled={!data.alphaPreviewUrl}
              className="w-full py-2.5"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              Завантажити PNG
            </ShimmerButton>
          </div>

          {/* Right: Pre-press checklist & 1-click copy */}
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-2.5">
              <h3 className="text-xs font-semibold tracking-[0.08em] uppercase text-[#C2C5CB]">
                Перевірка
              </h3>

              <ul className="divide-y divide-[rgba(245,245,247,0.09)] border-t border-b border-[rgba(245,245,247,0.12)]">
                {checklist.map((item) => (
                  <li
                    key={item.label}
                    className="py-2.5 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#F5F5F7]">
                        {item.label}
                      </p>
                      <p className="text-[11px] text-[#8A8E96] mt-0.5 leading-snug">
                        {item.detail}
                      </p>
                    </div>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold shrink-0 ${
                        item.state === 'OK'
                          ? 'pl-status-ok'
                          : item.state === 'WARN'
                            ? 'pl-status-warn'
                            : 'pl-status-fail'
                      }`}
                    >
                      {item.state}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <ShimmerButton
                variant="secondary"
                size="md"
                onClick={handleCopyJson}
                className="w-full py-2.5"
              >
                {copiedTarget === 'json' ? (
                  <>
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    JSON скопійовано
                  </>
                ) : (
                  <>
                    <FileJson className="w-3.5 h-3.5" aria-hidden="true" />
                    Копіювати JSON
                  </>
                )}
              </ShimmerButton>

              <ShimmerButton
                variant="secondary"
                size="md"
                onClick={handleCopyText}
                className="w-full py-2.5"
              >
                {copiedTarget === 'text' ? (
                  <>
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    Текст скопійовано
                  </>
                ) : (
                  <>
                    <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                    Копіювати текст
                  </>
                )}
              </ShimmerButton>
            </div>

            <div className="bg-[#060708]/75 border border-[rgba(245,245,247,0.12)] rounded-xl px-3.5 py-2.5 shadow-[inset_0_1px_3px_rgba(0,0,0,0.7)]">
              <p className="text-[11px] font-mono text-[#8A8E96]">
                Чистий PNG готовий до друку · перевір перед оформленням.
              </p>
            </div>

            <div className="mt-auto flex flex-wrap items-center justify-end gap-2.5 pt-2 pl-rule-t">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 text-xs font-medium text-[#C2C5CB] hover:text-[#F5F5F7] rounded-md cursor-pointer"
              >
                Повернутись
              </button>
              {onOpenWorkshopLead && (
                <ShimmerButton
                  variant="primary"
                  size="md"
                  onClick={() => {
                    onClose();
                    onOpenWorkshopLead();
                  }}
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  Замовити
                </ShimmerButton>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
