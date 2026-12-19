import type { FilmType, UrgencyTier } from '../types/presslab';

export interface QuoteInput {
  meters: number;
  filmType: FilmType;
  urgency: UrgencyTier;
  includeCutting?: boolean;
}

export interface QuoteBreakdown {
  meters: number;
  baseRatePerMeter: number;
  discountPct: number;
  filmSurchargePerMeter: number;
  unitPricePerMeter: number;
  subtotalPrintUah: number;
  cuttingFeeUah: number;
  urgencyFeeUah: number;
  totalUah: number;
  estimatedPowderGrams: number;
  leadTimeLabel: string;
}

const FILM_SURCHARGE: Record<FilmType, number> = {
  'cold-matte': 0,
  'hot-peel': 35,
  reflective: 145,
};

export function getVolumeTier(meters: number): { baseRate: number; discountPct: number } {
  if (meters >= 100) return { baseRate: 245, discountPct: 30 };
  if (meters >= 50) return { baseRate: 270, discountPct: 23 };
  if (meters >= 20) return { baseRate: 295, discountPct: 16 };
  if (meters >= 10) return { baseRate: 320, discountPct: 9 };
  return { baseRate: 350, discountPct: 0 };
}

export function calculateDtfQuote(input: QuoteInput): QuoteBreakdown {
  const safeMeters = Math.max(0.5, Math.min(500, Number.isFinite(input.meters) ? input.meters : 1));
  const { baseRate, discountPct } = getVolumeTier(safeMeters);
  const filmSurchargePerMeter = FILM_SURCHARGE[input.filmType] ?? 0;
  const unitPricePerMeter = baseRate + filmSurchargePerMeter;
  const subtotalPrintUah = Math.round(unitPricePerMeter * safeMeters);
  const cuttingFeeUah = input.includeCutting ? Math.round(45 * safeMeters) : 0;
  const urgencyFeeUah =
    input.urgency === 'express' ? Math.round((subtotalPrintUah + cuttingFeeUah) * 0.25) : 0;
  const totalUah = subtotalPrintUah + cuttingFeeUah + urgencyFeeUah;
  const estimatedPowderGrams = Math.round(safeMeters * 18);

  return {
    meters: Number(safeMeters.toFixed(2)),
    baseRatePerMeter: baseRate,
    discountPct,
    filmSurchargePerMeter,
    unitPricePerMeter,
    subtotalPrintUah,
    cuttingFeeUah,
    urgencyFeeUah,
    totalUah,
    estimatedPowderGrams,
    leadTimeLabel: input.urgency === 'express' ? 'Готовність до 6 год' : 'Стандарт 24 год',
  };
}

export function formatUah(value: number): string {
  const safe = Number.isFinite(value) ? Math.round(value) : 0;
  return `${safe.toLocaleString('uk-UA')} грн`;
}

export interface LeadFormFields {
  companyName: string;
  contactName: string;
  email: string;
  phone: string;
}

export interface LeadFormErrors {
  companyName?: string;
  contactName?: string;
  email?: string;
  phone?: string;
}

export function validateLeadForm(fields: LeadFormFields): LeadFormErrors {
  const errors: LeadFormErrors = {};
  if (fields.companyName.trim().length < 2) {
    errors.companyName = 'Вкажіть назву друкарні або бренду (мінімум 2 символи).';
  }
  if (fields.contactName.trim().length < 2) {
    errors.contactName = 'Вкажіть контактне ім’я.';
  }
  const emailTrimmed = fields.email.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(emailTrimmed)) {
    errors.email = 'Введіть коректний email, наприклад manager@print.ua.';
  }
  const digits = fields.phone.replace(/\D/g, '');
  if (digits.length < 10) {
    errors.phone = 'Введіть номер телефону (мінімум 10 цифр).';
  }
  return errors;
}
