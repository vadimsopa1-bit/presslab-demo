import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { HelpCircle } from 'lucide-react';
import { MotionConfig } from 'framer-motion';
import './styles/theme.css';
import { Navbar } from './components/Navbar';
import { Hero } from './components/Hero';
import { ScrollSlide } from './components/ScrollSlide';
import {
  PrintConfigurator,
  type PrintConfiguratorBriefPayload,
} from './components/PrintConfigurator';
import { ProductInfoTabs } from './components/ProductInfoTabs';
import { TechTabs } from './components/TechTabs';
import { Footer } from './components/Footer';
import { LegalPage } from './components/LegalPage';
import { getLegalPageByPath } from './data/legalPagesData';
import { useSmoothScroll } from './hooks/useSmoothScroll';
import { useTheme } from './hooks/useTheme';
import type { OrderRecord } from './types/presslab';
import { calculateRunPriceUah } from './utils/canvasMath';
import { sanitizeStoredOrders } from './utils/orderApi';

const QuoteModal = lazy(() =>
  import('./components/QuoteModal').then((m) => ({ default: m.QuoteModal }))
);
const ImageRequirementsModal = lazy(() =>
  import('./components/ImageRequirementsModal').then((m) => ({
    default: m.ImageRequirementsModal,
  }))
);

const STORAGE_KEY_ORDERS = 'presslab_demo_orders_v1';

export default function App() {
  const { theme, toggleTheme } = useTheme();
  const [meters, setMeters] = useState<number>(0.5);
  const [isQuoteOpen, setIsQuoteOpen] = useState<boolean>(false);
  const [isRequirementsOpen, setIsRequirementsOpen] = useState<boolean>(false);
  const [isHelpOpen, setIsHelpOpen] = useState<boolean>(false);
  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );
  const helpRef = useRef<HTMLDivElement | null>(null);
  const [briefSummary, setBriefSummary] = useState<PrintConfiguratorBriefPayload | null>(null);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const activeLegalPage = useMemo(() => getLegalPageByPath(pathname), [pathname]);

  const navigateToPath = (nextPath: string) => {
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
      setPathname(nextPath);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const navigateToSection = (target: string | 'top') => {
    if (activeLegalPage) {
      window.history.pushState({}, '', target === 'top' ? '/' : `/#${target}`);
      setPathname('/');
      if (target === 'top') {
        window.scrollTo({ top: 0, behavior: 'auto' });
      } else {
        window.setTimeout(() => scrollToTarget(target), 60);
      }
      return;
    }
    scrollToTarget(target);
  };

  useEffect(() => {
    if (!isHelpOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (helpRef.current && !helpRef.current.contains(e.target as Node)) {
        setIsHelpOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsHelpOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isHelpOpen]);

  const [orders, setOrders] = useState<OrderRecord[]>(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY_ORDERS);
      if (!raw) return [];
      return sanitizeStoredOrders(JSON.parse(raw));
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_ORDERS, JSON.stringify(orders));
    } catch {
      // Ignore storage quota errors in restricted contexts
    }
  }, [orders]);

  const { scrollToTarget } = useSmoothScroll(isQuoteOpen || isRequirementsOpen);

  const defaultRunPrice = useMemo(
    () =>
      calculateRunPriceUah({
        quantity: 1,
        widthMm: 220,
        heightMm: 260,
        view: 'tshirt',
      }),
    []
  );

  const handleOpenBrief = (payload: PrintConfiguratorBriefPayload) => {
    setBriefSummary(payload);
    setMeters(Math.max(0.5, payload.meters));
    setIsQuoteOpen(true);
  };

  const handleAddOrder = (order: OrderRecord) => {
    setOrders((prev) => [order, ...prev]);
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen pl-surface flex flex-col">
        <Navbar
          theme={theme}
          onToggleTheme={toggleTheme}
          onTryClick={() => navigateToSection('constructor')}
          onNavigate={navigateToSection}
          onOpenRequirements={() => setIsRequirementsOpen(true)}
          onOpenOrders={() => setIsQuoteOpen(true)}
          ordersCount={orders.length}
        />

        <main className="flex-1">
          {activeLegalPage ? (
            <LegalPage
              page={activeLegalPage}
              onNavigateHome={() => navigateToPath('/')}
              onNavigatePage={navigateToPath}
            />
          ) : (
            <>
              <Hero
                onOpenConfigurator={() => scrollToTarget('constructor')}
                onOpenProcess={() => scrollToTarget('tech')}
              />

              {/* Slide 1: Buyer print configurator (isolated <canvas>) */}
              <section id="constructor" className="scroll-mt-24 pl-studio-slot py-10 lg:py-12 transition-colors duration-300">
                <div className="max-w-[1440px] mx-auto px-5 sm:px-8 flex flex-col gap-5">
                  <ScrollSlide parallaxStrength={-8}>
                    <div className="flex items-center justify-between gap-3 pb-3 pl-rule-b">
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 min-w-0">
                        <h2
                          className="text-xl lg:text-2xl font-bold tracking-[-0.025em] text-[var(--pl-ink)]"
                          style={{ fontFamily: 'var(--font-display)' }}
                        >
                          Конструктор
                        </h2>
                        <span className="text-xs text-[var(--pl-ink-muted)] truncate">
                          Gildan Softstyle® Midweight 65000
                        </span>
                      </div>
                      <div className="relative shrink-0" ref={helpRef}>
                        <button
                          type="button"
                          onClick={() => setIsHelpOpen((prev) => !prev)}
                          aria-expanded={isHelpOpen}
                          aria-haspopup="menu"
                          aria-label="Довідка"
                          title="Характеристики й вимоги до зображення"
                          className="pl-tool-chip h-8 w-8 rounded-lg inline-flex items-center justify-center cursor-pointer"
                        >
                          <HelpCircle className="w-4 h-4" aria-hidden="true" />
                        </button>
                        {isHelpOpen && (
                          <div
                            role="menu"
                            className="absolute right-0 mt-2 w-56 rounded-xl bg-[var(--pl-bg-elevated)] border border-[var(--pl-line-strong)] py-1.5 z-40 shadow-lg"
                          >
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setIsHelpOpen(false);
                                scrollToTarget('specs');
                              }}
                              className="w-full text-left px-3.5 py-2 text-xs text-[var(--pl-ink)] hover:bg-[var(--pl-chip-hover-bg)] transition-colors cursor-pointer"
                            >
                              Характеристики й ціни
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setIsHelpOpen(false);
                                setIsRequirementsOpen(true);
                              }}
                              className="w-full text-left px-3.5 py-2 text-xs text-[var(--pl-ink)] hover:bg-[var(--pl-chip-hover-bg)] transition-colors cursor-pointer"
                            >
                              Вимоги до зображення
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </ScrollSlide>

                  <PrintConfigurator
                    theme={theme}
                    onOpenBrief={handleOpenBrief}
                    onSyncMeters={(nextMeters) => setMeters(Math.max(0.5, nextMeters))}
                  />
                </div>
              </section>

              {/* Product specs, pricing, description, serious prepress requirements, options & sizes */}
              <section id="specs" className="scroll-mt-24 py-14 lg:py-20 bg-[var(--pl-bg)] border-b border-[var(--pl-line-soft)] transition-colors duration-300">
                <div className="max-w-[1440px] mx-auto px-5 sm:px-8">
                  <ScrollSlide parallaxStrength={-6}>
                    <ProductInfoTabs onOpenConfigurator={() => scrollToTarget('constructor')} />
                  </ScrollSlide>
                </div>
              </section>

              {/* How it works: static 4-step commercial grid */}
              <section id="tech" className="scroll-mt-24 py-16 lg:py-24 bg-[var(--pl-bg)] transition-colors duration-300">
                <div className="max-w-[1440px] mx-auto px-5 sm:px-8">
                  <TechTabs onOpenConfigurator={() => scrollToTarget('constructor')} />
                </div>
              </section>
            </>
          )}
        </main>

        <Footer
          ordersCount={orders.length}
          onNavigate={navigateToSection}
          onOpenRequirements={() => setIsRequirementsOpen(true)}
          onOpenOrders={() => setIsQuoteOpen(true)}
          onOpenLegalPage={navigateToPath}
        />

        <Suspense fallback={null}>
          {isRequirementsOpen && (
            <ImageRequirementsModal
              isOpen={isRequirementsOpen}
              onClose={() => setIsRequirementsOpen(false)}
              onGoToConfigurator={() => scrollToTarget('constructor')}
            />
          )}

          {isQuoteOpen && (
            <QuoteModal
              isOpen={isQuoteOpen}
              onClose={() => setIsQuoteOpen(false)}
              brief={briefSummary}
              meters={briefSummary ? briefSummary.meters : meters}
              itemsCount={briefSummary ? briefSummary.quantity : 1}
              filmType="cold-matte"
              urgency="standard"
              totalUah={briefSummary ? briefSummary.totalUah : defaultRunPrice.totalUah}
              orders={orders}
              onSubmitOrder={handleAddOrder}
            />
          )}
        </Suspense>
      </div>
    </MotionConfig>
  );
}
