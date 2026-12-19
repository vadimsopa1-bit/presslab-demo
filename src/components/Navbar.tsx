import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Menu, Phone, ShoppingBag, X } from 'lucide-react';
import { BRAND_CONTACTS } from '../config/contactConfig';
import type { ThemeMode } from '../hooks/useTheme';
import { BrandLogo } from './BrandLogo';
import { ThemeToggle } from './ThemeToggle';
import { ScrollProgressBar, ShimmerButton } from './ui/MotionPrimitives';

export interface NavbarProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onTryClick: () => void;
  onNavigate: (target: string | 'top') => void;
  onOpenRequirements: () => void;
  onOpenOrders: () => void;
  ordersCount: number;
}

interface NavItem {
  id: string;
  label: string;
  target?: string;
  action?: 'requirements';
}

const NAV_ITEMS: NavItem[] = [
  { id: 'constructor', target: 'constructor', label: 'Конструктор' },
  { id: 'tech', target: 'tech', label: 'Як це працює' },
  { id: 'requirements', action: 'requirements', label: 'Вимоги до зображення' },
  { id: 'contacts', target: 'contacts', label: 'Контакти' },
];

export function Navbar({
  theme,
  onToggleTheme,
  onTryClick,
  onNavigate,
  onOpenRequirements,
  onOpenOrders,
  ordersCount,
}: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const handleItemClick = (item: NavItem) => {
    setHoveredId(null);
    setMenuOpen(false);
    if (item.action === 'requirements') {
      onOpenRequirements();
    } else if (item.target) {
      onNavigate(item.target);
    }
  };

  return (
    <header className="sticky top-0 z-40 pl-glass-nav">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 md:h-[84px] flex items-center justify-between gap-3 lg:gap-5">
        {/* Left: Detailed Brand Identity */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('top');
          }}
          className="transition-opacity duration-200 hover:opacity-85 shrink-0"
          aria-label="PRESSLAB — на початок"
        >
          <span className="hidden lg:inline-flex">
            <BrandLogo showTagline />
          </span>
          <span className="hidden md:inline-flex lg:hidden">
            <BrandLogo />
          </span>
          <span className="inline-flex md:hidden">
            <BrandLogo compact />
          </span>
        </a>

        {/* Center: Clean floating dock */}
        <nav
          onMouseLeave={() => setHoveredId(null)}
          className="relative hidden md:flex items-center p-1 rounded-2xl bg-[var(--pl-chip-bg)] border border-[var(--pl-line)] text-[13px] font-medium"
          aria-label="Основна навігація"
        >
          {NAV_ITEMS.map((item) => {
            const isHovered = hoveredId === item.id;
            const cls =
              'relative z-10 px-3 xl:px-4 py-2 rounded-xl text-[var(--pl-ink-soft)] hover:text-[var(--pl-ink)] transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer';

            return item.action === 'requirements' ? (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setHoveredId(item.id)}
                onFocus={() => setHoveredId(item.id)}
                onBlur={() => setHoveredId(null)}
                onClick={() => handleItemClick(item)}
                className={cls}
              >
                {isHovered && (
                  <motion.span
                    layoutId="nav-dock-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    aria-hidden="true"
                    className="absolute inset-0 -z-10 rounded-xl bg-[var(--pl-chip-active-bg)] border border-[var(--pl-line)]"
                  />
                )}
                {item.label}
              </button>
            ) : (
              <a
                key={item.id}
                href={`#${item.target}`}
                onMouseEnter={() => setHoveredId(item.id)}
                onFocus={() => setHoveredId(item.id)}
                onBlur={() => setHoveredId(null)}
                onClick={(e) => {
                  e.preventDefault();
                  handleItemClick(item);
                }}
                className={cls}
              >
                {isHovered && (
                  <motion.span
                    layoutId="nav-dock-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    aria-hidden="true"
                    className="absolute inset-0 -z-10 rounded-xl bg-[var(--pl-chip-active-bg)] border border-[var(--pl-line)]"
                  />
                )}
                {item.label}
              </a>
            );
          })}
        </nav>

        {/* Right: Theme Switch, Hotline, Orders & Primary Action */}
        <div className="flex items-center gap-2 lg:gap-3 shrink-0">
          <a
            href={BRAND_CONTACTS.hotlineHref}
            className="hidden 2xl:flex flex-col items-end leading-tight pr-3 border-r border-[var(--pl-line)] group"
            aria-label={`Гаряча лінія ${BRAND_CONTACTS.hotlineDisplay}`}
          >
            <span className="inline-flex items-center gap-1.5 text-[13px] font-mono font-semibold text-[var(--pl-ink)] tabular-nums whitespace-nowrap">
              <Phone className="w-3.5 h-3.5 text-[var(--pl-ink-muted)]" aria-hidden="true" />
              {BRAND_CONTACTS.hotlineDisplay}
            </span>
            <span className="text-[11px] text-[var(--pl-ink-muted)] whitespace-nowrap mt-0.5">
              {BRAND_CONTACTS.hoursShort}
            </span>
          </a>

          <span className="hidden sm:inline-flex">
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          </span>

          <button
            type="button"
            onClick={onOpenOrders}
            aria-label={`Замовлення: ${ordersCount}`}
            className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-[var(--pl-ink-soft)] hover:text-[var(--pl-ink)] bg-[var(--pl-chip-bg)] hover:bg-[var(--pl-chip-hover-bg)] border border-[var(--pl-line)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden lg:inline">Замовлення</span>
            <span className="font-mono tabular-nums text-[var(--pl-ink)]">({ordersCount})</span>
          </button>

          <ShimmerButton
            variant="primary"
            size="md"
            onClick={onTryClick}
            className="whitespace-nowrap shrink-0"
          >
            Створити принт
          </ShimmerButton>

          <button
            type="button"
            aria-label={menuOpen ? 'Закрити меню' : 'Відкрити меню'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((prev) => !prev)}
            className="md:hidden! pl-btn-base pl-btn-bevel-secondary p-2 rounded-lg text-[var(--pl-ink)]"
          >
            {menuOpen ? (
              <X className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Menu className="w-5 h-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Smooth AnimatePresence Mobile Drawer */}
      <AnimatePresence>
        {menuOpen && (
          <motion.nav
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            aria-label="Мобільна навігація"
            className="md:hidden pl-rule-t bg-[var(--pl-bg-elevated)] px-5 py-4 flex flex-col gap-2"
          >
            {NAV_ITEMS.map((item) => {
              const cls =
                'w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-medium text-[var(--pl-ink)] bg-[var(--pl-chip-bg)] hover:bg-[var(--pl-chip-hover-bg)] border border-[var(--pl-line)] transition-colors duration-200 cursor-pointer';

              return item.action === 'requirements' ? (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleItemClick(item)}
                  className={cls}
                >
                  {item.label}
                </button>
              ) : (
                <a
                  key={item.id}
                  href={`#${item.target}`}
                  onClick={(e) => {
                    e.preventDefault();
                    handleItemClick(item);
                  }}
                  className={cls}
                >
                  {item.label}
                </a>
              );
            })}

            <div className="mt-2 pt-3 border-t border-[var(--pl-line)] flex flex-col gap-2">
              <div className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[var(--pl-chip-bg)] border border-[var(--pl-line)]">
                <ThemeToggle
                  theme={theme}
                  onToggle={onToggleTheme}
                  showLabel
                  className="w-full justify-between"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenOrders();
                }}
                className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium text-[var(--pl-ink)] bg-[var(--pl-chip-bg)] border border-[var(--pl-line)] cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4" aria-hidden="true" />
                  Замовлення
                </span>
                <span className="font-mono tabular-nums text-[var(--pl-ink-soft)]">
                  {ordersCount}
                </span>
              </button>

              <a
                href={BRAND_CONTACTS.hotlineHref}
                className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm text-[var(--pl-ink)] bg-[var(--pl-bg-layer)] border border-[var(--pl-line)]"
              >
                <span className="inline-flex items-center gap-2">
                  <Phone className="w-4 h-4 text-[var(--pl-ink-muted)]" aria-hidden="true" />
                  <span className="font-mono font-semibold tabular-nums">
                    {BRAND_CONTACTS.hotlineDisplay}
                  </span>
                </span>
                <span className="text-[11px] text-[var(--pl-ink-muted)]">Гаряча лінія</span>
              </a>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>

      <ScrollProgressBar />
    </header>
  );
}
