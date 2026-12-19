import {
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { motion, useScroll, useSpring } from 'framer-motion';

/* -------------------------------------------------------------------------- */
/*  BorderBeam — Magic UI inspired orbiting specular light rim                */
/* -------------------------------------------------------------------------- */
export interface BorderBeamProps {
  className?: string;
  durationSec?: number;
  sizePct?: number;
  opacity?: number;
}

export function BorderBeam({
  className = '',
  durationSec = 7,
  sizePct = 28,
  opacity = 0.85,
}: BorderBeamProps) {
  return (
    <span
      aria-hidden="true"
      className={`pl-border-beam pointer-events-none ${className}`}
      style={
        {
          '--pl-beam-duration': `${durationSec}s`,
          '--pl-beam-opacity': opacity,
          '--pl-beam-span': `${sizePct}%`,
        } as CSSProperties
      }
    >
      <span className="pl-border-beam-rotor" />
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/*  ShimmerButton — Magic UI Shimmer + Eldora Shiny + Tactile 3D Press/Ripple */
/* -------------------------------------------------------------------------- */
export interface ShimmerButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary';
  size?: 'sm' | 'md' | 'lg';
  magnetic?: boolean;
  shimmer?: boolean;
}

interface RippleItem {
  id: number;
  x: number;
  y: number;
  size: number;
}

export function ShimmerButton({
  variant = 'primary',
  size = 'md',
  magnetic = true,
  shimmer = true,
  className = '',
  children,
  onMouseMove,
  onMouseLeave,
  onClick,
  disabled,
  type = 'button',
  ...rest
}: ShimmerButtonProps) {
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const [ripples, setRipples] = useState<RippleItem[]>([]);
  const nextRippleId = useRef(0);
  const rippleTimersRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    const timers = rippleTimersRef.current;
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      timers.clear();
    };
  }, []);

  const sizeClasses =
    size === 'sm'
      ? 'px-3 py-1.5 text-xs rounded-lg gap-1.5'
      : size === 'lg'
        ? 'px-7 py-3.5 text-sm rounded-xl gap-2.5'
        : 'px-4 py-2 text-xs rounded-lg gap-2';

  const variantClasses =
    variant === 'primary'
      ? 'pl-btn-bevel-primary'
      : 'pl-btn-bevel-secondary';

  const handleMouseMove = (e: MouseEvent<HTMLButtonElement>) => {
    const el = btnRef.current;
    if (el && !disabled) {
      const rect = el.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      el.style.setProperty('--mx', `${px}px`);
      el.style.setProperty('--my', `${py}px`);

      if (magnetic) {
        const dx = (px - rect.width / 2) / rect.width;
        const dy = (py - rect.height / 2) / rect.height;
        el.style.setProperty('--tx', `${(dx * 5).toFixed(2)}px`);
        el.style.setProperty('--ty', `${(dy * 3.5).toFixed(2)}px`);
      }
    }
    onMouseMove?.(e);
  };

  const handleMouseLeave = (e: MouseEvent<HTMLButtonElement>) => {
    const el = btnRef.current;
    if (el) {
      el.style.setProperty('--tx', '0px');
      el.style.setProperty('--ty', '0px');
    }
    onMouseLeave?.(e);
  };

  const handleClick = (e: MouseEvent<HTMLButtonElement>) => {
    const el = btnRef.current;
    if (el && !disabled) {
      const rect = el.getBoundingClientRect();
      const x = e.clientX === 0 ? rect.width / 2 : e.clientX - rect.left;
      const y = e.clientY === 0 ? rect.height / 2 : e.clientY - rect.top;
      const maxDim = Math.max(rect.width, rect.height) * 1.9;
      const id = ++nextRippleId.current;
      setRipples((prev) => [...prev.slice(-2), { id, x, y, size: maxDim }]);
      const timerId = window.setTimeout(() => {
        rippleTimersRef.current.delete(timerId);
        setRipples((prev) => prev.filter((r) => r.id !== id));
      }, 620);
      rippleTimersRef.current.add(timerId);
    }
    onClick?.(e);
  };

  return (
    <button
      ref={btnRef}
      type={type}
      disabled={disabled}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClick={handleClick}
      className={`pl-btn-base ${variantClasses} ${sizeClasses} ${
        shimmer && !disabled ? 'pl-btn-shimmer' : ''
      } ${className}`}
      {...rest}
    >
      <span className="pl-btn-spotlight" aria-hidden="true" />
      {ripples.map((r) => (
        <span
          key={r.id}
          aria-hidden="true"
          className="pl-btn-ripple"
          style={{
            left: r.x,
            top: r.y,
            width: r.size,
            height: r.size,
          }}
        />
      ))}
      <span className="relative z-10 inline-flex items-center justify-center gap-[inherit]">
        {children}
      </span>
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/*  SpotlightCard — MagicCard + Eldora 3D Tilt + Border Rim Reflection        */
/* -------------------------------------------------------------------------- */
export interface SpotlightCardProps {
  children: ReactNode;
  className?: string;
  tilt?: boolean;
  maxTiltDeg?: number;
  beam?: boolean;
  beamDuration?: number;
  strong?: boolean;
  as?: 'div' | 'article' | 'section';
}

export function SpotlightCard({
  children,
  className = '',
  tilt = true,
  maxTiltDeg = 3.2,
  beam = false,
  beamDuration = 7.5,
  strong = false,
  as = 'div',
}: SpotlightCardProps) {
  const ref = useRef<HTMLDivElement | null>(null);

  const handleMouseMove = (e: MouseEvent<HTMLElement>) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    el.style.setProperty('--mx', `${x}px`);
    el.style.setProperty('--my', `${y}px`);
    el.style.setProperty('--spot-op', '1');

    if (tilt) {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!reduced) {
        const nx = (x / rect.width - 0.5) * 2;
        const ny = (y / rect.height - 0.5) * 2;
        el.style.setProperty('--rx', `${(-ny * maxTiltDeg).toFixed(2)}deg`);
        el.style.setProperty('--ry', `${(nx * maxTiltDeg).toFixed(2)}deg`);
      }
    }
  };

  const handleMouseLeave = () => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty('--spot-op', '0');
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
  };

  const Comp = as;

  return (
    <Comp
      ref={ref as never}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`pl-spotlight-card ${strong ? 'pl-spotlight-strong' : ''} ${
        tilt ? 'pl-tilt-surface' : ''
      } ${className}`}
    >
      {beam && <BorderBeam durationSec={beamDuration} />}
      <span className="pl-spotlight-glare" aria-hidden="true" />
      <span className="pl-spotlight-border" aria-hidden="true" />
      <div className="relative z-10 h-full w-full flex flex-col justify-between">
        {children}
      </div>
    </Comp>
  );
}

/* -------------------------------------------------------------------------- */
/*  RetroGrid — Magic UI subtle receding monochrome studio grid               */
/* -------------------------------------------------------------------------- */
export function RetroGrid() {
  return (
    <div aria-hidden="true" className="pl-retro-grid-wrap pointer-events-none">
      <div className="pl-retro-grid-plane" />
      <div className="pl-retro-grid-fade" />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Meteors — restrained monochrome specular streaks in Hero darkness         */
/* -------------------------------------------------------------------------- */
const METEOR_SPECS = [
  { left: '12%', top: '-4%', delay: '0s', duration: '6.8s' },
  { left: '34%', top: '-8%', delay: '2.1s', duration: '8.2s' },
  { left: '58%', top: '-6%', delay: '4.2s', duration: '7.4s' },
  { left: '78%', top: '-5%', delay: '1.3s', duration: '9.0s' },
  { left: '90%', top: '-2%', delay: '3.5s', duration: '7.1s' },
];

export function Meteors() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {METEOR_SPECS.map((m, idx) => (
        <span
          key={idx}
          className="pl-meteor"
          style={{
            left: m.left,
            top: m.top,
            animationDelay: m.delay,
            animationDuration: m.duration,
          }}
        />
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  SlidingTabs — tactile physical pill sliding behind active tab             */
/* -------------------------------------------------------------------------- */
export interface SlidingTabOption<T extends string> {
  id: T;
  label: string;
}

export interface SlidingTabsProps<T extends string> {
  options: SlidingTabOption<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  size?: 'sm' | 'md';
  disabled?: boolean;
  className?: string;
}

export function SlidingTabs<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  size = 'sm',
  disabled = false,
  className = '',
}: SlidingTabsProps<T>) {
  const layoutId = useId();
  const padCls = size === 'md' ? 'px-4 py-1.5 text-xs' : 'px-3 py-1.5 text-xs';

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`pl-segmented-track relative inline-flex items-center p-1 rounded-xl ${
        disabled ? 'opacity-40 pointer-events-none' : ''
      } ${className}`}
    >
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            disabled={disabled}
            onClick={() => onChange(opt.id)}
            className={`relative z-10 ${padCls} font-medium rounded-lg transition-colors duration-200 whitespace-nowrap cursor-pointer ${
              active
                ? 'text-[var(--pl-ink-inverse)] font-semibold'
                : 'text-[var(--pl-ink-muted)] hover:text-[var(--pl-ink)]'
            }`}
          >
            {active && (
              <motion.span
                layoutId={`sliding-tab-thumb-${layoutId}`}
                transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.7 }}
                aria-hidden="true"
                className="pl-segmented-thumb inset-0 w-full!"
                style={{ left: 0, right: 0, top: 0, bottom: 0 }}
              />
            )}
            <span className="relative z-10">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  NumberTicker — Magic UI smooth spring count-up on scroll into view        */
/* -------------------------------------------------------------------------- */
export interface NumberTickerProps {
  value: number;
  className?: string;
  durationMs?: number;
}

function formatSpacedInt(n: number): string {
  return Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

export function NumberTicker({
  value,
  className = '',
  durationMs = 820,
}: NumberTickerProps) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [display, setDisplay] = useState<string>(formatSpacedInt(value));
  const startedRef = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setDisplay(formatSpacedInt(value));
      return;
    }

    let rafId: number | null = null;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting) || startedRef.current) return;
        startedRef.current = true;
        observer.disconnect();

        const start = performance.now();
        const from = Math.round(value * 0.62);
        const tick = (now: number) => {
          const p = Math.min(1, (now - start) / durationMs);
          const eased = 1 - Math.pow(1 - p, 4);
          setDisplay(formatSpacedInt(from + (value - from) * eased));
          if (p < 1) {
            rafId = window.requestAnimationFrame(tick);
          } else {
            rafId = null;
            setDisplay(formatSpacedInt(value));
          }
        };
        rafId = window.requestAnimationFrame(tick);
      },
      { threshold: 0.2 }
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [value, durationMs]);

  return (
    <span ref={ref} className={`tabular-nums ${className}`}>
      {display}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/*  ScrollProgressBar — framer-motion useScroll + useSpring silver beam       */
/* -------------------------------------------------------------------------- */
export function ScrollProgressBar() {
  const { scrollYProgress } = useScroll();
  const smoothScale = useSpring(scrollYProgress, {
    stiffness: 240,
    damping: 32,
    restDelta: 0.001,
  });

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute left-0 right-0 bottom-0 h-[1.5px] bg-transparent overflow-hidden"
    >
      <motion.div
        className="h-full w-full origin-left bg-[var(--pl-ink)] opacity-75"
        style={{ scaleX: smoothScale }}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  BlurRevealText — React Bits inspired crisp word-by-word entrance          */
/* -------------------------------------------------------------------------- */
export interface BlurRevealTextProps {
  text: string;
  className?: string;
  delay?: number;
}

export function BlurRevealText({
  text,
  className = '',
  delay = 0.04,
}: BlurRevealTextProps) {
  const words = text.split(' ');
  return (
    <span className={`inline-flex flex-wrap justify-center gap-x-[0.26em] ${className}`}>
      {words.map((word, idx) => (
        <motion.span
          key={`${word}-${idx}`}
          initial={{ opacity: 0, y: 12, filter: 'blur(6px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{
            duration: 0.52,
            delay: delay + idx * 0.07,
            ease: [0.16, 1, 0.3, 1],
          }}
          className="inline-block text-[var(--pl-ink)]"
        >
          {word}
        </motion.span>
      ))}
    </span>
  );
}
