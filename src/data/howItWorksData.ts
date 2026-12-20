import {
  DPI_STATUS_LABELS,
  DPI_THRESHOLDS,
  PRINT_ZONES,
  type DpiStatus,
  type PrintZoneId,
} from '../config/workshopConfig';

export type WorkflowImageKey =
  | 'stepUploadDesign'
  | 'stepFitTshirt'
  | 'stepOrderConfirm'
  | 'stepPackShipping';

export interface HowItWorksStep {
  id: string;
  step: string;
  title: string;
  description: string;
  imageKey: WorkflowImageKey;
  imageAlt: string;
  imagePosition?: string;
}

export const HOW_IT_WORKS_STEPS: HowItWorksStep[] = [
  {
    id: 'upload',
    step: '01',
    title: 'Завантажуєш макет',
    description:
      'Додаєш PNG, JPG, WebP або SVG прямо з телефону чи комп’ютера. Конструктор одразу перевіряє чіткість для друку.',
    imageKey: 'stepUploadDesign',
    imageAlt: 'Дизайнер обирає зображення на ноутбуці поруч із чорною футболкою',
  },
  {
    id: 'fit',
    step: '02',
    title: 'Приміряєш у конструкторі',
    description:
      'Обираєш виріб, колір, розмір і сторону друку, налаштовуєш масштаб і фон. Підсумкова ціна оновлюється автоматично.',
    imageKey: 'stepFitTshirt',
    imageAlt: 'Майстер заміряє розмір і розташування принта на чорній бавовняній футболці',
    imagePosition: 'object-top',
  },
  {
    id: 'order',
    step: '03',
    title: 'Оформлюєш замовлення',
    description:
      'Вказуєш контакти й тираж — замовлення одразу отримує номер і передається в роботу з фіксованою сумою.',
    imageKey: 'stepOrderConfirm',
    imageAlt: 'Клієнт підтверджує онлайн-замовлення на смартфоні поруч із тканиною та біркою',
  },
  {
    id: 'fulfill',
    step: '04',
    title: 'Перевіряємо, друкуємо й відправляємо',
    description:
      'Майстер перевіряє файл перед запуском, друкуємо DTF-принт, пакуємо готову річ і надсилаємо ТТН за 1–2 робочі дні.',
    imageKey: 'stepPackShipping',
    imageAlt: 'Готову чорну футболку акуратно пакують у крафтовий папір і чорну коробку',
  },
];

export interface DpiRuleCard {
  status: DpiStatus;
  label: string;
  rangeText: string;
  meaning: string;
  canOrder: boolean;
}

export function getDpiRequirementCards(): DpiRuleCard[] {
  return [
    {
      status: 'OK',
      label: DPI_STATUS_LABELS.OK,
      rangeText: `від ${DPI_THRESHOLDS.ok} DPI`,
      meaning: 'Лінії й дрібні деталі будуть максимально чіткими на тканині.',
      canOrder: true,
    },
    {
      status: 'WARN',
      label: DPI_STATUS_LABELS.WARN,
      rangeText: `${DPI_THRESHOLDS.warn}–${DPI_THRESHOLDS.ok - 1} DPI`,
      meaning:
        'Для живих фото з телефону чи альбому це нормально — виглядає природно без ШІ-мазні.',
      canOrder: true,
    },
    {
      status: 'FAIL',
      label: DPI_STATUS_LABELS.FAIL,
      rangeText: `менше ${DPI_THRESHOLDS.warn} DPI`,
      meaning:
        'Замовлення тимчасово блокується, бо принт буде розмитим. Зменш розмір на футболці або обери оригінал.',
      canOrder: false,
    },
  ];
}

export interface PrintZoneRequirement {
  id: PrintZoneId;
  label: string;
  sizeCmText: string;
  goodTip: string;
}

export function getPrintZoneRequirements(): PrintZoneRequirement[] {
  const tips: Record<PrintZoneId, string> = {
    chest: 'Оптимально для логотипів, емблем і центральних принтів.',
    back: 'Для великих ілюстрацій, фото або написів на всю спину.',
    sleeve: 'Компактний акцент, ініціали або вертикальна стрічка.',
  };

  return (Object.keys(PRINT_ZONES) as PrintZoneId[]).map((id) => {
    const zone = PRINT_ZONES[id];
    const wCm = Number((zone.widthMm / 10).toFixed(1));
    const hCm = Number((zone.heightMm / 10).toFixed(1));
    return {
      id,
      label: zone.label,
      sizeCmText: `до ${wCm} × ${hCm} см`,
      goodTip: tips[id],
    };
  });
}

export const IMAGE_FORMAT_GUIDE = [
  {
    ext: 'PNG',
    bestFor: 'Найкращий вибір',
    note: 'Зберігає прозорий фон, тому друкується лише малюнок без прямокутника навколо.',
  },
  {
    ext: 'SVG',
    bestFor: 'Логотипи й написи',
    note: 'Можна розтягувати хоч на всю спину — краї завжди залишаються ідеально гострими.',
  },
  {
    ext: 'WebP / JPG',
    bestFor: 'Фотографії',
    note: 'Підійде для знімків. Фон у колір футболки можна прибрати кнопкою «Просвіт тканини».',
  },
] as const;

export const SIMPLE_IMAGE_TIPS = [
  'Качай оригінал, а не переслану картинку з месенджера (вони сильно стискають якість).',
  'Не проганяй звичайні фото через агресивний 4K AI-апскейл — він часто робить «пластикові» обличчя й літери.',
  'Для написів і логотипів краще перевести файл у SVG, ніж збільшувати пікселі.',
  'Якщо картинка замала — просто зменш її на футболці в конструкторі, і чіткість одразу зросте.',
] as const;
