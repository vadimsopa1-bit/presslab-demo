import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowDownRight, Play } from 'lucide-react';
import {
  DTF_PROCESS_LEFT,
  DTF_PROCESS_RIGHT,
  type DtfProcessMedia,
} from '../data/dtfMedia';
import {
  BlurRevealText,
  Meteors,
  NumberTicker,
  RetroGrid,
  ShimmerButton,
  SpotlightCard,
} from './ui/MotionPrimitives';

gsap.registerPlugin(ScrollTrigger);

export interface HeroProps {
  onOpenConfigurator: () => void;
  onOpenProcess: () => void;
  onOpenVideo?: () => void;
}

const SPEC_STATS = [
  { prefix: '', value: 580, suffix: ' мм плівка', label: 'ширина рулону' },
  { prefix: '', value: 160, suffix: '+ DPI норма', label: 'чесна перевірка' },
  { prefix: '', value: 50, suffix: '+ прань', label: 'стійкість принта' },
  { prefix: '1–', value: 2, suffix: ' дні', label: 'друк і відправка' },
];

function MarqueeCard({ item }: { item: DtfProcessMedia }) {
  return (
    <figure className="pl-marquee-card group relative shrink-0 w-full aspect-[3/4] rounded-2xl overflow-hidden">
      <img
        src={item.src}
        alt={item.label}
        loading="eager"
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105 brightness-[0.86] contrast-[1.06] saturate-[0.38] group-hover:saturate-[0.88] group-hover:brightness-[1]"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-black/82 via-black/14 to-transparent"
      />
      <figcaption className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[#F5F5F7] tracking-[0.01em] drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
          {item.label}
        </span>
        <span className="text-[10px] font-mono tabular-nums text-[#C2C5CB]">
          {item.step}
        </span>
      </figcaption>
    </figure>
  );
}

function VerticalMarquee({
  items,
  direction = 'up',
  className = '',
}: {
  items: DtfProcessMedia[];
  direction?: 'up' | 'down';
  className?: string;
}) {
  const trackItems = [...items, ...items];
  return (
    <div className={`pl-marquee-v-mask relative overflow-hidden ${className}`}>
      <div
        className={`pl-marquee-v-track flex flex-col gap-4 ${
          direction === 'up' ? 'pl-marquee-up' : 'pl-marquee-down'
        }`}
      >
        {trackItems.map((item, idx) => (
          <MarqueeCard key={`${item.id}-${idx}`} item={item} />
        ))}
      </div>
    </div>
  );
}

function HorizontalMobileMarquee() {
  const items = [...DTF_PROCESS_LEFT, ...DTF_PROCESS_RIGHT];
  const trackItems = [...items, ...items];
  return (
    <div className="pl-marquee-h-mask relative overflow-hidden w-full py-2">
      <div className="pl-marquee-h-track flex gap-3 w-max">
        {trackItems.map((item, idx) => (
          <figure
            key={`mob-${item.id}-${idx}`}
            className="pl-marquee-card relative shrink-0 w-36 aspect-[3/4] rounded-xl overflow-hidden"
          >
            <img
              src={item.src}
              alt={item.label}
              loading="eager"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover brightness-[0.88] contrast-[1.06] saturate-[0.42]"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent"
            />
            <figcaption className="absolute inset-x-2.5 bottom-2 text-[11px] font-medium text-[#F5F5F7]">
              {item.label}
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}

export function Hero({ onOpenConfigurator, onOpenProcess, onOpenVideo }: HeroProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const glassWrapRef = useRef<HTMLDivElement | null>(null);
  const ambientRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !sectionRef.current) return;

    const ctx = gsap.context(() => {
      if (glassWrapRef.current) {
        gsap.to(glassWrapRef.current, {
          y: 64,
          scale: 0.96,
          opacity: 0.45,
          ease: 'none',
          scrollTrigger: {
            trigger: sectionRef.current,
            start: 'top top',
            end: 'bottom top',
            scrub: 0.6,
          },
        });
      }
      if (ambientRef.current) {
        gsap.to(ambientRef.current, {
          yPercent: -14,
          ease: 'none',
          scrollTrigger: {
            trigger: sectionRef.current,
            start: 'top top',
            end: 'bottom top',
            scrub: 0.6,
          },
        });
      }
    }, sectionRef);

    return () => ctx.revert();
  }, []);

  return (
    <section
      id="top"
      ref={sectionRef}
      className="relative overflow-hidden bg-[var(--pl-bg)] min-h-[calc(100vh-5.25rem)] flex flex-col justify-between transition-colors duration-300"
    >
      {/* Magic UI receding perspective grid + silver streaks */}
      <RetroGrid />
      <Meteors />

      {/* Monochrome ambient studio light */}
      <div
        ref={ambientRef}
        aria-hidden="true"
        className="pl-ambient-hero pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[920px] h-[560px] will-change-transform"
      />

      {/* 3-column volumetric Hero: Left DTF marquee | Center 3D slab | Right DTF marquee */}
      <div className="relative flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-0 grid grid-cols-1 lg:grid-cols-[210px_minmax(0,1fr)_210px] xl:grid-cols-[248px_minmax(0,1fr)_248px] gap-6 lg:gap-8 items-center">
        {/* Left infinite vertical DTF reel (desktop) */}
        <VerticalMarquee
          items={DTF_PROCESS_LEFT}
          direction="up"
          className="hidden lg:block h-[calc(100vh-11rem)] min-h-[520px] max-h-[740px]"
        />

        {/* Center volumetric 3D slab */}
        <div
          ref={glassWrapRef}
          className="w-full max-w-2xl mx-auto py-8 lg:py-14 will-change-transform"
        >
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
          >
            <SpotlightCard
              strong
              beam
              beamDuration={7}
              maxTiltDeg={3.5}
              className="pl-volumetric-slab rounded-3xl px-6 py-12 sm:px-12 sm:py-16 text-center"
            >
              <div className="flex flex-col items-center">
                <motion.p
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                  className="text-xs font-medium tracking-[0.06em] text-[var(--pl-ink-muted)] mb-4"
                >
                  DTF-друк · перевірка файлу онлайн · Київ
                </motion.p>

                <h1
                  className="font-bold tracking-[-0.038em] leading-[1.03]"
                  style={{
                    fontSize: 'clamp(2.55rem, 5.2vw, 4.65rem)',
                    fontFamily: 'var(--font-display)',
                    textWrap: 'balance',
                  }}
                >
                  <BlurRevealText text="Принти без браку" delay={0.08} />
                </h1>

                <motion.p
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: 0.28, ease: [0.16, 1, 0.3, 1] }}
                  className="mt-5 text-sm sm:text-base text-[var(--pl-ink-soft)] max-w-md tracking-[0.01em] leading-relaxed"
                  style={{ textWrap: 'balance' }}
                >
                  Завантаж файл — перевір якість — замов друк на футболці або худі.
                </motion.p>

                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: 0.4, ease: [0.16, 1, 0.3, 1] }}
                  className="mt-9 flex flex-wrap items-center justify-center gap-4"
                >
                  <ShimmerButton
                    variant="primary"
                    size="lg"
                    onClick={onOpenConfigurator}
                  >
                    <span>Створити принт</span>
                    <ArrowDownRight className="w-4 h-4" aria-hidden="true" />
                  </ShimmerButton>

                  <ShimmerButton
                    variant="secondary"
                    size="lg"
                    onClick={onOpenProcess}
                  >
                    <Play className="w-3.5 h-3.5 text-[var(--pl-ink-soft)]" aria-hidden="true" />
                    <span>Як це працює</span>
                  </ShimmerButton>
                </motion.div>

                {onOpenVideo && (
                  <motion.button
                    type="button"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.45, delay: 0.5, ease: [0.16, 1, 0.3, 1] }}
                    onClick={onOpenVideo}
                    className="mt-5 inline-flex items-center gap-2 text-xs font-medium text-[var(--pl-ink-muted)] hover:text-[var(--pl-ink)] transition-colors cursor-pointer"
                  >
                    <span className="w-5 h-5 rounded-full border border-[var(--pl-line-strong)] inline-flex items-center justify-center">
                      <Play className="w-2.5 h-2.5 ml-0.5 fill-current" aria-hidden="true" />
                    </span>
                    <span>Дивитись відеоогляд · 0:49</span>
                  </motion.button>
                )}
              </div>
            </SpotlightCard>
          </motion.div>
        </div>

        {/* Right infinite vertical DTF reel (desktop) */}
        <VerticalMarquee
          items={DTF_PROCESS_RIGHT}
          direction="down"
          className="hidden lg:block h-[calc(100vh-11rem)] min-h-[520px] max-h-[740px]"
        />

        {/* Compact horizontal reel for mobile / tablet */}
        <div className="lg:hidden w-full -mt-2 pb-2">
          <HorizontalMobileMarquee />
        </div>
      </div>

      {/* Physical recessed 4-stat monochrome spec strip with NumberTicker */}
      <div className="relative pl-rule-t pl-rule-b bg-[var(--pl-bg-layer)]/90 backdrop-blur-md transition-colors duration-300">
        <div className="max-w-[1440px] mx-auto px-5 sm:px-8 py-4 grid grid-cols-2 md:grid-cols-4 gap-4 items-center">
          {SPEC_STATS.map((stat, idx) => (
            <div
              key={stat.label}
              className={`flex flex-col gap-0.5 ${
                idx === 0
                  ? 'md:items-start text-left'
                  : idx === SPEC_STATS.length - 1
                    ? 'md:items-end md:text-right text-left'
                    : 'md:items-center md:text-center text-left'
              }`}
            >
              <p className="text-sm sm:text-[15px] font-mono font-semibold text-[var(--pl-ink)] tabular-nums">
                {stat.prefix}
                <NumberTicker value={stat.value} />
                {stat.suffix}
              </p>
              <p className="text-[11px] text-[var(--pl-ink-muted)]">{stat.label}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
