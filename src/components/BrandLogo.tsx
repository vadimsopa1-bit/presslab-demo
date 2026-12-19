export interface BrandLogoProps {
  compact?: boolean;
  showTagline?: boolean;
  className?: string;
}

/**
 * Custom geometric PRESSLAB mark: film frame + crop/registration corners + inner print sheet.
 */
export function BrandLogo({
  compact = false,
  showTagline = false,
  className = '',
}: BrandLogoProps) {
  const iconSize = compact ? 'w-8 h-8' : 'w-10 h-10';

  return (
    <span className={`inline-flex items-center gap-3 shrink-0 ${className}`}>
      <span
        aria-hidden="true"
        className={`${iconSize} relative rounded-xl bg-[var(--pl-ink)] p-[1px] shrink-0 transition-colors`}
      >
        <span className="w-full h-full rounded-[11px] bg-[#0B0C10] flex items-center justify-center">
          <svg
            viewBox="0 0 32 32"
            fill="none"
            className={compact ? 'w-5 h-5' : 'w-6 h-6'}
            aria-hidden="true"
          >
            {/* Outer registration crop corners */}
            <path
              d="M5 10V6.5A1.5 1.5 0 0 1 6.5 5H10M22 5h3.5A1.5 1.5 0 0 1 27 6.5V10M27 22v3.5a1.5 1.5 0 0 1-1.5 1.5H22M10 27H6.5A1.5 1.5 0 0 1 5 25.5V22"
              stroke="#C2C5CB"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            {/* Geometric P / film press emblem */}
            <path
              d="M11 22V10h6.4a4.2 4.2 0 0 1 0 8.4H14.5"
              stroke="#F5F5F7"
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Subtle alignment line */}
            <line
              x1="11"
              y1="22"
              x2="18.5"
              y2="22"
              stroke="#9CA1AB"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
        </span>
      </span>

      <span className="flex flex-col leading-none">
        <span
          className={`${
            compact ? 'text-sm' : 'text-[17px]'
          } font-bold tracking-[0.15em] text-[var(--pl-ink)] whitespace-nowrap`}
          style={{ fontFamily: 'var(--font-display)' }}
        >
          PRESSLAB
        </span>
        {showTagline && (
          <span className="mt-1 text-[11px] font-medium tracking-[0.02em] text-[var(--pl-ink-muted)] whitespace-nowrap">
            DTF-студія друку · Київ
          </span>
        )}
      </span>
    </span>
  );
}
