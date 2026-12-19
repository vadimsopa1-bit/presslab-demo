import { useEffect, useRef, useState } from 'react';
import { Download, Maximize2, Play } from 'lucide-react';
import { PROMO_VIDEO_POSTER, PROMO_VIDEO_SRC } from '../config/mediaConfig';

export interface PromoShowcaseSectionProps {
  onOpenModal: () => void;
}

export function PromoShowcaseSection({ onOpenModal }: PromoShowcaseSectionProps) {
  const [isPlayingInline, setIsPlayingInline] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const handleStartInline = () => {
    setIsPlayingInline(true);
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
    }
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      const el = videoRef.current;
      if (el) {
        void el.play().catch(() => {
          // Keep native controls available
        });
      }
    });
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3 pb-3.5 pl-rule-b">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2
            className="text-2xl lg:text-3xl font-bold tracking-[-0.025em] text-[var(--pl-ink)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Відеоогляд
          </h2>
          <span className="text-xs font-mono text-[var(--pl-ink-muted)]">
            0:49 · 1280×720 · повний функціонал у русі
          </span>
        </div>

        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onOpenModal}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--pl-ink-muted)] hover:text-[var(--pl-ink)] transition-colors cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>На весь екран</span>
          </button>
          <a
            href={PROMO_VIDEO_SRC}
            download="presslab-promo-showcase.mp4"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--pl-ink-muted)] hover:text-[var(--pl-ink)] underline underline-offset-4 transition-colors"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Завантажити MP4</span>
          </a>
        </div>
      </div>

      <div className="relative rounded-2xl sm:rounded-3xl overflow-hidden border border-[var(--pl-line)] bg-[#06070A] shadow-[0_24px_70px_-30px_rgba(0,0,0,0.65)] aspect-video w-full max-w-[1040px] mx-auto">
        {isPlayingInline ? (
          <video
            ref={videoRef}
            src={PROMO_VIDEO_SRC}
            poster={PROMO_VIDEO_POSTER}
            controls
            playsInline
            preload="metadata"
            className="w-full h-full object-contain bg-black"
          />
        ) : (
          <button
            type="button"
            onClick={handleStartInline}
            aria-label="Відтворити відеоогляд платформи"
            className="group relative w-full h-full block cursor-pointer text-left"
          >
            <img
              src={PROMO_VIDEO_POSTER}
              alt="Превʼю відеоогляду конструктора PRESSLAB"
              className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.02]"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/15 to-black/10 transition-opacity duration-300 group-hover:opacity-85"
            />
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-white/92 text-[#0A0B0E] shadow-[0_14px_40px_rgba(0,0,0,0.55)] flex items-center justify-center transition-transform duration-300 ease-out group-hover:scale-105">
                <Play className="w-6 h-6 sm:w-7 sm:h-7 ml-1 fill-current" aria-hidden="true" />
              </span>
            </div>
            <span className="absolute top-4 right-4 px-2.5 py-1 rounded-lg bg-black/75 border border-white/15 text-[11px] font-mono font-medium text-white backdrop-blur-md">
              0:49 · HD
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
