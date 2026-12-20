import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, CheckCircle2, Copy, Loader2, X } from 'lucide-react';
import { BRAND_CONTACTS } from '../config/contactConfig';
import {
  DELIVERY_METHOD_OPTIONS,
  DEMO_PAYMENT_DETAILS,
  PAYMENT_METHOD_OPTIONS,
  formatDeliverySummary,
  getPaymentMethodLabel,
} from '../config/orderOptions';
import type {
  DeliveryMethod,
  FilmType,
  OrderCustomerErrors,
  OrderRecord,
  OrderSubmissionPayload,
  PaymentMethod,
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

type CarrierGroup = 'np' | 'ukrposhta' | 'pickup';
type NpSubtype = 'np_branch' | 'np_locker' | 'np_courier';

function getOrderStatusLabel(ord: OrderRecord): string {
  if (ord.status === 'local-demo') return 'локальна чернетка';
  if (ord.serverStatus === 'TG_FAILED') return 'записано, очікує повторного сповіщення';
  return 'передано в обробку';
}

function getNextStepCopy(order: OrderRecord): string {
  if (order.status === 'local-demo') {
    return 'Заявка збережена лише у цьому браузері та не відправлена на сервер.';
  }
  return 'Оператор зв’яжеться з вами для підтвердження замовлення, умов оплати та орієнтовної дати відправки.';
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
  const [contactName, setContactName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('np_branch');
  const [deliveryCity, setDeliveryCity] = useState('');
  const [deliveryBranch, setDeliveryBranch] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [paymentMethod] = useState<PaymentMethod>('full');
  const [copiedField, setCopiedField] = useState<'iban' | 'recipient' | 'purpose' | null>(null);
  const [comment, setComment] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);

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

  const handleCopy = async (field: 'iban' | 'recipient' | 'purpose', value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      window.setTimeout(() => {
        setCopiedField((prev) => (prev === field ? null : prev));
      }, 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  const renderBankDetails = (amountUah: number) => (
    <div className="w-full rounded-xl bg-[#060708]/85 border border-[rgba(245,245,247,0.16)] p-3.5 text-left text-xs flex flex-col gap-2.5 shadow-[inset_0_1px_4px_rgba(0,0,0,0.7)]">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] text-[#8A8E96]">Отримувач (ПІБ)</p>
          <p className="text-xs font-medium text-[#F5F5F7] break-words">
            {DEMO_PAYMENT_DETAILS.recipientName}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleCopy('recipient', DEMO_PAYMENT_DETAILS.recipientName)}
          className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[rgba(245,245,247,0.18)] text-[11px] text-[#C2C5CB] hover:text-[#F5F5F7] cursor-pointer"
          aria-label="Скопіювати ПІБ отримувача"
        >
          {copiedField === 'recipient' ? (
            <Check className="w-3 h-3" aria-hidden="true" />
          ) : (
            <Copy className="w-3 h-3" aria-hidden="true" />
          )}
        </button>
      </div>

      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] text-[#8A8E96]">IBAN</p>
          <p className="text-xs font-mono tabular-nums font-semibold text-[#F5F5F7] break-all">
            {DEMO_PAYMENT_DETAILS.iban}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleCopy('iban', DEMO_PAYMENT_DETAILS.iban)}
          className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[rgba(245,245,247,0.18)] text-[11px] text-[#C2C5CB] hover:text-[#F5F5F7] cursor-pointer"
          aria-label="Скопіювати IBAN"
        >
          {copiedField === 'iban' ? (
            <Check className="w-3 h-3" aria-hidden="true" />
          ) : (
            <Copy className="w-3 h-3" aria-hidden="true" />
          )}
        </button>
      </div>

      <div className="flex items-start justify-between gap-2 pt-2 border-t border-[rgba(245,245,247,0.1)]">
        <div className="min-w-0">
          <p className="text-[11px] text-[#C2C5CB]">Призначення платежу (обов’язково)</p>
          <p className="text-xs font-semibold text-[#F5F5F7]">
            {DEMO_PAYMENT_DETAILS.paymentPurpose}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleCopy('purpose', DEMO_PAYMENT_DETAILS.paymentPurpose)}
          className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[rgba(245,245,247,0.18)] text-[11px] text-[#C2C5CB] hover:text-[#F5F5F7] cursor-pointer"
          aria-label="Скопіювати призначення платежу"
        >
          {copiedField === 'purpose' ? (
            <Check className="w-3 h-3" aria-hidden="true" />
          ) : (
            <Copy className="w-3 h-3" aria-hidden="true" />
          )}
        </button>
      </div>

      <div className="flex items-center justify-between gap-2 pt-2 border-t border-[rgba(245,245,247,0.1)]">
        <span className="text-[11px] text-[#8A8E96]">До сплати (повна передоплата)</span>
        <span className="text-xs font-mono tabular-nums font-semibold text-[#F5F5F7]">
          {formatUah(amountUah)}
        </span>
      </div>

      <p className="text-[11px] text-[#8A8E96] leading-snug">
        {DEMO_PAYMENT_DETAILS.demoNotice}
      </p>
    </div>
  );

  const activeCarrier: CarrierGroup =
    deliveryMethod === 'pickup'
      ? 'pickup'
      : deliveryMethod === 'ukrposhta'
        ? 'ukrposhta'
        : 'np';

  const handleCarrierSelect = (carrier: CarrierGroup) => {
    if (carrier === 'np') {
      if (activeCarrier !== 'np') setDeliveryMethod('np_branch');
    } else {
      setDeliveryMethod(carrier);
    }
    setErrors((prev) => ({
      ...prev,
      deliveryMethod: undefined,
      deliveryCity: undefined,
      deliveryBranch: undefined,
      deliveryAddress: undefined,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const deliveryDetails =
      deliveryMethod === 'pickup'
        ? {}
        : deliveryMethod === 'np_courier'
          ? { city: deliveryCity, address: deliveryAddress }
          : { city: deliveryCity, branchOrLocker: deliveryBranch };

    const customer = {
      contactName,
      email,
      phone,
      deliveryOrCity: formatDeliverySummary(deliveryMethod, deliveryDetails),
      comment,
      deliveryMethod,
      deliveryDetails,
      paymentMethod,
      termsAccepted,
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
        if (
          result.statusCode &&
          result.statusCode >= 400 &&
          result.statusCode < 500 &&
          result.statusCode !== 409
        ) {
          idempotencyKeyRef.current = null;
        }
        return;
      }

      idempotencyKeyRef.current = null;
      setFailedPayload(null);
      onSubmitOrder(result.order);
      setSubmittedOrder(result.order);
      setContactName('');
      setEmail('');
      setPhone('');
      setDeliveryCity('');
      setDeliveryBranch('');
      setDeliveryAddress('');
      setComment('');
      setTermsAccepted(false);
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

  const selectedDeliveryOption = DELIVERY_METHOD_OPTIONS.find((o) => o.id === deliveryMethod);

  const inputBase =
    'px-3.5 py-2.5 text-sm bg-[#060708] border rounded-xl text-[#F5F5F7] placeholder:text-[#5D6169] shadow-[inset_0_2px_6px_rgba(0,0,0,0.7)] disabled:opacity-50';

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
        className="relative shell-modal-enter pl-volumetric-slab w-full max-w-xl bg-gradient-to-b from-[#13161C]/98 to-[#08090C]/98 border border-[rgba(245,245,247,0.24)] text-[#F5F5F7] rounded-3xl overflow-hidden max-h-[92vh] flex flex-col"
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
                    {(ord.deliveryMethod || ord.paymentMethod) && (
                      <p className="text-[11px] text-[#8A8E96]">
                        {ord.deliveryMethod
                          ? formatDeliverySummary(ord.deliveryMethod, ord.deliveryDetails, ord.companyName)
                          : ord.companyName}
                        {ord.paymentMethod ? ` · ${getPaymentMethodLabel(ord.paymentMethod)}` : ''}
                      </p>
                    )}
                    <p className="text-[11px] font-mono text-[#5D6169]">
                      {ord.createdAt} · {getOrderStatusLabel(ord)}
                    </p>
                  </div>
                ))}
              </div>
            )
          ) : submittedOrder ? (
            <div className="py-5 flex flex-col items-center text-center gap-4">
              <CheckCircle2 className="w-12 h-12 text-[#F5F5F7]" aria-hidden="true" />
              <div>
                <h3 className="text-xl font-bold text-[#F5F5F7]">
                  {submittedOrder.status === 'local-demo'
                    ? `Чернетку ${submittedOrder.id} збережено локально`
                    : `Замовлення ${submittedOrder.id} прийнято`}
                </h3>
                <p className="text-sm text-[#C2C5CB] mt-2 max-w-md leading-relaxed">
                  {getNextStepCopy(submittedOrder)}
                </p>
              </div>
              <div className="w-full bg-[#060708]/75 border border-[rgba(245,245,247,0.14)] rounded-xl p-4 text-left text-xs font-mono tabular-nums flex flex-col gap-2 text-[#C2C5CB] shadow-[inset_0_1px_4px_rgba(0,0,0,0.7)]">
                <div className="flex justify-between gap-3">
                  <span>Номер:</span>
                  <span className="font-semibold text-[#F5F5F7]">{submittedOrder.id}</span>
                </div>
                {submittedOrder.garment && (
                  <div className="flex justify-between gap-3">
                    <span>Виріб:</span>
                    <span className="text-right">
                      {submittedOrder.garment.label} · {submittedOrder.garment.blankColorLabel} · {submittedOrder.garment.size}
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-3">
                  <span>Тираж:</span>
                  <span>{submittedOrder.itemsCount} шт</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span>Доставка:</span>
                  <span className="text-right">
                    {formatDeliverySummary(
                      submittedOrder.deliveryMethod,
                      submittedOrder.deliveryDetails,
                      submittedOrder.companyName
                    )}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span>Оплата:</span>
                  <span className="text-right">
                    {getPaymentMethodLabel(submittedOrder.paymentMethod ?? 'full')}
                  </span>
                </div>
                <div className="flex justify-between gap-3 pt-2 border-t border-[rgba(245,245,247,0.1)] font-semibold text-[#F5F5F7]">
                  <span>Сума:</span>
                  <span>{formatUah(submittedOrder.totalUah)}</span>
                </div>
              </div>
              {renderBankDetails(submittedOrder.totalUah)}
              <ShimmerButton variant="primary" size="lg" onClick={resetAndClose}>
                Готово
              </ShimmerButton>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
              {!brief && !submitError && (
                <div className="flex items-start gap-2 rounded-xl border border-[rgba(245,245,247,0.2)] bg-[rgba(245,245,247,0.04)] px-3.5 py-2.5 text-xs text-[#C2C5CB]">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#F5F5F7]" aria-hidden="true" />
                  <span>Для відправки на сервер спочатку додайте хоча б один макет у конструкторі та натисніть «Замовити».</span>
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

              {/* Contacts */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#F5F5F7]">Ім’я *</span>
                  <input
                    type="text"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    disabled={isSubmitting}
                    autoComplete="name"
                    placeholder="Як до вас звертатись"
                    className={`${inputBase} ${
                      errors.contactName ? 'border-[#F5F5F7]' : 'border-[rgba(245,245,247,0.18)]'
                    }`}
                  />
                  {errors.contactName && (
                    <span className="text-xs text-[#C2C5CB]">{errors.contactName}</span>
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
                    className={`${inputBase} ${
                      errors.phone ? 'border-[#F5F5F7]' : 'border-[rgba(245,245,247,0.18)]'
                    }`}
                  />
                  {errors.phone && (
                    <span className="text-xs text-[#C2C5CB]">{errors.phone}</span>
                  )}
                </label>

                <label className="flex flex-col gap-1.5 sm:col-span-2">
                  <span className="text-xs font-semibold text-[#F5F5F7]">Email *</span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={isSubmitting}
                    autoComplete="email"
                    placeholder="name@mail.com"
                    className={`${inputBase} ${
                      errors.email ? 'border-[#F5F5F7]' : 'border-[rgba(245,245,247,0.18)]'
                    }`}
                  />
                  {errors.email && (
                    <span className="text-xs text-[#C2C5CB]">{errors.email}</span>
                  )}
                </label>
              </div>

              {/* Delivery selection */}
              <fieldset className="flex flex-col gap-2.5 pt-3 border-t border-[rgba(245,245,247,0.1)]">
                <legend className="text-xs font-semibold text-[#F5F5F7]">Доставка *</legend>

                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'np', label: 'Нова пошта' },
                      { id: 'ukrposhta', label: 'Укрпошта' },
                      { id: 'pickup', label: 'Самовивіз' },
                    ] as const
                  ).map((item) => {
                    const active = activeCarrier === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={isSubmitting}
                        aria-pressed={active}
                        onClick={() => handleCarrierSelect(item.id)}
                        className={`h-9 px-2.5 rounded-xl border text-xs font-medium whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50 ${
                          active
                            ? 'bg-[#F5F5F7] text-[#08090C] border-[#F5F5F7]'
                            : 'bg-[#060708] text-[#C2C5CB] border-[rgba(245,245,247,0.18)] hover:border-[rgba(245,245,247,0.4)]'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>

                {activeCarrier === 'np' && (
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'np_branch', label: 'Відділення' },
                        { id: 'np_locker', label: 'Поштомат' },
                        { id: 'np_courier', label: 'Кур’єр' },
                      ] as const
                    ).map((sub: { id: NpSubtype; label: string }) => {
                      const active = deliveryMethod === sub.id;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          disabled={isSubmitting}
                          aria-pressed={active}
                          onClick={() => {
                            setDeliveryMethod(sub.id);
                            setErrors((prev) => ({
                              ...prev,
                              deliveryBranch: undefined,
                              deliveryAddress: undefined,
                            }));
                          }}
                          className={`h-8 px-2 rounded-lg border text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50 ${
                            active
                              ? 'bg-[rgba(245,245,247,0.16)] text-[#F5F5F7] border-[rgba(245,245,247,0.5)]'
                              : 'bg-transparent text-[#8A8E96] border-[rgba(245,245,247,0.12)] hover:text-[#F5F5F7]'
                          }`}
                        >
                          {sub.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                {deliveryMethod === 'pickup' ? (
                  <div className="rounded-xl bg-[#060708]/75 border border-[rgba(245,245,247,0.14)] px-3.5 py-2.5 text-xs text-[#C2C5CB] leading-relaxed">
                    <p className="font-medium text-[#F5F5F7]">{BRAND_CONTACTS.address}</p>
                    <p className="text-[#8A8E96] mt-0.5">{BRAND_CONTACTS.hoursFull}</p>
                  </div>
                ) : deliveryMethod === 'np_courier' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] text-[#C2C5CB]">Місто *</span>
                      <input
                        type="text"
                        value={deliveryCity}
                        onChange={(e) => setDeliveryCity(e.target.value)}
                        disabled={isSubmitting}
                        placeholder="Київ"
                        className={`${inputBase} ${
                          errors.deliveryCity ? 'border-[#F5F5F7]' : 'border-[rgba(245,245,247,0.18)]'
                        }`}
                      />
                      {errors.deliveryCity && (
                        <span className="text-xs text-[#C2C5CB]">{errors.deliveryCity}</span>
                      )}
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] text-[#C2C5CB]">Адреса для кур’єра *</span>
                      <input
                        type="text"
                        value={deliveryAddress}
                        onChange={(e) => setDeliveryAddress(e.target.value)}
                        disabled={isSubmitting}
                        placeholder="вул. Хрещатик, 1, кв. 5"
                        className={`${inputBase} ${
                          errors.deliveryAddress ? 'border-[#F5F5F7]' : 'border-[rgba(245,245,247,0.18)]'
                        }`}
                      />
                      {errors.deliveryAddress && (
                        <span className="text-xs text-[#C2C5CB]">{errors.deliveryAddress}</span>
                      )}
                    </label>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] text-[#C2C5CB]">Місто *</span>
                      <input
                        type="text"
                        value={deliveryCity}
                        onChange={(e) => setDeliveryCity(e.target.value)}
                        disabled={isSubmitting}
                        placeholder="Київ"
                        className={`${inputBase} ${
                          errors.deliveryCity ? 'border-[#F5F5F7]' : 'border-[rgba(245,245,247,0.18)]'
                        }`}
                      />
                      {errors.deliveryCity && (
                        <span className="text-xs text-[#C2C5CB]">{errors.deliveryCity}</span>
                      )}
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] text-[#C2C5CB]">
                        {deliveryMethod === 'np_locker'
                          ? 'Номер поштомату *'
                          : deliveryMethod === 'ukrposhta'
                            ? 'Індекс / відділення Укрпошти *'
                            : 'Номер відділення НП *'}
                      </span>
                      <input
                        type="text"
                        value={deliveryBranch}
                        onChange={(e) => setDeliveryBranch(e.target.value)}
                        disabled={isSubmitting}
                        placeholder={
                          deliveryMethod === 'np_locker'
                            ? '№ 24501'
                            : deliveryMethod === 'ukrposhta'
                              ? '01001'
                              : '№ 12'
                        }
                        className={`${inputBase} ${
                          errors.deliveryBranch ? 'border-[#F5F5F7]' : 'border-[rgba(245,245,247,0.18)]'
                        }`}
                      />
                      {errors.deliveryBranch && (
                        <span className="text-xs text-[#C2C5CB]">{errors.deliveryBranch}</span>
                      )}
                    </label>
                  </div>
                )}

                {selectedDeliveryOption && deliveryMethod !== 'pickup' && (
                  <p className="text-[11px] text-[#8A8E96]">{selectedDeliveryOption.note}</p>
                )}
              </fieldset>

              {/* Payment (full prepayment only) */}
              <fieldset className="flex flex-col gap-2.5 pt-3 border-t border-[rgba(245,245,247,0.1)]">
                <legend className="text-xs font-semibold text-[#F5F5F7]">Оплата *</legend>
                <div className="rounded-xl border border-[rgba(245,245,247,0.5)] bg-[rgba(245,245,247,0.08)] px-3.5 py-2.5">
                  <p className="text-xs font-semibold text-[#F5F5F7]">
                    {PAYMENT_METHOD_OPTIONS[0].label}
                  </p>
                  <p className="text-[11px] text-[#8A8E96] mt-0.5 leading-snug">
                    {PAYMENT_METHOD_OPTIONS[0].note}
                  </p>
                </div>
                {renderBankDetails(displayTotalUah)}
              </fieldset>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#F5F5F7]">Коментар</span>
                <textarea
                  rows={2}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  disabled={isSubmitting}
                  placeholder="Побажання до друку або доставки"
                  className={`${inputBase} border-[rgba(245,245,247,0.18)]`}
                />
                {errors.comment && (
                  <span className="text-xs text-[#C2C5CB]">{errors.comment}</span>
                )}
              </label>

              {/* Legal consent */}
              <div className="flex flex-col gap-1">
                <label className="flex items-start gap-2.5 text-xs text-[#C2C5CB] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={termsAccepted}
                    disabled={isSubmitting}
                    onChange={(e) => {
                      setTermsAccepted(e.target.checked);
                      if (e.target.checked) {
                        setErrors((prev) => ({ ...prev, termsAccepted: undefined }));
                      }
                    }}
                    className="mt-0.5 accent-[#F5F5F7] shrink-0"
                  />
                  <span className="leading-relaxed">
                    Погоджуюсь з{' '}
                    <a
                      href="/terms"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline underline-offset-2 text-[#F5F5F7] hover:opacity-80"
                    >
                      умовами друку
                    </a>
                    ,{' '}
                    <a
                      href="/returns"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline underline-offset-2 text-[#F5F5F7] hover:opacity-80"
                    >
                      правилами повернення
                    </a>
                    ,{' '}
                    <a
                      href="/shipping-payment"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline underline-offset-2 text-[#F5F5F7] hover:opacity-80"
                    >
                      доставки й оплати
                    </a>{' '}
                    та{' '}
                    <a
                      href="/privacy"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline underline-offset-2 text-[#F5F5F7] hover:opacity-80"
                    >
                      політикою конфіденційності
                    </a>
                    . *
                  </span>
                </label>
                {errors.termsAccepted && (
                  <span className="text-xs text-[#F5F5F7]">{errors.termsAccepted}</span>
                )}
              </div>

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

              <div className="flex items-center justify-end gap-3 pt-1">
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
