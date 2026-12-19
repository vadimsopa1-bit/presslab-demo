import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDownRight,
  ExternalLink,
  FileCheck2,
  X,
} from 'lucide-react';
import { FREE_4K_UPSCALERS } from '../config/upscalers';
import { getDpiRequirementCards } from '../data/howItWorksData';
import {
  PRINT_FORMAT_SIZES,
  TECHNICAL_FORMAT_RULES,
  TECHNICAL_REQUIREMENT_BULLETS,
} from '../data/productSpecsData';
import { ShimmerButton } from './ui/MotionPrimitives';

export interface ImageRequirementsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGoToConfigurator: () => void;
}

const DPI_CARDS = getDpiRequirementCards();

export function ImageRequirementsModal({
  isOpen,
  onClose,
  onGoToConfigurator,
}: ImageRequirementsModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    window.addEventListener('keydown', onKeyDown);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Вимоги до макетів"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="pl-editor-panel w-full max-w-[860px] max-h-[92dvh] rounded-2xl sm:rounded-3xl flex flex-col overflow-hidden shell-modal-enter">
        {/* Header */}
        <header className="px-5 py-4 border-b border-[var(--pl-line)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[var(--pl-chip-bg)] border border-[var(--pl-line-strong)] flex items-center justify-center shrink-0">
              <FileCheck2 className="w-4 h-4 text-[var(--pl-ink)]" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-bold text-[var(--pl-ink)] tracking-[-0.015em]">
                Вимоги до макетів для друку на футболках
              </h3>
              <p className="text-xs text-[var(--pl-ink-muted)]">
                Технічна специфікація · масштаб 1:1 · CMYK · 300 dpi
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрити вимоги до зображення"
            className="pl-tool-chip p-2 rounded-xl cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </header>

        {/* Scrollable Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex flex-col gap-6 text-sm leading-relaxed text-[var(--pl-ink-soft)]">
          {/* Core prepress rules */}
          <section className="flex flex-col gap-3">
            <ul className="space-y-2.5">
              <li className="flex items-start gap-2.5">
                <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[var(--pl-ink)] shrink-0" />
                <span>{TECHNICAL_REQUIREMENT_BULLETS[0]}</span>
              </li>

              <li className="flex items-start gap-2.5">
                <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[var(--pl-ink)] shrink-0" />
                <div className="flex flex-col gap-1.5">
                  <span>Розміри макетів:</span>
                  <ul className="pl-3 space-y-1">
                    {PRINT_FORMAT_SIZES.map((fmt) => (
                      <li key={fmt.code} className="flex flex-wrap items-baseline gap-2">
                        <span className="w-1.5 h-1.5 rounded-full border border-[var(--pl-ink-muted)] shrink-0" />
                        <span>
                          {fmt.code} — <strong className="font-mono text-[var(--pl-ink)]">{fmt.sizeMm}</strong>
                        </span>
                        <span className="text-xs text-[var(--pl-ink-muted)]">({fmt.hint})</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </li>

              {TECHNICAL_REQUIREMENT_BULLETS.slice(1).map((line) => (
                <li key={line} className="flex items-start gap-2.5">
                  <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[var(--pl-ink)] shrink-0" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* Acceptable file formats */}
          <section className="pt-5 border-t border-[var(--pl-line-soft)] flex flex-col gap-3.5">
            <h4 className="text-sm sm:text-base font-bold text-[var(--pl-ink)]">
              Допустимі формати файлів:
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {TECHNICAL_FORMAT_RULES.map((rule) => (
                <div
                  key={rule.format}
                  className="rounded-2xl p-4 bg-[var(--pl-bg-layer)] border border-[var(--pl-line)] flex flex-col gap-2"
                >
                  <p className="text-sm font-semibold text-[var(--pl-ink)]">
                    Макети у форматі <span className="font-mono">{rule.format}</span>
                  </p>
                  <ul className="space-y-1.5 text-xs text-[var(--pl-ink-soft)] leading-relaxed">
                    {rule.notes.map((note) => (
                      <li key={note} className="flex items-start gap-2">
                        <span className="mt-1.5 w-1 h-1 rounded-full border border-[var(--pl-ink-muted)] shrink-0" />
                        <span>{note}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>

          {/* Automatic check reference */}
          <section className="pt-5 border-t border-[var(--pl-line-soft)] flex flex-col gap-3">
            <h4 className="text-sm font-semibold text-[var(--pl-ink)]">
              Швидка перевірка якості в онлайн-конструкторі
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {DPI_CARDS.map((card) => (
                <div
                  key={card.status}
                  className="rounded-xl p-3.5 bg-[var(--pl-bg-layer)] border border-[var(--pl-line)] flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-xs font-semibold px-2 py-0.5 rounded-md tabular-nums ${
                        card.status === 'OK'
                          ? 'pl-status-ok'
                          : card.status === 'WARN'
                            ? 'pl-status-warn'
                            : 'pl-status-fail'
                      }`}
                    >
                      {card.label}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-[var(--pl-ink-muted)]">
                      {card.rangeText}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--pl-ink-soft)] leading-relaxed">
                    {card.meaning}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <p className="text-sm font-semibold text-[var(--pl-ink)]">
            Увага! Чим вища якість макета, тим вища якість друку.
          </p>

          {/* Free helper links */}
          <section className="flex flex-col gap-2.5 pt-4 border-t border-[var(--pl-line-soft)]">
            <p className="text-xs font-semibold text-[var(--pl-ink)]">
              Якщо потрібно підтягнути роздільну здатність перед завантаженням:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {FREE_4K_UPSCALERS.map((tool) => (
                <a
                  key={tool.id}
                  href={tool.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group rounded-xl p-3 bg-[var(--pl-bg-layer)] border border-[var(--pl-line)] hover:border-[var(--pl-line-strong)] transition-colors flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--pl-ink)] truncate">
                      {tool.name}
                    </p>
                    <p className="text-[11px] text-[var(--pl-ink-muted)] mt-0.5 leading-snug">
                      {tool.badge}
                    </p>
                  </div>
                  <ExternalLink
                    className="w-3.5 h-3.5 text-[var(--pl-ink-muted)] group-hover:text-[var(--pl-ink)] shrink-0 mt-0.5 transition-colors"
                    aria-hidden="true"
                  />
                </a>
              ))}
            </div>
          </section>
        </div>

        {/* Footer */}
        <footer className="px-5 py-4 border-t border-[var(--pl-line)] flex flex-wrap items-center justify-between gap-3 shrink-0 bg-[var(--pl-bg-layer)]">
          <p className="text-xs text-[var(--pl-ink-muted)]">
            Перед запуском у друк кожен файл додатково перевіряє технолог.
          </p>
          <ShimmerButton
            variant="primary"
            size="md"
            onClick={() => {
              onClose();
              onGoToConfigurator();
            }}
          >
            <span>Спробувати в конструкторі</span>
            <ArrowDownRight className="w-4 h-4" aria-hidden="true" />
          </ShimmerButton>
        </footer>
      </div>
    </div>,
    document.body
  );
}
