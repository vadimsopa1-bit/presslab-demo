import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Download, Film, X } from 'lucide-react';
import { ShimmerButton } from './ui/MotionPrimitives';
import { PROMO_VIDEO_POSTER, PROMO_VIDEO_SRC } from '../config/mediaConfig';

export interface PromoVideoModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function PromoVideoModal({ isOpen, onClose }: PromoVideoModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const el = videoRef.current;
    if (el) {
      el.currentTime = 0;
      void el.play().catch(() => {
        // Ignore autoplay rejection; native controls remain visible
      });
    }

    return () => {
      if (el) {
        el.pause();
      }
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-black/86 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Відеоогляд платформи"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="pl-editor-panel w-full max-w-[960px] max-h-[92dvh] rounded-2xl sm:rounded-3xl flex flex-col overflow-hidden shell-modal-enter">
        <header className="px-5 py-3.5 border-b border-[rgba(245,245,247,0.12)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-[rgba(245,245,247,0.1)] border border-[rgba(245,245,247,0.18)] flex items-center justify-center shrink-0">
              <Film className="w-4 h-4 text-[#F5F5F7]" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-[#F5F5F7] tracking-[-0.015em] truncate">
                Відеоогляд PRESSLAB
              </h3>
              <p className="text-[11px] font-mono text-[#8A8E96]">
                0:49 · 1280×720 · MP4 · 7.2 МБ
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Закрити відеоогляд"
            className="pl-tool-chip p-2 rounded-xl cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </header>

        <div className="p-3 sm:p-5 bg-[#050608] flex items-center justify-center">
          <div className="w-full aspect-video rounded-xl overflow-hidden border border-[rgba(245,245,247,0.1)] bg-black">
            <video
              ref={videoRef}
              src={PROMO_VIDEO_SRC}
              poster={PROMO_VIDEO_POSTER}
              controls
              playsInline
              preload="metadata"
              className="w-full h-full object-contain bg-black"
            />
          </div>
        </div>

        <footer className="px-5 py-3 border-t border-[rgba(245,245,247,0.12)] flex flex-wrap items-center justify-between gap-3 shrink-0 bg-[#07080B]/90">
          <a
            href={PROMO_VIDEO_SRC}
            download="presslab-promo-showcase.mp4"
            className="inline-flex items-center gap-2 text-xs font-medium text-[#C2C5CB] hover:text-[#F5F5F7] transition-colors"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Завантажити MP4</span>
          </a>
          <ShimmerButton variant="primary" size="sm" onClick={onClose} className="px-5">
            Готово
          </ShimmerButton>
        </footer>
      </div>
    </div>,
    document.body
  );
}
