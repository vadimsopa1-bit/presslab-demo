import { motion } from 'framer-motion';
import { Moon, Sun } from 'lucide-react';
import type { ThemeMode } from '../hooks/useTheme';

export interface ThemeToggleProps {
  theme: ThemeMode;
  onToggle: () => void;
  showLabel?: boolean;
  className?: string;
}

/**
 * Tactile dark / light sliding pill switch ("повзунок темна-світла тема").
 */
export function ThemeToggle({
  theme,
  onToggle,
  showLabel = false,
  className = '',
}: ThemeToggleProps) {
  const isLight = theme === 'light';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isLight}
      aria-label={isLight ? 'Перемкнути на темну тему' : 'Перемкнути на світлу тему'}
      title={isLight ? 'Темна тема' : 'Світла тема'}
      onClick={onToggle}
      className={`group inline-flex items-center gap-2.5 cursor-pointer shrink-0 select-none ${className}`}
    >
      {showLabel && (
        <span className="text-sm font-medium text-[var(--pl-ink)]">
          {isLight ? 'Світла тема' : 'Темна тема'}
        </span>
      )}
      <span
        className={`pl-theme-switch relative inline-flex items-center w-[54px] h-[30px] rounded-full p-[3px] transition-colors duration-250 ${
          isLight ? 'pl-theme-switch-light' : 'pl-theme-switch-dark'
        }`}
      >
        <span
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-between px-[7px] pointer-events-none"
        >
          <Moon
            className={`w-3 h-3 transition-opacity duration-200 ${
              isLight ? 'opacity-35 text-[#6E737D]' : 'opacity-90 text-[#F5F5F7]'
            }`}
          />
          <Sun
            className={`w-3 h-3 transition-opacity duration-200 ${
              isLight ? 'opacity-90 text-[#121418]' : 'opacity-40 text-[#8A8E96]'
            }`}
          />
        </span>
        <motion.span
          layout
          transition={{ type: 'spring', stiffness: 520, damping: 34 }}
          aria-hidden="true"
          className={`relative z-10 w-[22px] h-[22px] rounded-full flex items-center justify-center shadow-sm ${
            isLight
              ? 'ml-auto bg-[#121418] text-[#FFFFFF]'
              : 'mr-auto bg-[#F5F5F7] text-[#090A0D]'
          }`}
        >
          {isLight ? (
            <Sun className="w-3 h-3" strokeWidth={2.2} />
          ) : (
            <Moon className="w-3 h-3" strokeWidth={2.2} />
          )}
        </motion.span>
      </span>
    </button>
  );
}
