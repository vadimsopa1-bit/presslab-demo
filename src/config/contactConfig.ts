export interface SocialLink {
  id: 'telegram' | 'instagram' | 'tiktok' | 'youtube';
  label: string;
  handle: string;
  href: string;
  note: string;
}

export const BRAND_CONTACTS = {
  brandName: 'PRESSLAB',
  hotlineDisplay: '0 800 300 410',
  hotlineHref: 'tel:+380800300410',
  hotlineNote: 'Безкоштовно по Україні',
  phoneDisplay: '+38 (067) 440-18-90',
  phoneHref: 'tel:+380674401890',
  email: 'hello@presslab.ua',
  emailHref: 'mailto:hello@presslab.ua',
  address: 'Київ, вул. Січових Стрільців, 42',
  hoursShort: 'Пн–Сб · 09:00–20:00',
  hoursFull: 'Пн–Сб: 09:00–20:00 · Нд: прийом заявок онлайн',
  copyrightYear: 2026,
} as const;

export const SOCIAL_LINKS: SocialLink[] = [
  {
    id: 'telegram',
    label: 'Telegram',
    handle: '@presslab_ua',
    href: 'https://t.me/presslab_ua',
    note: 'Швидка перевірка макетів',
  },
  {
    id: 'instagram',
    label: 'Instagram',
    handle: '@presslab.ua',
    href: 'https://instagram.com/presslab.ua',
    note: 'Живі фото готових речей',
  },
  {
    id: 'tiktok',
    label: 'TikTok',
    handle: '@presslab.print',
    href: 'https://www.tiktok.com/@presslab.print',
    note: 'Відео з цеху й тест прання',
  },
  {
    id: 'youtube',
    label: 'YouTube',
    handle: 'PRESSLAB Studio',
    href: 'https://www.youtube.com/@presslabstudio',
    note: 'Гайди з підготовки принтів',
  },
];

export function formatPhoneHref(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, '');
  return `tel:${digits}`;
}
