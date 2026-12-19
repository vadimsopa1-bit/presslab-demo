import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Check, Ruler, X } from 'lucide-react';
import {
  GARMENT_TYPES,
  getSizeChartForGarment,
  type GarmentSizeId,
  type GarmentTypeId,
} from '../config/workshopConfig';
import { ShimmerButton } from './ui/MotionPrimitives';

export interface SizeGuideModalProps {
  isOpen: boolean;
  garmentType?: GarmentTypeId;
  selectedSize: GarmentSizeId;
  onSelectSize: (size: GarmentSizeId) => void;
  onClose: () => void;
}

export function SizeGuideModal({
  isOpen,
  garmentType = 'tshirt',
  selectedSize,
  onSelectSize,
  onClose,
}: SizeGuideModalProps) {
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

  if (!isOpen) return null;

  const isLongSleeve = garmentType === 'longsleeve';
  const garmentSpec =
    GARMENT_TYPES.find((g) => g.id === garmentType) ?? GARMENT_TYPES[0];
  const sizeRows = getSizeChartForGarment(garmentType);

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-black/84 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Розмірна сітка"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="pl-editor-panel w-full max-w-[680px] max-h-[90dvh] rounded-2xl sm:rounded-3xl flex flex-col overflow-hidden shell-modal-enter">
        {/* Header */}
        <header className="px-5 py-4 border-b border-[rgba(245,245,247,0.12)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-[rgba(245,245,247,0.1)] border border-[rgba(245,245,247,0.18)] flex items-center justify-center shrink-0">
              <Ruler className="w-4 h-4 text-[#F5F5F7]" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-[#F5F5F7] tracking-[-0.015em]">
                Розмірна сітка {garmentSpec.genitivePlural}
              </h3>
              <p className="text-[11px] font-mono text-[#8A8E96]">
                {garmentSpec.fabricNote}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Закрити розмірну сітку"
            className="pl-tool-chip p-2 rounded-xl cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </header>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex flex-col gap-5">
          {/* Measurement diagram + key */}
          <div className="rounded-2xl p-4 bg-[var(--pl-bg-layer)] border border-[var(--pl-line)] flex flex-col sm:flex-row items-center gap-5">
            <svg
              viewBox="0 0 180 140"
              className="w-36 h-28 shrink-0"
              style={{ color: 'var(--pl-ink)' }}
              aria-hidden="true"
            >
              {isLongSleeve ? (
                <>
                  {/* Long-sleeve flatlay silhouette */}
                  <path
                    d="M64 16 Q90 30 116 16 L142 26 L168 106 L151 112 L130 56 L130 124 L50 124 L50 56 L29 112 L12 106 L38 26 Z"
                    fill="var(--pl-chip-bg)"
                    stroke="var(--pl-ink-muted)"
                    strokeWidth="1.6"
                    strokeLinejoin="round"
                  />
                  {/* A: Chest width */}
                  <line x1="51" y1="74" x2="129" y2="74" stroke="var(--pl-ink)" strokeWidth="1.3" strokeDasharray="3 2" />
                  <circle cx="90" cy="74" r="9" fill="var(--pl-bg-elevated)" stroke="var(--pl-ink)" strokeWidth="1.2" />
                  <text x="90" y="77.5" textAnchor="middle" fill="var(--pl-ink)" fontSize="9.5" fontFamily="monospace" fontWeight="700">
                    A
                  </text>
                  {/* B: Back length */}
                  <line x1="112" y1="22" x2="112" y2="122" stroke="var(--pl-ink-soft)" strokeWidth="1.2" strokeDasharray="3 2" />
                  <circle cx="112" cy="100" r="8.5" fill="var(--pl-bg-elevated)" stroke="var(--pl-ink-soft)" strokeWidth="1.2" />
                  <text x="112" y="103.5" textAnchor="middle" fill="var(--pl-ink)" fontSize="9" fontFamily="monospace" fontWeight="700">
                    B
                  </text>
                  {/* C: Full sleeve length */}
                  <line x1="38" y1="28" x2="18" y2="108" stroke="var(--pl-ink-muted)" strokeWidth="1.2" strokeDasharray="3 2" />
                  <circle cx="28" cy="68" r="8.5" fill="var(--pl-bg-elevated)" stroke="var(--pl-ink-muted)" strokeWidth="1.2" />
                  <text x="28" y="71.5" textAnchor="middle" fill="var(--pl-ink)" fontSize="9" fontFamily="monospace" fontWeight="700">
                    C
                  </text>
                </>
              ) : (
                <>
                  {/* Minimalist flatlay tee silhouette */}
                  <path
                    d="M64 16 Q90 30 116 16 L142 26 L166 56 L144 68 L130 52 L130 124 L50 124 L50 52 L36 68 L14 56 L38 26 Z"
                    fill="var(--pl-chip-bg)"
                    stroke="var(--pl-ink-muted)"
                    strokeWidth="1.6"
                    strokeLinejoin="round"
                  />
                  {/* A: Chest width */}
                  <line x1="51" y1="74" x2="129" y2="74" stroke="var(--pl-ink)" strokeWidth="1.3" strokeDasharray="3 2" />
                  <circle cx="90" cy="74" r="9" fill="var(--pl-bg-elevated)" stroke="var(--pl-ink)" strokeWidth="1.2" />
                  <text x="90" y="77.5" textAnchor="middle" fill="var(--pl-ink)" fontSize="9.5" fontFamily="monospace" fontWeight="700">
                    A
                  </text>
                  {/* B: Back length */}
                  <line x1="112" y1="22" x2="112" y2="122" stroke="var(--pl-ink-soft)" strokeWidth="1.2" strokeDasharray="3 2" />
                  <circle cx="112" cy="100" r="8.5" fill="var(--pl-bg-elevated)" stroke="var(--pl-ink-soft)" strokeWidth="1.2" />
                  <text x="112" y="103.5" textAnchor="middle" fill="var(--pl-ink)" fontSize="9" fontFamily="monospace" fontWeight="700">
                    B
                  </text>
                  {/* C: Shoulder + sleeve */}
                  <line x1="62" y1="18" x2="16" y2="54" stroke="var(--pl-ink-muted)" strokeWidth="1.2" strokeDasharray="3 2" />
                  <circle cx="38" cy="36" r="8.5" fill="var(--pl-bg-elevated)" stroke="var(--pl-ink-muted)" strokeWidth="1.2" />
                  <text x="38" y="39.5" textAnchor="middle" fill="var(--pl-ink)" fontSize="9" fontFamily="monospace" fontWeight="700">
                    C
                  </text>
                </>
              )}
            </svg>

            <div className="flex flex-col gap-1.5 text-xs text-[var(--pl-ink-soft)]">
              <p>
                <strong className="font-mono text-[var(--pl-ink)]">A — Груди:</strong> ширина під пахвами по плоскому виробу.
              </p>
              <p>
                <strong className="font-mono text-[var(--pl-ink)]">B — Довжина:</strong> від верхньої точки плеча до низу.
              </p>
              <p>
                <strong className="font-mono text-[var(--pl-ink)]">C — {garmentSpec.sleeveMeasureLabel}:</strong>{' '}
                {isLongSleeve
                  ? 'від плечового шва до краю манжета.'
                  : 'від горловини до краю рукава.'}
              </p>
            </div>
          </div>

          {/* Interactive size chart table */}
          <div className="overflow-x-auto rounded-2xl border border-[rgba(245,245,247,0.12)]">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[rgba(245,245,247,0.06)] border-b border-[rgba(245,245,247,0.12)] text-[11px] font-mono uppercase tracking-[0.04em] text-[#9B9FA8]">
                  <th className="py-2.5 px-3 sm:px-4 whitespace-nowrap">Розмір</th>
                  <th className="py-2.5 px-2 sm:px-3 text-center whitespace-nowrap">A, см</th>
                  <th className="py-2.5 px-2 sm:px-3 text-center whitespace-nowrap">B, см</th>
                  <th className="py-2.5 px-2 sm:px-3 text-center whitespace-nowrap">C, см</th>
                  <th className="py-2.5 px-3 sm:px-4 text-right whitespace-nowrap">Зріст</th>
                </tr>
              </thead>
              <tbody>
                {sizeRows.map((row) => {
                  const active = row.id === selectedSize;
                  return (
                    <tr
                      key={row.id}
                      onClick={() => onSelectSize(row.id)}
                      className={`border-b last:border-b-0 border-[rgba(245,245,247,0.08)] cursor-pointer transition-colors ${
                        active
                          ? 'bg-[rgba(245,245,247,0.14)] text-[#F5F5F7]'
                          : 'hover:bg-[rgba(245,245,247,0.05)] text-[#C2C5CB]'
                      }`}
                    >
                      <td className="py-2.5 px-3 sm:px-4 font-mono font-bold">
                        <span className="inline-flex items-center gap-2">
                          {row.id}
                          {active && <Check className="w-3.5 h-3.5 text-[#F5F5F7]" aria-hidden="true" />}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono tabular-nums">{row.widthCm}</td>
                      <td className="py-2.5 px-3 text-center font-mono tabular-nums">{row.lengthCm}</td>
                      <td className="py-2.5 px-3 text-center font-mono tabular-nums">{row.shoulderSleeveCm}</td>
                      <td className="py-2.5 px-3 sm:px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        {row.heightRange}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <p className="text-[11px] leading-relaxed text-[#8A8E96]">
            Похибка замірів ±1–2 см. Якщо любиш вільнішу посадку (oversize) — обери на один розмір більший.
          </p>
        </div>

        {/* Footer */}
        <footer className="px-5 py-3 border-t border-[rgba(245,245,247,0.12)] flex items-center justify-between gap-2 shrink-0 bg-[#07080B]/90">
          <span className="text-xs font-mono text-[#9B9FA8]">
            {garmentSpec.label} · обрано: <strong className="text-[#F5F5F7]">{selectedSize}</strong>
          </span>
          <ShimmerButton variant="primary" size="sm" onClick={onClose} className="px-5">
            Готово
          </ShimmerButton>
        </footer>
      </div>
    </div>,
    document.body
  );
}
