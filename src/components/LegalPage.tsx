import { ArrowLeft } from 'lucide-react';
import {
  LEGAL_PAGES,
  type LegalPageContent,
} from '../data/legalPagesData';

export interface LegalPageProps {
  page: LegalPageContent;
  onNavigateHome: () => void;
  onNavigatePage: (path: string) => void;
}

export function LegalPage({
  page,
  onNavigateHome,
  onNavigatePage,
}: LegalPageProps) {
  return (
    <section className="py-12 lg:py-20 bg-[var(--pl-bg)]">
      <div className="max-w-4xl mx-auto px-5 sm:px-8 flex flex-col gap-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={onNavigateHome}
            className="inline-flex items-center gap-2 text-xs font-medium text-[var(--pl-ink-muted)] hover:text-[var(--pl-ink)] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>На головну</span>
          </button>
          <span className="text-xs font-mono text-[var(--pl-ink-muted)]">
            {page.updatedAt}
          </span>
        </div>

        <nav
          aria-label="Інформаційні сторінки"
          className="flex flex-wrap gap-2 pb-4 border-b border-[var(--pl-line-soft)]"
        >
          {LEGAL_PAGES.map((item) => {
            const active = item.slug === page.slug;
            return (
              <a
                key={item.slug}
                href={item.path}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigatePage(item.path);
                }}
                aria-current={active ? 'page' : undefined}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[var(--pl-ink)] text-[var(--pl-bg)]'
                    : 'text-[var(--pl-ink-muted)] hover:text-[var(--pl-ink)] bg-[var(--pl-bg-elevated)] border border-[var(--pl-line)]'
                }`}
              >
                {item.navLabel}
              </a>
            );
          })}
        </nav>

        <header className="flex flex-col gap-2">
          <h1
            className="text-3xl lg:text-4xl font-bold tracking-[-0.025em] text-[var(--pl-ink)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {page.title}
          </h1>
          <p className="text-sm sm:text-base text-[var(--pl-ink-muted)] leading-relaxed">
            {page.subtitle}
          </p>
        </header>

        <div className="flex flex-col gap-6">
          {page.sections.map((section) => (
            <article
              key={section.heading}
              className="rounded-2xl border border-[var(--pl-line)] bg-[var(--pl-bg-elevated)] p-6 flex flex-col gap-3"
            >
              <h2
                className="text-lg font-semibold text-[var(--pl-ink)]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {section.heading}
              </h2>
              {section.paragraphs.map((paragraph, idx) => (
                <p
                  key={idx}
                  className="text-sm text-[var(--pl-ink-soft)] leading-relaxed"
                >
                  {paragraph}
                </p>
              ))}
              {section.bullets && section.bullets.length > 0 && (
                <ul className="flex flex-col gap-2 pt-1 text-sm text-[var(--pl-ink-soft)] leading-relaxed list-disc pl-5">
                  {section.bullets.map((bullet, idx) => (
                    <li key={idx}>{bullet}</li>
                  ))}
                </ul>
              )}
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
