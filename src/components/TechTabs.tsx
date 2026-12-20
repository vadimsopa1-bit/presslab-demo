import { ArrowDownRight } from 'lucide-react';
import { DTF_MEDIA } from '../data/dtfMedia';
import { HOW_IT_WORKS_STEPS } from '../data/howItWorksData';

export interface TechTabsProps {
  onOpenConfigurator: () => void;
}

export function TechTabs({ onOpenConfigurator }: TechTabsProps) {
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-1.5 pb-5 border-b border-[var(--pl-line-soft)]">
        <h2
          className="text-2xl lg:text-3xl font-bold tracking-[-0.025em] text-[var(--pl-ink)]"
          style={{
            fontFamily: 'var(--font-display)',
            textWrap: 'balance',
          }}
        >
          Як усе працює
        </h2>
        <p className="text-sm text-[var(--pl-ink-muted)] leading-relaxed">
          4 прості кроки від файлу до готової речі.
        </p>
      </div>

      <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {HOW_IT_WORKS_STEPS.map((step) => (
          <li
            key={step.id}
            className="flex flex-col overflow-hidden rounded-2xl border border-[var(--pl-line)] bg-[var(--pl-bg-elevated)]"
          >
            <div className="aspect-[16/10] w-full bg-[var(--pl-bg-layer)] overflow-hidden">
              <img
                src={DTF_MEDIA[step.imageKey]}
                alt={step.imageAlt}
                loading="lazy"
                referrerPolicy="no-referrer"
                className={`w-full h-full object-cover ${
                  step.imagePosition ?? 'object-center'
                }`}
              />
            </div>

            <div className="p-5 flex flex-col gap-2">
              <span className="text-xs font-mono font-medium tabular-nums text-[var(--pl-ink-muted)]">
                {step.step}
              </span>
              <h3
                className="text-base font-semibold tracking-[-0.015em] leading-snug text-[var(--pl-ink)]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {step.title}
              </h3>
              <p className="text-sm text-[var(--pl-ink-soft)] leading-relaxed">
                {step.description}
              </p>
            </div>
          </li>
        ))}
      </ol>

      <div className="flex justify-center sm:justify-start">
        <button
          type="button"
          onClick={onOpenConfigurator}
          className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-xl bg-[var(--pl-ink)] text-[var(--pl-bg)] text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer hover:opacity-90"
        >
          <span>Створити принт</span>
          <ArrowDownRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
