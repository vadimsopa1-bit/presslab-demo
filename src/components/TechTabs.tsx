import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDownRight,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Pause,
  Play,
} from 'lucide-react';
import { DTF_MEDIA } from '../data/dtfMedia';
import {
  HOW_IT_WORKS_STEPS,
  filterWorkflowSteps,
  type WorkflowPhase,
} from '../data/howItWorksData';
import {
  ShimmerButton,
  SlidingTabs,
  type SlidingTabOption,
} from './ui/MotionPrimitives';

export interface TechTabsProps {
  onOpenRequirements: () => void;
  onOpenConfigurator: () => void;
}

const AUTO_ADVANCE_MS = 5200;

const PHASE_OPTIONS: SlidingTabOption<WorkflowPhase>[] = [
  { id: 'all', label: 'Увесь шлях (8)' },
  { id: 'site', label: 'На сайті (3)' },
  { id: 'after-order', label: 'Після замовлення (5)' },
];

export function TechTabs({
  onOpenRequirements,
  onOpenConfigurator,
}: TechTabsProps) {
  const [phase, setPhase] = useState<WorkflowPhase>('all');
  const [selectedId, setSelectedId] = useState<string>(HOW_IT_WORKS_STEPS[0].id);
  const [isAutoPlaying, setIsAutoPlaying] = useState<boolean>(true);
  const [isPausedByHover, setIsPausedByHover] = useState<boolean>(false);
  const [tickKey, setTickKey] = useState<number>(0);

  const visibleSteps = useMemo(
    () => filterWorkflowSteps(HOW_IT_WORKS_STEPS, phase),
    [phase]
  );

  const activeIndex = useMemo(() => {
    const idx = visibleSteps.findIndex((s) => s.id === selectedId);
    return idx >= 0 ? idx : 0;
  }, [visibleSteps, selectedId]);

  const current = visibleSteps[activeIndex] ?? HOW_IT_WORKS_STEPS[0];

  const isAutoRunning = isAutoPlaying && !isPausedByHover;

  // Auto-advance slideshow cleanly unless paused or reduced motion requested
  useEffect(() => {
    if (!isAutoRunning || visibleSteps.length <= 1) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let timer: number | undefined;
    const schedule = () => {
      window.clearTimeout(timer);
      if (document.visibilityState === 'hidden') return;
      timer = window.setTimeout(() => {
        const nextIndex = (activeIndex + 1) % visibleSteps.length;
        setSelectedId(visibleSteps[nextIndex].id);
        setTickKey((k) => k + 1);
      }, AUTO_ADVANCE_MS);
    };

    schedule();
    document.addEventListener('visibilitychange', schedule);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', schedule);
    };
  }, [isAutoRunning, activeIndex, visibleSteps, tickKey]);

  const handlePhaseChange = (nextPhase: WorkflowPhase) => {
    setPhase(nextPhase);
    const nextList = filterWorkflowSteps(HOW_IT_WORKS_STEPS, nextPhase);
    if (nextList.length > 0 && !nextList.some((s) => s.id === selectedId)) {
      setSelectedId(nextList[0].id);
    }
    setTickKey((k) => k + 1);
  };

  const selectStep = (id: string) => {
    setSelectedId(id);
    setTickKey((k) => k + 1);
  };

  const goPrev = () => {
    const prevIndex = (activeIndex - 1 + visibleSteps.length) % visibleSteps.length;
    selectStep(visibleSteps[prevIndex].id);
  };

  const goNext = () => {
    const nextIndex = (activeIndex + 1) % visibleSteps.length;
    selectStep(visibleSteps[nextIndex].id);
  };

  return (
    <div className="flex flex-col gap-7">
      {/* Minimalist header + phase filter */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 pl-rule-b">
        <div className="flex flex-col gap-1.5 max-w-xl">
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
            Короткий автопоказ усіх кроків — від завантаження картинки до коробки.
          </p>
        </div>

        <SlidingTabs
          options={PHASE_OPTIONS}
          value={phase}
          onChange={handlePhaseChange}
          ariaLabel="Частина процесу"
        />
      </div>

      {/* Calm minimalist spotlight carousel */}
      <div
        id="how-it-works-spotlight"
        onMouseEnter={() => setIsPausedByHover(true)}
        onMouseLeave={() => setIsPausedByHover(false)}
        onFocusCapture={() => setIsPausedByHover(true)}
        onBlurCapture={() => setIsPausedByHover(false)}
        className="scroll-mt-28 rounded-3xl overflow-hidden border border-[var(--pl-line)] bg-[var(--pl-bg-elevated)] transition-colors duration-300"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 items-stretch min-h-[340px] sm:min-h-[390px]">
          {/* Left: Clean borderless documentary photo */}
          <div className="md:col-span-7 relative min-h-[240px] sm:min-h-[320px] bg-[var(--pl-bg-layer)] overflow-hidden">
            <AnimatePresence initial={false}>
              <motion.img
                key={current.id}
                src={DTF_MEDIA[current.imageKey]}
                alt={current.imageAlt}
                referrerPolicy="no-referrer"
                initial={{ opacity: 0, scale: 1.02 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                className={`absolute inset-0 w-full h-full object-cover ${
                  current.imagePosition ?? 'object-center'
                }`}
              />
            </AnimatePresence>
          </div>

          {/* Right: Quiet, uncluttered explanation + controls */}
          <div className="md:col-span-5 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-6">
            <div key={current.id} className="pl-stage-slide flex flex-col gap-3.5">
              <div className="flex items-center justify-between gap-2 text-xs text-[var(--pl-ink-muted)] tabular-nums">
                <span className="font-mono">
                  {current.step} / {String(HOW_IT_WORKS_STEPS.length).padStart(2, '0')}
                </span>
                <span>{current.phaseLabel}</span>
              </div>

              <h3
                className="text-2xl sm:text-[28px] font-bold tracking-[-0.025em] leading-[1.15] text-[var(--pl-ink)]"
                style={{
                  fontFamily: 'var(--font-display)',
                  textWrap: 'balance',
                }}
              >
                {current.title}
              </h3>

              <p className="text-sm sm:text-[15px] text-[var(--pl-ink-soft)] leading-relaxed">
                {current.plainExplanation}
              </p>

              <p className="pt-3 border-t border-[var(--pl-line-soft)] text-xs text-[var(--pl-ink-muted)] leading-relaxed">
                <span className="font-medium text-[var(--pl-ink)]">Далі: </span>
                {current.whatHappensNext}
              </p>
            </div>

            {/* Minimalist autoplay progress bar + controls */}
            <div className="flex flex-col gap-3.5">
              <div className="h-[2px] w-full rounded-full bg-[var(--pl-line-soft)] overflow-hidden">
                {isAutoRunning ? (
                  <motion.div
                    key={`${current.id}-${tickKey}`}
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: AUTO_ADVANCE_MS / 1000, ease: 'linear' }}
                    className="h-full w-full origin-left bg-[var(--pl-ink)]"
                  />
                ) : (
                  <div
                    className="h-full origin-left bg-[var(--pl-ink)] opacity-35 transition-transform duration-300"
                    style={{
                      transform: `scaleX(${(activeIndex + 1) / Math.max(1, visibleSteps.length)})`,
                    }}
                  />
                )}
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-1.5" role="tablist" aria-label="Вибір кроку">
                  {visibleSteps.map((s) => {
                    const active = s.id === current.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        aria-label={`Крок ${s.step}: ${s.title}`}
                        onClick={() => selectStep(s.id)}
                        className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                          active
                            ? 'w-6 bg-[var(--pl-ink)]'
                            : 'w-1.5 bg-[var(--pl-line-strong)] hover:bg-[var(--pl-ink-muted)]'
                        }`}
                      />
                    );
                  })}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAutoPlaying((prev) => !prev);
                      setTickKey((k) => k + 1);
                    }}
                    aria-label={isAutoPlaying ? 'Поставити на паузу' : 'Увімкнути автопоказ'}
                    title={isAutoPlaying ? 'Пауза' : 'Автопоказ'}
                    className="pl-tool-chip h-8 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-[11px] font-medium cursor-pointer"
                  >
                    {isAutoPlaying ? (
                      <Pause className="w-3 h-3" aria-hidden="true" />
                    ) : (
                      <Play className="w-3 h-3" aria-hidden="true" />
                    )}
                    <span className="hidden sm:inline">{isAutoPlaying ? 'Пауза' : 'Авто'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={goPrev}
                    aria-label="Попередній крок"
                    className="pl-tool-chip w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={goNext}
                    aria-label="Наступний крок"
                    className="pl-tool-chip w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Minimalist compact thumbnail rail */}
      <motion.div
        layout
        className={`grid gap-3 ${
          visibleSteps.length === 3
            ? 'grid-cols-1 sm:grid-cols-3'
            : visibleSteps.length === 5
              ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
              : 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-8'
        }`}
      >
        <AnimatePresence mode="popLayout">
          {visibleSteps.map((step) => {
            const active = step.id === current.id;
            return (
              <motion.button
                layout
                key={step.id}
                type="button"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                onClick={() => selectStep(step.id)}
                aria-pressed={active}
                className={`group text-left rounded-2xl overflow-hidden border transition-colors duration-200 cursor-pointer flex flex-col ${
                  active
                    ? 'bg-[var(--pl-bg-elevated)] border-[var(--pl-line-strong)]'
                    : 'bg-transparent border-[var(--pl-line-soft)] hover:border-[var(--pl-line-strong)] hover:bg-[var(--pl-bg-elevated)]'
                }`}
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-[var(--pl-bg-layer)]">
                  <img
                    src={DTF_MEDIA[step.imageKey]}
                    alt={step.imageAlt}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className={`w-full h-full object-cover transition-all duration-300 group-hover:scale-105 ${
                      step.imagePosition ?? 'object-center'
                    } ${active ? 'opacity-100' : 'opacity-65 group-hover:opacity-95'}`}
                  />
                </div>
                <div className="px-3 py-2.5 flex flex-col gap-0.5">
                  <span
                    className={`text-[10px] font-mono tabular-nums ${
                      active ? 'text-[var(--pl-ink)] font-semibold' : 'text-[var(--pl-ink-muted)]'
                    }`}
                  >
                    {step.step}
                  </span>
                  <span
                    className={`text-xs leading-snug line-clamp-2 ${
                      active ? 'text-[var(--pl-ink)] font-medium' : 'text-[var(--pl-ink-soft)]'
                    }`}
                  >
                    {step.title}
                  </span>
                </div>
              </motion.button>
            );
          })}
        </AnimatePresence>
      </motion.div>

      {/* Calm bottom helper strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-5 border-t border-[var(--pl-line-soft)]">
        <p className="text-sm text-[var(--pl-ink-muted)]">
          Перед друком майстер ще раз перевіряє кожен макет вручну.
        </p>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <ShimmerButton
            variant="secondary"
            size="md"
            onClick={onOpenRequirements}
          >
            <ImageIcon className="w-4 h-4" aria-hidden="true" />
            <span>Вимоги до зображення</span>
          </ShimmerButton>
          <ShimmerButton
            variant="primary"
            size="md"
            onClick={onOpenConfigurator}
          >
            <span>Створити принт</span>
            <ArrowDownRight className="w-4 h-4" aria-hidden="true" />
          </ShimmerButton>
        </div>
      </div>
    </div>
  );
}
