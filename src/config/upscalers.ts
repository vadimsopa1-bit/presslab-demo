export interface FreeUpscalerLink {
  id: string;
  name: string;
  url: string;
  badge: string;
  note: string;
}

export const FREE_4K_UPSCALERS: FreeUpscalerLink[] = [
  {
    id: 'pixel-to-path',
    name: 'PixelToPath (SVG)',
    url: 'https://pixel-to-path.com/',
    badge: 'Лого / текст · Вектор',
    note: 'Безкоштовно переводить логотипи й написи в чіткий SVG без AI-мазні.',
  },
  {
    id: 'pixelcut',
    name: 'Pixelcut Upscaler',
    url: 'https://www.pixelcut.ai/image-upscaler',
    badge: '×2 · Без реєстрації',
    note: 'Для малих фото краще обирати м’яке ×2 замість агресивного ×4.',
  },
  {
    id: 'upscayl',
    name: 'Upscayl',
    url: 'https://upscayl.app/',
    badge: 'Офлайн · Контроль якості',
    note: 'Безкоштовна програма для ПК з вибором моделі під фото або арт.',
  },
  {
    id: 'image-upscaling',
    name: 'Image-Upscaling.net',
    url: 'https://image-upscaling.net/',
    badge: 'Швидко · Без акаунта',
    note: 'Простий безкоштовний апскейл у браузері без водяного знака.',
  },
];
