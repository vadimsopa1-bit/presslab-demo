import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, X } from 'lucide-react';
import type {
  FilmType,
  OrderCustomerErrors,
  OrderRecord,
  OrderSubmissionPayload,
  PrintBriefPayload,
  UrgencyTier,
} from '../types/presslab';
import {
  buildOrderSubmissionPayload,
  generateIdempotencyKey,
  payloadToOrderRecord,
  submitOrderRequest,
  validateOrderCustomer,
} from '../utils/orderApi';
import { formatUah } from '../utils/pricing';
import { BorderBeam, ShimmerButton } from './ui/MotionPrimitives';

interface QuoteModalProps {
  isOpen: boolean;
  onClose: () => void;
  brief: PrintBriefPayload | null;
  meters: number;
  itemsCount: number;
  filmType: FilmType;
  urgency: UrgencyTier;
  totalUah: number;
  orders: OrderRecord[];
  onSubmitOrder: (order: OrderRecord) => void;
}

function getOrderStatusLabel(ord: OrderRecord): string {
  if (ord.status === 'local-demo') return 'локальна чернетка';
  if (ord.serverStatus === 'TG_FAILED') return 'записано, очікує повторного сповіщення';
  return 'передано в обробку';
}

export function QuoteModal({
  isOpen,
  onClose,
  brief,
  meters,
  itemsCount,
  filmType,
  urgency,
  totalUah,
  orders,
  onSubmitOrder,
}: QuoteModalProps) {
  const [cityOrBrand, setCityOrBrand] = useState('');
  const [contactName, setContactName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [comment, setComment] = useState('');
  const [errors, setErrors] = useState<OrderCustomerErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [failedPayload, setFailedPayload] = useState<OrderSubmissionPayload | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedOrder, setSubmittedOrder] = useState<OrderRecord | null>(null);
  const [activeTab, setActiveTab] = useState<'form' | 'history'>('form');
  const idempotencyKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) return null;

  const displayItemsCount = brief ? brief.quantity : itemsCount;
  const displayTotalUah = brief ? brief.totalUah : totalUah;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const customer = {
      contactName,
      email,
      phone,
      deliveryOrCity: cityOrBrand,
      comment,
    };

    const validation = validateOrderCustomer(customer);
    if (Object.keys(validation).length > 0) {
      setErrors(validation);
      setSubmitError(null);
      setFailedPayload(null);
      return;
    }

    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = generateIdempotencyKey();
    }

    setErrors({});
    setSubmitError(null);
    setFailedPayload(null);
    setIsSubmitting(true);

    try {
      const payload = buildOrderSubmissionPayload({
        customer,
        brief,
        fallbackMeters: meters,
        fallbackItemsCount: itemsCount,
        fallbackFilmType: filmType,
        fallbackUrgency: urgency,
        fallbackTotalUah: totalUah,
        idempotencyKey: idempotencyKeyRef.current,
      });

      const result = await submitOrderRequest(payload, {
        artworkFiles: brief?.artworkFiles,
        mockupFiles: brief?.mockupFiles,
      });

      if (!result.ok) {
        if (result.fieldErrors) setErrors(result.fieldErrors);
        setSubmitError(result.error);
        setFailedPayload(payload);
        // On 4xx validation error, reset idempotency key so edited data generates a new key
        if (result.statusCode && result.statusCode >= 400 && result.statusCode < 500 && result.statusCode !== 409) {
          idempotencyKeyRef.current = null;
        }
        return;
      }

      idempotencyKeyRef.current = null;
      setFailedPayload(null);
      onSubmitOrder(result.order);
      setSubmittedOrder(result.order);
      setCityOrBrand('');
      setContactName('');
      setEmail('');
      setPhone('');
      setComment('');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveLocalDraft = () => {
    if (!failedPayload || isSubmitting) return;
    const localOrder = payloadToOrderRecord(failedPayload, {
      status: 'local-demo',
      source: 'local-demo',
    });
    onSubmitOrder(localOrder);
    setSubmittedOrder(localOrder);
    setFailedPayload(null);
    setSubmitError(null);
    idempotencyKeyRef.current = null;
  };

  const resetAndClose = () => {
    if (isSubmitting) return;
    setSubmittedOrder(null);
    setErrors({});
    setSubmitError(null);
    setFailedPayload(null);
    idempotencyKeyRef.current = null;
    setActiveTab('form');
    onClose();
  };

  return (
    <div
      onClick={resetAndClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/74 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quote-modal-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative shell-modal-enter pl-volumetric-slab w-full max-w-xl bg-gradient-to-b from-[#13161C]/98 to-[#08090C]/98 border border-[rgba(245,245,247,0.24)] text-[#F5F5F7] rounded-3xl overflow-hidden max-h-[90vh] flex flex-col"
      >
        <BorderBeam durationSec={8} sizePct={24} opacity={0.72} />

        <div className="flex items-center justify-between gap-4 px-6 py-4 pl-rule-b">
          <div>
            <h2
              id="quote-modal-title"
              className="text-lg font-bold text-[#F5F5F7]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Оформити замовлення
            </h2>
            <p className="text-xs text-[#8A8E96] mt-0.5 font-mono tabular-nums">
              {brief
                ? `${brief.garmentLabel} · ${brief.blankColorLabel} · ${brief.size} · ${brief.sidesLabel} · ${displayItemsCount} шт · ${formatUah(displayTotalUah)}`
                : `${displayItemsCount} шт · ${formatUah(displayTotalUah)}`}
            </p>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            disabled={isSubmitting}
            aria-label="Закрити вікно"
            className="pl-btn-base pl-btn-bevel-secondary p-2 rounded-lg text-[#C2C5CB] hover:text-[#F5F5F7] disabled:opacity-40"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex gap-4 px-6 pt-3 pl-rule-b">
          <button
            type="button"
            onClick={() => setActiveTab('form')}
            className={`pb-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'form'
                ? 'border-[#F5F5F7] text-[#F5F5F7]'
                : 'border-transparent text-[#8A8E96] hover:text-[#F5F5F7]'
            }`}
          >
            Нове замовлення
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`pb-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'history'
                ? 'border-[#F5F5F7] text-[#F5F5F7]'
                : 'border-transparent text-[#8A8E96] hover:text-[#F5F5F7]'
            }`}
          >
            Мої замовлення ({orders.length})
          </button>
        </div>

        <div className="p-6 overflow-y-auto">
          {activeTab === 'history' ? (
            orders.length === 0 ? (
              <div className="py-10 text-center text-sm text-[#8A8E96]">
                Поки немає замовлень.
              </div>
            ) : (
              <div className="flex flex-col divide-y divide-[rgba(245,245,247,0.1)]">
                {orders.map((ord) => (
                  <div key={ord.id} className="py-3 flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-sm font-semibold text-[#F5F5F7]">
                        {ord.id} · {ord.contactName}
                      </span>
                      <span className="text-xs font-mono font-semibold tabular-nums text-[#C2C5CB]">
                        {formatUah(ord.totalUah)}
                      </span>
                    </div>
                    <p className="text-xs text-[#8A8E96]">
                      {ord.garment
                        ? `${ord.garment.label} · ${ord.garment.blankColorLabel} · ${ord.garment.size} · ${ord.itemsCount} шт`
                        : `${ord.email} · ${ord.itemsCount} шт`}
                    </p>
                    <p className="text-[11px] font-mono text-[#5D6169]">
                      {ord.createdAt} · {getOrderStatusLabel(ord)}
                    </p>
                  </div>
                ))}
              </div>
            )
          ) : submittedOrder ? (
            <div className="py-6 flex flex-col items-center text-center gap-4">
              <CheckCircle2 className="w-12 h-12 text-[#F5F5F7]" aria-hidden="true" />
              <div>
                <h3 className="text-xl font-bold text-[#F5F5F7]">
                  {submittedOrder.status === 'local-demo'
                    ? `Чернетку ${submittedOrder.id} збережено локально`
                    : `Замовлення ${submittedOrder.id} прийнято`}
                </h3>
                <p className="text-sm text-[#C2C5CB] mt-2 max-w-md">
                  {submittedOrder.status === 'local-demo' ? (
                    'Заявка збережена лише у цьому браузері та не відправлена на сервер.'
                  ) : submittedOrder.serverStatus === 'TG_FAILED' ? (
                    <>
                      Дякуємо, <span className="font-semibold text-[#F5F5F7]">{submittedOrder.contactName}</span>. Замовлення зафіксоване в системі, менеджер зв’яжеться з вами найближчим часом.
                    </>
                  ) : (
                    <>
                      Дякуємо, <span className="font-semibold text-[#F5F5F7]">{submittedOrder.contactName}</span>. Замовлення передано в роботу.
                    </>
                  )}
                </p>
              </div>
              <div className="w-full bg-[#060708]/75 border border-[rgba(245,245,247,0.14)] rounded-xl p-4 text-left text-xs font-mono tabular-nums flex flex-col gap-1.5 text-[#C2C5CB] shadow-[inset_0_1px_4px_rgba(0,0,0,0.7)]">
                {submittedOrder.garment && (
                  <div className="flex justify-between gap-2">
                    <span>Виріб:</span>
                    <span className="text-right">
                      {submittedOrder.garment.label} · {submittedOrder.garment.blankColorLabel} · {submittedOrder.garment.size}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Тираж:</span>
                  <span>{submittedOrder.itemsCount} шт</span>
                </div>
                <div className="flex justify-between font-semibold text-[#F5F5F7]">
                  <span>Сума:</span>
                  <span>{formatUah(submittedOrder.totalUah)}</span>
                </div>
              </div>
              <ShimmerButton variant="primary" size="lg" onClick={resetAndClose}>
                Готово
              </ShimmerButton>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
              {!brief && !submitError && (
                <div className="flex items-start gap-2 rounded-xl border border-[rgba(245,245,247,0.2)] bg-[rgba(245,245,247,0.04)] px-3.5 py-2.5 text-xs text-[#C2C5CB]">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#F5F5F7]" aria-hidden="true" />
                  <span>Для відправки на сервер спочатку додайте хоча б один макет у конструкторі та натисніть «Оформити замовлення».</span>
                </div>
              )}

              {submitError && (
                <div
                  role="alert"
                  className="flex flex-col gap-2.5 rounded-xl border border-[rgba(245,245,247,0.35)] bg-[rgba(245,245,247,0.08)] px-3.5 py-3 text-xs text-[#F5F5F7]"
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{submitError}</span>
                  </div>
                  {failedPayload && (
                    <div className="flex items-center justify-end">
                      <button
                        type="button"
                        onClick={handleSaveLocalDraft}
                        className="text-[11px] font-semibold underline underline-offset-4 text-[#C2C5CB] hover:text-[#F5F5F7] cursor-pointer"
                      >
                        Зберегти чернетку локально
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#F5F5F7]">Ім’я *</span>
                  <input
                    type="text"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    disabled={isSubmitting}
                    autoComplete="name"
                    placeholder="Як до вас звертатись"
                    className={`px-3.5 py-2.5 text-sm bg-[#060708] border rounded-xl text-[#F5F5F7] placeholder:text-[#5D6169] shadow-[inset_0_2px_6px_rgba(0,0,0,0.7)] disabled:opacity-50 ${
                      errors.contactName
                        ? 'border-[#F5F5F7]'
                        : 'border-[rgba(245,245,247,0.18)]'
                    }`}
                  />
                  {errors.contactName && (
                    <span className="text-xs text-[#C2C5CB]">{errors.contactName}</span>
                  )}
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#F5F5F7]">Місто / доставка</span>
                  <input
                    type="text"
                    value={cityOrBrand}
                    onChange={(e) => setCityOrBrand(e.target.value)}
                    disabled={isSubmitting}
                    placeholder="Київ, НП №..."
                    className="px-3.5 py-2.5 text-sm bg-[#060708] border border-[rgba(245,245,247,0.18)] rounded-xl text-[#F5F5F7] placeholder:text-[#5D6169] shadow-[inset_0_2px_6px_rgba(0,0,0,0.7)] disabled:opacity-50"
                  />
                  {errors.deliveryOrCity && (
                    <span className="text-xs text-[#C2C5CB]">{errors.deliveryOrCity}</span>
                  )}
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#F5F5F7]">Email *</span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={isSubmitting}
                    autoComplete="email"
                    placeholder="name@mail.com"
                    className={`px-3.5 py-2.5 text-sm bg-[#060708] border rounded-xl text-[#F5F5F7] placeholder:text-[#5D6169] shadow-[inset_0_2px_6px_rgba(0,0,0,0.7)] disabled:opacity-50 ${
                      errors.email
                        ? 'border-[#F5F5F7]'
                        : 'border-[rgba(245,245,247,0.18)]'
                    }`}
                  />
                  {errors.email && (
                    <span className="text-xs text-[#C2C5CB]">{errors.email}</span>
                  )}
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#F5F5F7]">Телефон *</span>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    disabled={isSubmitting}
                    autoComplete="tel"
                    placeholder="+380 67 000 00 00"
                    className={`px-3.5 py-2.5 text-sm bg-[#060708] border rounded-xl text-[#F5F5F7] placeholder:text-[#5D6169] shadow-[inset_0_2px_6px_rgba(0,0,0,0.7)] disabled:opacity-50 ${
                      errors.phone
                        ? 'border-[#F5F5F7]'
                        : 'border-[rgba(245,245,247,0.18)]'
                    }`}
                  />
                  {errors.phone && (
                    <span className="text-xs text-[#C2C5CB]">{errors.phone}</span>
                  )}
                </label>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#F5F5F7]">Коментар</span>
                <textarea
                  rows={2}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  disabled={isSubmitting}
                  placeholder="Розмір одягу або побажання"
                  className="px-3.5 py-2.5 text-sm bg-[#060708] border border-[rgba(245,245,247,0.18)] rounded-xl text-[#F5F5F7] placeholder:text-[#5D6169] shadow-[inset_0_2px_6px_rgba(0,0,0,0.7)] disabled:opacity-50"
                />
                {errors.comment && (
                  <span className="text-xs text-[#C2C5CB]">{errors.comment}</span>
                )}
              </label>

              <div className="bg-[#060708]/75 border border-[rgba(245,245,247,0.12)] rounded-xl px-4 py-3 text-xs text-[#C2C5CB] flex flex-wrap justify-between gap-2 shadow-[inset_0_1px_3px_rgba(0,0,0,0.7)]">
                <span>
                  {brief
                    ? `${brief.garmentLabel} · ${brief.size} · ${brief.sidesLabel} · ${displayItemsCount} шт`
                    : `${displayItemsCount} шт`}
                </span>
                <span className="font-mono tabular-nums font-semibold text-[#F5F5F7]">
                  {formatUah(displayTotalUah)}
                </span>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={resetAndClose}
                  disabled={isSubmitting}
                  className="px-4 py-2 text-xs font-medium text-[#C2C5CB] hover:text-[#F5F5F7] rounded-md cursor-pointer disabled:opacity-40"
                >
                  Скасувати
                </button>
                <ShimmerButton
                  type="submit"
                  variant="primary"
                  size="md"
                  disabled={isSubmitting}
                  className="px-6 disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      <span>Відправляємо…</span>
                    </>
                  ) : (
                    'Підтвердити замовлення'
                  )}
                </ShimmerButton>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
