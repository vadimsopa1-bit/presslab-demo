import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

interface ScrollSlideProps {
  children: React.ReactNode;
  className?: string;
  parallaxStrength?: number;
  id?: string;
}

/**
 * Scroll-driven editorial slide powered by GSAP ScrollTrigger.
 * Wraps outer sections cleanly with compositor-only transforms and never sits inside <canvas>.
 */
export function ScrollSlide({
  children,
  className = '',
  parallaxStrength = 0,
  id,
}: ScrollSlideProps) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      el.style.opacity = '1';
      el.style.transform = 'none';
      return;
    }

    const ctx = gsap.context(() => {
      gsap.fromTo(
        el,
        { opacity: 0.92, y: 18 },
        {
          opacity: 1,
          y: 0,
          duration: 0.65,
          ease: 'power3.out',
          clearProps: 'opacity',
          scrollTrigger: {
            trigger: el,
            start: 'top 92%',
            once: true,
          },
        }
      );

      if (parallaxStrength !== 0) {
        gsap.to(el, {
          y: parallaxStrength,
          ease: 'none',
          scrollTrigger: {
            trigger: el,
            start: 'top bottom',
            end: 'bottom top',
            scrub: 0.55,
          },
        });
      }
    }, ref);

    return () => ctx.revert();
  }, [parallaxStrength]);

  return (
    <div id={id} ref={ref} className={`will-change-transform ${className}`}>
      {children}
    </div>
  );
}
