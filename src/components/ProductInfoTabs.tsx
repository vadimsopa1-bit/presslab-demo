import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  MapPin,
  Package,
  Truck,
} from 'lucide-react';
import {
  GARMENT_TYPES,
  getSizeChartForGarment,
  type GarmentTypeId,
} from '../config/workshopConfig';
import {
  CARE_TIPS,
  DESCRIPTION_USE_CASES,
  GARMENT_OPTIONS,
  GILDAN_MODEL_NAME,
  PRINT_FORMAT_SIZES,
  PRODUCT_SPEC_ROWS,
  TECHNICAL_FORMAT_RULES,
  TECHNICAL_REQUIREMENT_BULLETS,
  type ProductInfoTabId,
} from '../data/productSpecsData';
import { SlidingTabs, type SlidingTabOption } from './ui/MotionPrimitives';
import { formatUah } from '../utils/pricing';
import { calculateRunPriceUah } from '../utils/canvasMath';

export interface ProductInfoTabsProps {
  onOpenConfigurator: () => void;
}

const INFO_TAB_OPTIONS: SlidingTabOption<ProductInfoTabId>[] = [
  { id: 'specs', label: 'Характеристики' },
  { id: 'pricing', label: 'Ціна' },
  { id: 'description', label: 'Опис' },
  { id: 'requirements', label: 'Вимоги до макетів' },
  { id: 'options', label: 'Опції' },
  { id: 'sizes', label: 'Розміри' },
];

export function ProductInfoTabs({ onOpenConfigurator }: ProductInfoTabsProps) {
  const [activeTab, setActiveTab] = useState<ProductInfoTabId>('specs');
  const [sizeGarment, setSizeGarment] = useState<GarmentTypeId>('tshirt');
  const tabBarRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const scroller = tabBarRef.current;
    if (!scroller) return;
    const activeBtn = scroller.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    if (!activeBtn) return;
    const targetLeft = activeBtn.offsetLeft - scroller.clientWidth / 2 + activeBtn.offsetWidth / 2;
    scroller.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
  }, [activeTab]);

  const sizeRows = getSizeChartForGarment(sizeGarment);
  const sizeSpec = GARMENT_TYPES.find((g) => g.id === sizeGarment) ?? GARMENT_TYPES[0];

  const priceMatrix = [
    {
      garment: 'Футболка',
      model: GILDAN_MODEL_NAME,
      one1: calculateRunPriceUah({ quantity: 1, widthMm: 210, heightMm: 297, view: 'tshirt', printCount: 1 }),
      two1: calculateRunPriceUah({ quantity: 1, widthMm: 210, heightMm: 297, view: 'tshirt', printCount: 2 }),
      one5: calculateRunPriceUah({ quantity: 5, widthMm: 210, heightMm: 297, view: 'tshirt', printCount: 1 }),
      two5: calculateRunPriceUah({ quantity: 5, widthMm: 210, heightMm: 297, view: 'tshirt', printCount: 2 }),
      one20: calculateRunPriceUah({ quantity: 20, widthMm: 210, heightMm: 297, view: 'tshirt', printCount: 1 }),
      two20: calculateRunPriceUah({ quantity: 20, widthMm: 210, heightMm: 297, view: 'tshirt', printCount: 2 }),
    },
    {
      garment: 'Лонгслів',
      model: 'Unisex Heavy Cotton · 240 г/м²',
      one1: calculateRunPriceUah({ quantity: 1, widthMm: 210, heightMm: 297, view: 'longsleeve', printCount: 1 }),
      two1: calculateRunPriceUah({ quantity: 1, widthMm: 210, heightMm: 297, view: 'longsleeve', printCount: 2 }),
      one5: calculateRunPriceUah({ quantity: 5, widthMm: 210, heightMm: 297, view: 'longsleeve', printCount: 1 }),
      two5: calculateRunPriceUah({ quantity: 5, widthMm: 210, heightMm: 297, view: 'longsleeve', printCount: 2 }),
      one20: calculateRunPriceUah({ quantity: 20, widthMm: 210, heightMm: 297, view: 'longsleeve', printCount: 1 }),
      two20: calculateRunPriceUah({ quantity: 20, widthMm: 210, heightMm: 297, view: 'longsleeve', printCount: 2 }),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      {/* Scrollable pill tab bar matching reference screenshot */}
      <div ref={tabBarRef} className="overflow-x-auto pb-1 -mx-1 px-1">
        <SlidingTabs
          options={INFO_TAB_OPTIONS}
          value={activeTab}
          onChange={setActiveTab}
          ariaLabel="Детальна інформація про друк та футболки"
          className="w-max"
        />
      </div>

      {/* Main section title */}
      <div className="flex flex-col gap-1">
        <h2
          className="text-2xl lg:text-3xl font-bold tracking-[-0.025em] text-[var(--pl-ink)]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {activeTab === 'specs' && 'Характеристики друку на футболках'}
          {activeTab === 'pricing' && 'Ціна друку на футболках і лонгслівах'}
          {activeTab === 'description' && `Про футболку ${GILDAN_MODEL_NAME}`}
          {activeTab === 'requirements' && 'Вимоги до макетів для друку на футболках'}
          {activeTab === 'options' && 'Доступні опції та сервіс'}
          {activeTab === 'sizes' && `Розмірна сітка ${sizeSpec.genitivePlural}`}
        </h2>
        <p className="text-xs sm:text-sm text-[var(--pl-ink-muted)]">
          Основа футболки: {GILDAN_MODEL_NAME} · 100% ring-spun cotton · 183 г/м²
        </p>
      </div>

      {/* Clean minimalist card */}
      <div className="rounded-3xl border border-[var(--pl-line)] bg-[var(--pl-bg-elevated)] p-5 sm:p-8 lg:p-9 transition-colors duration-300">
        {activeTab === 'specs' && (
          <dl className="divide-y divide-[var(--pl-line-soft)]">
            {PRODUCT_SPEC_ROWS.map((row) => {
              const isDelivery = row.label === 'Доставка';
              return (
                <div
                  key={row.label}
                  className="py-3.5 first:pt-0 last:pb-0 grid grid-cols-1 sm:grid-cols-12 gap-1.5 sm:gap-6 items-start text-sm"
                >
                  <dt className="sm:col-span-4 lg:col-span-3 font-semibold text-[var(--pl-ink)]">
                    {row.label}:
                  </dt>
                  <dd className="sm:col-span-8 lg:col-span-9 text-[var(--pl-ink-soft)] leading-relaxed flex flex-col gap-1.5">
                    {!isDelivery && <span>{row.value}</span>}
                    {row.details && !isDelivery && (
                      <ul className="text-xs text-[var(--pl-ink-muted)] space-y-1 mt-0.5">
                        {row.details.map((d) => (
                          <li key={d} className="flex items-start gap-2">
                            <span className="mt-1.5 w-1 h-1 rounded-full bg-[var(--pl-ink-muted)] shrink-0" />
                            <span>{d}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {isDelivery && row.details && (
                      <ul className="space-y-2.5">
                        {row.details.map((d, i) => {
                          const Icon = i === 0 ? Package : i === 1 ? Truck : MapPin;
                          return (
                            <li key={d} className="flex items-center gap-2.5">
                              <Icon className="w-4 h-4 text-[var(--pl-ink-muted)] shrink-0" aria-hidden="true" />
                              <span>{d}</span>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
        )}

        {activeTab === 'pricing' && (
          <div className="flex flex-col gap-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-[var(--pl-line)] bg-[var(--pl-bg-layer)] p-5 flex flex-col gap-1.5">
                <span className="text-xs font-mono text-[var(--pl-ink-muted)]">
                  Футболка · 1 сторона
                </span>
                <p className="text-3xl font-bold font-mono tabular-nums text-[var(--pl-ink)]">
                  600 грн
                </p>
                <p className="text-xs text-[var(--pl-ink-soft)] leading-relaxed">
                  {GILDAN_MODEL_NAME} + повноколірний DTF-принт спереду або ззаду.
                </p>
              </div>
              <div className="rounded-2xl border border-[var(--pl-line-strong)] bg-[var(--pl-chip-bg)] p-5 flex flex-col gap-1.5">
                <span className="text-xs font-mono text-[var(--pl-ink-muted)]">
                  Футболка · 2 сторони (+100 грн)
                </span>
                <p className="text-3xl font-bold font-mono tabular-nums text-[var(--pl-ink)]">
                  700 грн
                </p>
                <p className="text-xs text-[var(--pl-ink-soft)] leading-relaxed">
                  {GILDAN_MODEL_NAME} + два принти одночасно (груди та спина).
                </p>
              </div>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-[var(--pl-line)]">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-[var(--pl-chip-bg)] border-b border-[var(--pl-line)] text-[11px] font-mono text-[var(--pl-ink-muted)]">
                    <th className="py-3 px-4">Виріб і нанесення</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">1 шт</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">5 шт (−9%)</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">20 шт (−18%)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--pl-line-soft)]">
                  {priceMatrix.flatMap((row) => [
                    <tr key={`${row.garment}-1`} className="text-[var(--pl-ink-soft)]">
                      <td className="py-3 px-4">
                        <p className="font-medium text-[var(--pl-ink)]">
                          {row.garment} · 1 принт
                        </p>
                        <p className="text-[11px] text-[var(--pl-ink-muted)]">{row.model}</p>
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-semibold text-[var(--pl-ink)] tabular-nums whitespace-nowrap">
                        {formatUah(row.one1.unitUah)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {formatUah(row.one5.unitUah)}/шт
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        {formatUah(row.one20.unitUah)}/шт
                      </td>
                    </tr>,
                    <tr key={`${row.garment}-2`} className="text-[var(--pl-ink-soft)]">
                      <td className="py-3 px-4">
                        <p className="font-medium text-[var(--pl-ink)]">
                          {row.garment} · 2 принти (перед + зад)
                        </p>
                        <p className="text-[11px] text-[var(--pl-ink-muted)]">{row.model}</p>
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-semibold text-[var(--pl-ink)] tabular-nums whitespace-nowrap">
                        {formatUah(row.two1.unitUah)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {formatUah(row.two5.unitUah)}/шт
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        {formatUah(row.two20.unitUah)}/шт
                      </td>
                    </tr>,
                  ])}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-xs text-[var(--pl-ink-muted)]">
                У ціну вже входить вартість самої футболки, підготовка та перевірка макета майстром.
              </p>
              <button
                type="button"
                onClick={onOpenConfigurator}
                className="pl-btn-base pl-btn-bevel-primary px-5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Перейти в конструктор
              </button>
            </div>
          </div>
        )}

        {activeTab === 'description' && (
          <div className="flex flex-col gap-7">
            <div className="max-w-3xl flex flex-col gap-3 text-sm sm:text-[15px] leading-relaxed text-[var(--pl-ink-soft)]">
              <p>
                <strong className="text-[var(--pl-ink)]">{GILDAN_MODEL_NAME}</strong> — одна з найпопулярніших базових
                футболок у світі для якісного мерчу та щоденного носіння. Завдяки щільності{' '}
                <strong className="text-[var(--pl-ink)]">183 г/м²</strong> (білі — 180 г/м²) вона відчутно щільніша за
                тонкі промо-футболки, але при цьому легша й комфортніша влітку, ніж важкі оверсайзи по 240 г/м².
              </p>
              <p>
                Тканина з бавовни кільцевого прядіння (<strong className="text-[var(--pl-ink)]">ring-spun</strong>) має
                гладке й рівне плетіння — саме тому DTF-фарба лягає максимально чітко, передаючи тонкі лінії, шрифти й
                градієнти без зернистості. Безшовний трубчастий крій не перекручує бічні шви після прання, а відривна
                етикетка (<strong className="text-[var(--pl-ink)]">tear-away</strong>) дозволяє легко переробити річ під
                власний бренд.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {DESCRIPTION_USE_CASES.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl border border-[var(--pl-line)] bg-[var(--pl-bg-layer)] p-5 flex flex-col gap-1.5"
                >
                  <h3 className="text-sm font-semibold text-[var(--pl-ink)]">{item.title}</h3>
                  <p className="text-xs sm:text-[13px] leading-relaxed text-[var(--pl-ink-soft)]">
                    {item.text}
                  </p>
                </div>
              ))}
            </div>

            <div className="pt-5 border-t border-[var(--pl-line-soft)] flex flex-col gap-2.5">
              <h3 className="text-sm font-semibold text-[var(--pl-ink)]">
                Як доглядати, щоб принт тримався 50+ прань
              </h3>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs sm:text-[13px] text-[var(--pl-ink-soft)]">
                {CARE_TIPS.map((tip) => (
                  <li key={tip} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[var(--pl-ink-muted)] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {activeTab === 'requirements' && (
          <div className="flex flex-col gap-6 text-sm leading-relaxed text-[var(--pl-ink-soft)]">
            <ul className="space-y-2.5">
              <li className="flex items-start gap-2.5">
                <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[var(--pl-ink)] shrink-0" />
                <span>{TECHNICAL_REQUIREMENT_BULLETS[0]}</span>
              </li>

              <li className="flex items-start gap-2.5">
                <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[var(--pl-ink)] shrink-0" />
                <div className="flex flex-col gap-1.5">
                  <span>Розміри макетів:</span>
                  <ul className="pl-3 space-y-1">
                    {PRINT_FORMAT_SIZES.map((fmt) => (
                      <li key={fmt.code} className="flex items-start gap-2">
                        <span className="mt-2 w-1.5 h-1.5 rounded-full border border-[var(--pl-ink-muted)] shrink-0" />
                        <span className="leading-snug">
                          {fmt.code} — <strong className="font-mono text-[var(--pl-ink)] whitespace-nowrap">{fmt.sizeMm}</strong>{' '}
                          <span className="text-xs text-[var(--pl-ink-muted)]">({fmt.hint})</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </li>

              {TECHNICAL_REQUIREMENT_BULLETS.slice(1).map((line) => (
                <li key={line} className="flex items-start gap-2.5">
                  <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[var(--pl-ink)] shrink-0" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>

            <div className="pt-5 border-t border-[var(--pl-line-soft)] flex flex-col gap-4">
              <h3 className="text-base font-bold text-[var(--pl-ink)]">
                Допустимі формати файлів:
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {TECHNICAL_FORMAT_RULES.map((rule) => (
                  <div
                    key={rule.format}
                    className="rounded-2xl border border-[var(--pl-line)] bg-[var(--pl-bg-layer)] p-4 flex flex-col gap-2"
                  >
                    <p className="text-sm font-semibold text-[var(--pl-ink)]">
                      Макети у форматі <span className="font-mono">{rule.format}</span>
                    </p>
                    <ul className="space-y-1.5 text-xs sm:text-[13px] text-[var(--pl-ink-soft)]">
                      {rule.notes.map((note) => (
                        <li key={note} className="flex items-start gap-2">
                          <span className="mt-1.5 w-1.5 h-1.5 rounded-full border border-[var(--pl-ink-muted)] shrink-0" />
                          <span>{note}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>

            <p className="pt-2 text-sm font-semibold text-[var(--pl-ink)]">
              Увага! Чим вища якість вихідного макета, тим вища чіткість та якість готового друку.
            </p>
          </div>
        )}

        {activeTab === 'options' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {GARMENT_OPTIONS.map((opt) => (
              <div
                key={opt.title}
                className="rounded-2xl border border-[var(--pl-line)] bg-[var(--pl-bg-layer)] p-5 flex flex-col gap-1.5"
              >
                <h3 className="text-sm font-semibold text-[var(--pl-ink)]">{opt.title}</h3>
                <p className="text-xs sm:text-[13px] leading-relaxed text-[var(--pl-ink-soft)]">
                  {opt.detail}
                </p>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'sizes' && (
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex p-0.5 rounded-xl bg-[var(--pl-chip-bg)] border border-[var(--pl-line)]">
                {GARMENT_TYPES.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setSizeGarment(g.id)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                      sizeGarment === g.id
                        ? 'bg-[var(--pl-ink)] text-[var(--pl-ink-inverse)]'
                        : 'text-[var(--pl-ink-muted)] hover:text-[var(--pl-ink)]'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
              <span className="text-xs font-mono text-[var(--pl-ink-muted)]">
                {sizeSpec.fabricNote}
              </span>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-[var(--pl-line)]">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-[var(--pl-chip-bg)] border-b border-[var(--pl-line)] text-[11px] font-mono text-[var(--pl-ink-muted)]">
                    <th className="py-3 px-4">Розмір</th>
                    <th className="py-3 px-3 text-center">Ширина (A), см</th>
                    <th className="py-3 px-3 text-center">Довжина (B), см</th>
                    <th className="py-3 px-3 text-center">{sizeSpec.sleeveMeasureLabel} (C), см</th>
                    <th className="py-3 px-4 text-right">Орієнтовний зріст</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--pl-line-soft)]">
                  {sizeRows.map((row) => (
                    <tr key={row.id} className="text-[var(--pl-ink-soft)]">
                      <td className="py-3 px-4 font-mono font-bold text-[var(--pl-ink)]">
                        {row.id}
                      </td>
                      <td className="py-3 px-3 text-center font-mono tabular-nums">{row.widthCm}</td>
                      <td className="py-3 px-3 text-center font-mono tabular-nums">{row.lengthCm}</td>
                      <td className="py-3 px-3 text-center font-mono tabular-nums">{row.shoulderSleeveCm}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        {row.heightRange}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="text-xs text-[var(--pl-ink-muted)]">
              Заміри виконано по готовому плоскому виробу (допуск ±1–2 см). Якщо хочеш більш вільну посадку — обирай на розмір більший.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
