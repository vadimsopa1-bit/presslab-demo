import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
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
import { PromoShowcaseSection } from './components/PromoShowcaseSection';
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
const PromoVideoModal = lazy(() =>
  import('./components/PromoVideoModal').then((m) => ({ default: m.PromoVideoModal }))
);

const STORAGE_KEY_ORDERS = 'presslab_demo_orders_v1';

export default function App() {
  const { theme, toggleTheme } = useTheme();
  const [meters, setMeters] = useState<number>(0.5);
  const [isQuoteOpen, setIsQuoteOpen] = useState<boolean>(false);
  const [isRequirementsOpen, setIsRequirementsOpen] = useState<boolean>(false);
  const [isVideoOpen, setIsVideoOpen] = useState<boolean>(false);
  const [briefSummary, setBriefSummary] = useState<PrintConfiguratorBriefPayload | null>(null);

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

  const { scrollToTarget } = useSmoothScroll(isQuoteOpen || isRequirementsOpen || isVideoOpen);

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
          onTryClick={() => scrollToTarget('constructor')}
          onNavigate={scrollToTarget}
          onOpenRequirements={() => setIsRequirementsOpen(true)}
          onOpenOrders={() => setIsQuoteOpen(true)}
          ordersCount={orders.length}
        />

        <main className="flex-1">
          <Hero
            onOpenConfigurator={() => scrollToTarget('constructor')}
            onOpenProcess={() => scrollToTarget('tech')}
            onOpenVideo={() => setIsVideoOpen(true)}
          />

          {/* Slide 1: Buyer print configurator (isolated <canvas>) */}
          <section id="constructor" className="scroll-mt-24 pl-studio-slot py-10 lg:py-12 transition-colors duration-300">
            <div className="max-w-[1440px] mx-auto px-5 sm:px-8 flex flex-col gap-5">
              <ScrollSlide parallaxStrength={-8}>
                <div className="flex flex-wrap items-baseline justify-between gap-3 pb-3.5 pl-rule-b">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <h2
                      className="text-2xl lg:text-3xl font-bold tracking-[-0.025em] text-[var(--pl-ink)]"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      Конструктор
                    </h2>
                    <span className="text-xs font-mono text-[var(--pl-ink-muted)]">
                      Gildan Softstyle® Midweight 65000 · 1 принт 600 грн · 2 принти 700 грн
                    </span>
                  </div>
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => scrollToTarget('specs')}
                      className="text-xs font-medium text-[var(--pl-ink-muted)] hover:text-[var(--pl-ink)] underline underline-offset-4 transition-colors cursor-pointer"
                    >
                      Характеристики й ціни
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsRequirementsOpen(true)}
                      className="text-xs font-medium text-[var(--pl-ink-muted)] hover:text-[var(--pl-ink)] underline underline-offset-4 transition-colors cursor-pointer"
                    >
                      Вимоги до зображення
                    </button>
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

          {/* Slide 2: Automated minimalist how-everything-works system */}
          <section id="tech" className="scroll-mt-24 py-16 lg:py-24 bg-[var(--pl-bg)] transition-colors duration-300">
            <div className="max-w-[1440px] mx-auto px-5 sm:px-8">
              <ScrollSlide parallaxStrength={-8}>
                <TechTabs
                  onOpenRequirements={() => setIsRequirementsOpen(true)}
                  onOpenConfigurator={() => scrollToTarget('constructor')}
                />
              </ScrollSlide>
            </div>
          </section>

          {/* Inline HD promo video showcase preview */}
          <section id="showcase" className="scroll-mt-24 py-14 lg:py-20 bg-[var(--pl-bg)] border-t border-[var(--pl-line-soft)] transition-colors duration-300">
            <div className="max-w-[1440px] mx-auto px-5 sm:px-8">
              <ScrollSlide parallaxStrength={-6}>
                <PromoShowcaseSection onOpenModal={() => setIsVideoOpen(true)} />
              </ScrollSlide>
            </div>
          </section>
        </main>

        <Footer
          ordersCount={orders.length}
          onNavigate={scrollToTarget}
          onOpenRequirements={() => setIsRequirementsOpen(true)}
          onOpenOrders={() => setIsQuoteOpen(true)}
          onOpenVideo={() => setIsVideoOpen(true)}
        />

        <Suspense fallback={null}>
          {isRequirementsOpen && (
            <ImageRequirementsModal
              isOpen={isRequirementsOpen}
              onClose={() => setIsRequirementsOpen(false)}
              onGoToConfigurator={() => scrollToTarget('constructor')}
            />
          )}

          {isVideoOpen && (
            <PromoVideoModal
              isOpen={isVideoOpen}
              onClose={() => setIsVideoOpen(false)}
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
