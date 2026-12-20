import { BRAND_CONTACTS } from './contactConfig';
import type {
  DeliveryDetails,
  DeliveryMethod,
  PaymentMethod,
} from '../types/presslab';

export interface DeliveryMethodOption {
  id: DeliveryMethod;
  label: string;
  shortLabel: string;
  note: string;
}

export interface PaymentMethodOption {
  id: PaymentMethod;
  label: string;
  shortLabel: string;
  note: string;
}

export const DELIVERY_METHOD_OPTIONS: readonly DeliveryMethodOption[] = [
  {
    id: 'np_branch',
    label: 'Нова пошта — відділення',
    shortLabel: 'НП відділення',
    note: '1–2 дні по Україні після друку.',
  },
  {
    id: 'np_locker',
    label: 'Нова пошта — поштомат',
    shortLabel: 'НП поштомат',
    note: 'Зручне отримання без черг у зручний час.',
  },
  {
    id: 'np_courier',
    label: 'Нова пошта — кур’єр',
    shortLabel: 'НП кур’єр',
    note: 'Адресна доставка до дверей.',
  },
  {
    id: 'ukrposhta',
    label: 'Укрпошта — відділення',
    shortLabel: 'Укрпошта',
    note: '3–6 днів по Україні за тарифами перевізника.',
  },
  {
    id: 'pickup',
    label: 'Самовивіз зі студії',
    shortLabel: 'Самовивіз',
    note: `${BRAND_CONTACTS.address} · ${BRAND_CONTACTS.hoursShort}`,
  },
] as const;

export const PAYMENT_METHOD_OPTIONS: readonly PaymentMethodOption[] = [
  {
    id: 'full',
    label: 'Повна оплата (картка / переказ)',
    shortLabel: 'Повна оплата',
    note: 'Без комісії за післяплату. Реквізити надсилаємо після перевірки макета.',
  },
  {
    id: 'prepay',
    label: 'Передплата 50%',
    shortLabel: 'Передплата 50%',
    note: 'Половина суми перед друком, решта — при отриманні.',
  },
  {
    id: 'cod',
    label: 'Накладений платіж (післяплата)',
    shortLabel: 'Післяплата',
    note: 'Для індивідуального друку може знадобитися мінімальна передплата; діє комісія перевізника за переказ коштів.',
  },
] as const;

export function getDeliveryMethodLabel(method: DeliveryMethod | undefined): string {
  const found = DELIVERY_METHOD_OPTIONS.find((item) => item.id === method);
  return found?.label ?? 'Не вказано';
}

export function getPaymentMethodLabel(method: PaymentMethod | undefined): string {
  const found = PAYMENT_METHOD_OPTIONS.find((item) => item.id === method);
  return found?.label ?? 'Не вказано';
}

export function formatDeliverySummary(
  method: DeliveryMethod | undefined,
  details?: DeliveryDetails | null,
  legacyDeliveryOrCity?: string
): string {
  if (!method) return (legacyDeliveryOrCity ?? '').trim();

  if (method === 'pickup') {
    return `Самовивіз: ${BRAND_CONTACTS.address}`;
  }

  const label = getDeliveryMethodLabel(method);
  const city = details?.city?.trim() ?? '';
  const branch = details?.branchOrLocker?.trim() ?? '';
  const address = details?.address?.trim() ?? '';

  if (method === 'np_courier') {
    const parts = [label, city, address].filter(Boolean);
    return parts.join(', ');
  }

  const parts = [label, city, branch].filter(Boolean);
  return parts.join(', ');
}
