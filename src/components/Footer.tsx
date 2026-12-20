import {
  ArrowUp,
  ArrowUpRight,
  Clock,
  Instagram,
  Mail,
  MapPin,
  Phone,
  Send,
  Youtube,
} from 'lucide-react';
import {
  BRAND_CONTACTS,
  SOCIAL_LINKS,
  type SocialLink,
} from '../config/contactConfig';
import { BrandLogo } from './BrandLogo';
import { ShimmerButton, SpotlightCard } from './ui/MotionPrimitives';

export interface FooterProps {
  ordersCount: number;
  onNavigate: (target: string | 'top') => void;
  onOpenRequirements: () => void;
  onOpenOrders: () => void;
  onOpenLegalPage?: (path: string) => void;
  onOpenVideo?: () => void;
}

function SocialGlyph({ id }: { id: SocialLink['id'] }) {
  const cls = 'w-4 h-4 text-[var(--pl-ink)]';
  if (id === 'telegram') return <Send className={cls} aria-hidden="true" />;
  if (id === 'instagram') return <Instagram className={cls} aria-hidden="true" />;
  if (id === 'youtube') return <Youtube className={cls} aria-hidden="true" />;
  // Clean geometric TikTok-inspired note glyph
  return (
    <svg viewBox="0 0 24 24" fill="none" className={cls} aria-hidden="true">
      <path
        d="M14 4v10.2a3.8 3.8 0 1 1-3-3.71"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M14 4c.4 2.6 2.2 4.4 5 4.8"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Footer({
  ordersCount,
  onNavigate,
  onOpenRequirements,
  onOpenOrders,
  onOpenLegalPage,
  onOpenVideo,
}: FooterProps) {
  return (
    <footer
      id="contacts"
      className="scroll-mt-20 bg-[var(--pl-bg-footer)] border-t border-[var(--pl-line)] pt-14 lg:pt-18 pb-8 transition-colors duration-300"
    >
      <div className="max-w-[1440px] mx-auto px-5 sm:px-8 flex flex-col gap-12">
        {/* Top row: Brand & Hotline spotlight card */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-between gap-5">
            <div className="flex flex-col gap-4">
              <a
                href="#top"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('top');
                }}
                className="w-fit transition-opacity duration-200 hover:opacity-85"
                aria-label="PRESSLAB — на початок"
              >
                <BrandLogo showTagline />
              </a>
              <p className="text-sm text-[var(--pl-ink-soft)] max-w-sm leading-relaxed">
                Студія DTF-друку на футболках і худі. Перевіряємо кожен файл до запуску, щоб принт тримався роками й не тріскався.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <ShimmerButton
                variant="primary"
                size="md"
                onClick={() => onNavigate('constructor')}
              >
                Створити принт
              </ShimmerButton>
              <ShimmerButton
                variant="secondary"
                size="md"
                onClick={onOpenOrders}
              >
                Замовити / заявки ({ordersCount})
              </ShimmerButton>
            </div>
          </div>

          <div className="lg:col-span-7">
            <SpotlightCard
              tilt={false}
              className="rounded-3xl p-6 sm:p-7 h-full"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 h-full">
                <div className="flex flex-col gap-2">
                  <p className="text-xs font-medium text-[var(--pl-ink-muted)] flex items-center gap-2">
                    <Phone className="w-3.5 h-3.5 text-[var(--pl-ink)]" aria-hidden="true" />
                    <span>Гаряча лінія · {BRAND_CONTACTS.hotlineNote}</span>
                  </p>
                  <a
                    href={BRAND_CONTACTS.hotlineHref}
                    className="text-2xl sm:text-3xl lg:text-[34px] font-mono font-bold tracking-[-0.02em] text-[var(--pl-ink)] hover:opacity-80 transition-opacity tabular-nums"
                  >
                    {BRAND_CONTACTS.hotlineDisplay}
                  </a>
                  <p className="text-xs text-[var(--pl-ink-soft)]">
                    {BRAND_CONTACTS.hoursFull}
                  </p>
                </div>

                <div className="flex flex-col gap-2 shrink-0 sm:items-end">
                  <a
                    href={BRAND_CONTACTS.hotlineHref}
                    className="pl-btn-base pl-btn-bevel-primary px-5 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Подзвонити зараз</span>
                  </a>
                  <a
                    href={BRAND_CONTACTS.emailHref}
                    className="text-xs text-[var(--pl-ink-muted)] hover:text-[var(--pl-ink)] transition-colors inline-flex items-center gap-1.5"
                  >
                    <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{BRAND_CONTACTS.email}</span>
                  </a>
                </div>
              </div>
            </SpotlightCard>
          </div>
        </div>

        {/* Middle row: Navigation, Contacts, Socials */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-6 pt-10 border-t border-[var(--pl-line-soft)]">
          {/* Navigation column */}
          <div className="lg:col-span-3 flex flex-col gap-3.5">
            <h3 className="text-xs font-semibold tracking-[0.04em] text-[var(--pl-ink)]">
              Розділи
            </h3>
            <ul className="flex flex-col gap-2.5 text-sm text-[var(--pl-ink-muted)]">
              <li>
                <a
                  href="#constructor"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('constructor');
                  }}
                  className="hover:text-[var(--pl-ink)] transition-colors"
                >
                  Конструктор принтів
                </a>
              </li>
              <li>
                <a
                  href="#specs"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('specs');
                  }}
                  className="hover:text-[var(--pl-ink)] transition-colors"
                >
                  Характеристики й ціни
                </a>
              </li>
              <li>
                <a
                  href="#tech"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('tech');
                  }}
                  className="hover:text-[var(--pl-ink)] transition-colors"
                >
                  Як усе працює
                </a>
              </li>
              {onOpenVideo && (
                <li>
                  <a
                    href="#showcase"
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate('showcase');
                    }}
                    className="hover:text-[var(--pl-ink)] transition-colors"
                  >
                    Відеоогляд платформи
                  </a>
                </li>
              )}
              <li>
                <button
                  type="button"
                  onClick={onOpenRequirements}
                  className="hover:text-[var(--pl-ink)] transition-colors cursor-pointer"
                >
                  Вимоги до зображення
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenOrders}
                  className="hover:text-[var(--pl-ink)] transition-colors cursor-pointer"
                >
                  Мої замовлення ({ordersCount})
                </button>
              </li>
            </ul>
          </div>

          {/* Contacts column */}
          <div className="lg:col-span-4 flex flex-col gap-3.5">
            <h3 className="text-xs font-semibold tracking-[0.04em] text-[var(--pl-ink)]">
              Контакти студії
            </h3>
            <ul className="flex flex-col gap-3 text-sm text-[var(--pl-ink-soft)]">
              <li className="flex items-start gap-2.5">
                <Phone className="w-4 h-4 text-[var(--pl-ink-muted)] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="flex flex-col gap-0.5">
                  <a
                    href={BRAND_CONTACTS.phoneHref}
                    className="hover:text-[var(--pl-ink)] transition-colors font-mono tabular-nums"
                  >
                    {BRAND_CONTACTS.phoneDisplay}
                  </a>
                  <span className="text-xs text-[var(--pl-ink-muted)]">
                    Робочий номер майстерні
                  </span>
                </div>
              </li>
              <li className="flex items-start gap-2.5">
                <Mail className="w-4 h-4 text-[var(--pl-ink-muted)] shrink-0 mt-0.5" aria-hidden="true" />
                <a
                  href={BRAND_CONTACTS.emailHref}
                  className="hover:text-[var(--pl-ink)] transition-colors"
                >
                  {BRAND_CONTACTS.email}
                </a>
              </li>
              <li className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[var(--pl-ink-muted)] shrink-0 mt-0.5" aria-hidden="true" />
                <span>{BRAND_CONTACTS.address}</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-[var(--pl-ink-muted)] shrink-0 mt-0.5" aria-hidden="true" />
                <span className="text-xs sm:text-sm text-[var(--pl-ink-muted)]">
                  {BRAND_CONTACTS.hoursFull}
                </span>
              </li>
            </ul>
          </div>

          {/* Social networks column */}
          <div className="sm:col-span-2 lg:col-span-5 flex flex-col gap-3.5">
            <h3 className="text-xs font-semibold tracking-[0.04em] text-[var(--pl-ink)]">
              Ми в соцмережах
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {SOCIAL_LINKS.map((social) => (
                <a
                  key={social.id}
                  href={social.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group rounded-2xl p-3.5 bg-[var(--pl-bg-elevated)] border border-[var(--pl-line)] hover:border-[var(--pl-line-strong)] transition-colors duration-200 flex items-start justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-[var(--pl-chip-bg)] border border-[var(--pl-line)] group-hover:bg-[var(--pl-chip-hover-bg)] flex items-center justify-center shrink-0 transition-colors">
                      <SocialGlyph id={social.id} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--pl-ink)] leading-tight">
                        {social.label}
                      </p>
                      <p className="text-xs font-mono text-[var(--pl-ink-soft)] truncate mt-0.5">
                        {social.handle}
                      </p>
                      <p className="text-[11px] text-[var(--pl-ink-muted)] mt-0.5">
                        {social.note}
                      </p>
                    </div>
                  </div>
                  <ArrowUpRight
                    className="w-4 h-4 text-[var(--pl-ink-muted)] group-hover:text-[var(--pl-ink)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0"
                    aria-hidden="true"
                  />
                </a>
              ))}
            </div>
          </div>
        </div>

        {/* Bottom legal bar */}
        <div className="pt-6 border-t border-[var(--pl-line-soft)] flex flex-col gap-4 text-xs text-[var(--pl-ink-muted)]">
          <nav
            aria-label="Юридична інформація та правила"
            className="flex flex-wrap items-center gap-x-5 gap-y-2"
          >
            {(
              [
                { href: '/shipping-payment', label: 'Доставка й оплата' },
                { href: '/terms', label: 'Умови замовлення та друку' },
                { href: '/returns', label: 'Обмін і повернення' },
                { href: '/privacy', label: 'Політика конфіденційності' },
              ] as const
            ).map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={(e) => {
                  if (onOpenLegalPage) {
                    e.preventDefault();
                    onOpenLegalPage(item.href);
                  }
                }}
                className="hover:text-[var(--pl-ink)] transition-colors whitespace-nowrap"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <p>
              © {BRAND_CONTACTS.copyrightYear} {BRAND_CONTACTS.brandName}. Усі права захищено.
            </p>
            <div className="flex items-center gap-5">
              <span>Демо-контакти для ознайомлення</span>
              <button
                type="button"
                onClick={() => onNavigate('top')}
                className="inline-flex items-center gap-1.5 text-[var(--pl-ink-soft)] hover:text-[var(--pl-ink)] transition-colors cursor-pointer"
              >
                <span>Вгору</span>
                <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
