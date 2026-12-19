import {
  DPI_STATUS_LABELS,
  DPI_THRESHOLDS,
  PRINT_ZONES,
  type DpiStatus,
  type PrintZoneId,
} from '../config/workshopConfig';

export type WorkflowPhase = 'all' | 'site' | 'after-order';

export type WorkflowImageKey =
  | 'stepUploadDesign'
  | 'stepFitTshirt'
  | 'stepOrderConfirm'
  | 'stepMasterReview'
  | 'printerFilm'
  | 'adhesivePowder'
  | 'heatPress'
  | 'stepPackShipping';

export interface HowItWorksStep {
  id: string;
  step: string;
  phase: Exclude<WorkflowPhase, 'all'>;
  phaseLabel: string;
  title: string;
  shortDesc: string;
  plainExplanation: string;
  whatHappensNext: string;
  imageKey: WorkflowImageKey;
  imageAlt: string;
  imagePosition?: string;
}

export const HOW_IT_WORKS_STEPS: HowItWorksStep[] = [
  {
    id: 'upload',
    step: '01',
    phase: 'site',
    phaseLabel: 'На сайті',
    title: 'Додаєш свою картинку',
    shortDesc: 'Завантаж PNG, JPG, WebP або SVG просто з телефону чи комп’ютера.',
    plainExplanation:
      'Твій файл одразу відкривається на сайті й нікуди не зникає. Конструктор сам перевіряє чіткість і одразу показує простий статус: «Чітко», «Норма» або «Замало».',
    whatHappensNext: 'Якщо файл занадто малий, сайт підкаже зменшити розмір або замінити оригінал.',
    imageKey: 'stepUploadDesign',
    imageAlt: 'Дизайнер обирає зображення на ноутбуці поруч із чорною футболкою',
  },
  {
    id: 'fit',
    step: '02',
    phase: 'site',
    phaseLabel: 'На сайті',
    title: 'Приміряєш на футболці',
    shortDesc: 'Обираєш груди, спину чи рукав, розмір S–XXL і підганяєш масштаб.',
    plainExplanation:
      'Перетягуй принт пальцем або мишкою, щоб побачити, як він реально сидітиме. Якщо фон темний, увімкни «Просвіт тканини» — чорний колір стане прозорим і принт не відчуватиметься наклейкою.',
    whatHappensNext: 'Ціна перераховується сама залежно від розміру принта й кількості штук.',
    imageKey: 'stepFitTshirt',
    imageAlt: 'Майстер заміряє розмір і розташування принта на чорній бавовняній футболці',
    imagePosition: 'object-top',
  },
  {
    id: 'order',
    step: '03',
    phase: 'site',
    phaseLabel: 'На сайті',
    title: 'Оформлюєш замовлення',
    shortDesc: 'Вказуєш ім’я, телефон та побажання — отримуєш номер заявки.',
    plainExplanation:
      'Натискаєш «Оформити», заповнюєш коротку форму і миттєво бачиш підсумок із номером (наприклад, PL-0104) та фіксованою сумою. Усе зберігається в історії заявок.',
    whatHappensNext: 'Одразу після підтвердження замовлення потрапляє до нашого майстра в чергу.',
    imageKey: 'stepOrderConfirm',
    imageAlt: 'Клієнт підтверджує онлайн-замовлення на смартфоні поруч із тканиною та біркою',
  },
  {
    id: 'review',
    step: '04',
    phase: 'after-order',
    phaseLabel: 'Після замовлення',
    title: 'Майстер перевіряє макет',
    shortDesc: 'Дивимося файл очима перед друком, щоб точно не було браку.',
    plainExplanation:
      'Ми не запускаємо принтер наосліп. Спеціаліст перевіряє краї картинки, прозорість, розмір і посадку. Якщо помічаємо проблему чи сумнівний момент — спершу зв’язуємося з тобою.',
    whatHappensNext: 'Після погодження макет іде на друк, а ціна більше не змінюється.',
    imageKey: 'stepMasterReview',
    imageAlt: 'Майстер уважно перевіряє деталі макета на моніторі з лупою',
  },
  {
    id: 'print',
    step: '05',
    phase: 'after-order',
    phaseLabel: 'Після замовлення',
    title: 'Друкуємо на спецплівці',
    shortDesc: 'Наносимо яскраву фарбу і щільний білий шар на матову плівку.',
    plainExplanation:
      'Принтер спершу друкує кольори, а зверху кладе білу підкладку. Завдяки цьому навіть світлі й яскраві принти не тьмяніють на чорній бавовні.',
    whatHappensNext: 'Готова стрічка одразу плавно переходить на наступний стіл з клеєм.',
    imageKey: 'printerFilm',
    imageAlt: 'DTF-принтер друкує кольоровий принт на прозорій рулонній плівці',
  },
  {
    id: 'powder-cure',
    step: '06',
    phase: 'after-order',
    title: 'Клей-пудра і сушка в печі',
    phaseLabel: 'Після замовлення',
    shortDesc: 'Закріплюємо фарбу тонким термоклеєм, щоб не тріскалась після прання.',
    plainExplanation:
      'Дрібна біла пудра прилипає виключно до фарби й не забруднює порожні місця. Потім у тунельній печі вона плавиться у тонкий, м’який і дуже еластичний шар.',
    whatHappensNext: 'Плівка охолоджується й готова до перенесення на твою футболку.',
    imageKey: 'adhesivePowder',
    imageAlt: 'Тонка біла термоклей-пудра рівномірно покриває свіжий принт',
  },
  {
    id: 'press',
    step: '07',
    phase: 'after-order',
    phaseLabel: 'Після замовлення',
    title: 'Переносимо термопресом',
    shortDesc: 'Робимо рівну посадку й впікаємо принт у волокна під тиском.',
    plainExplanation:
      'Футболку розрівнюємо на столі, точно центруємо плівку та притискаємо гарячою плитою. Клей проникає прямо в тканину — принт витримує 50+ прань і не відстає по кутах.',
    whatHappensNext: 'Чекаємо, поки річ охолоне, й обережно знімаємо захисну плівку.',
    imageKey: 'heatPress',
    imageAlt: 'Термопрес переносить зображення на тканину під температурою та тиском',
  },
  {
    id: 'pack',
    step: '08',
    phase: 'after-order',
    phaseLabel: 'Після замовлення',
    title: 'Перевіряємо, пакуємо і веземо',
    shortDesc: 'Оглядаємо готову річ, складаємо в охайну коробку й відправляємо.',
    plainExplanation:
      'Знімаємо плівку, перевіряємо чіткість кожної лінії, відсутність пилу чи слідів і насиченість кольору. Потім загортаємо в папір і коробку та надсилаємо тобі номер ТТН.',
    whatHappensNext: 'Отримуєш футболку, готову носити й прати (навиворіт при 30–40 °C).',
    imageKey: 'stepPackShipping',
    imageAlt: 'Готову чорну футболку акуратно пакують у крафтовий папір і чорну коробку',
  },
];

export function filterWorkflowSteps(
  steps: HowItWorksStep[],
  phase: WorkflowPhase
): HowItWorksStep[] {
  if (phase === 'all') return steps;
  return steps.filter((step) => step.phase === phase);
}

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
