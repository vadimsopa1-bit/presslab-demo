export const MAX_ARTWORK_FILE_BYTES = 25 * 1024 * 1024; // 25 MB
export const MAX_ARTWORK_PIXELS = 40_000_000; // 40 MP safety cap before canvas pixel reads

export const ALLOWED_ARTWORK_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/svg+xml',
] as const;

export const ALLOWED_ARTWORK_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp', '.svg'] as const;

export const ARTWORK_INPUT_ACCEPT =
  'image/png,image/jpeg,image/webp,image/svg+xml,.png,.jpg,.jpeg,.webp,.svg';

export type FileValidationErrorCode =
  | 'empty'
  | 'too_large'
  | 'unsupported_type'
  | 'invalid_dimensions'
  | 'too_many_pixels';

export interface FileLike {
  name: string;
  type: string;
  size: number;
}

export type FileValidationResult =
  | {
      ok: true;
      safeName: string;
      resolvedMime: (typeof ALLOWED_ARTWORK_MIME_TYPES)[number];
      isVector: boolean;
    }
  | {
      ok: false;
      code: FileValidationErrorCode;
      message: string;
    };

const EXT_TO_MIME: Record<string, (typeof ALLOWED_ARTWORK_MIME_TYPES)[number]> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
};

export function sanitizeFilename(rawName: string): string {
  const base = rawName.split(/[\\/]/).pop() ?? 'artwork';
  const cleaned = base
    .replace(/[\u0000-\u001F\u007F<>:"/\\|?*]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  const safe = cleaned.replace(/^\.+/, '') || 'artwork';
  return safe.length > 120 ? safe.slice(safe.length - 120) : safe;
}

function extractExtension(filename: string): string {
  const dotIdx = filename.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === filename.length - 1) return '';
  return filename.slice(dotIdx).toLowerCase();
}

export function validateArtworkFile(file: FileLike): FileValidationResult {
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return {
      ok: false,
      code: 'empty',
      message: 'Файл порожній. Обери інше зображення.',
    };
  }

  if (file.size > MAX_ARTWORK_FILE_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    return {
      ok: false,
      code: 'too_large',
      message: `Файл завеликий (${mb} МБ). Максимум — 25 МБ.`,
    };
  }

  const normalizedMime = file.type.trim().toLowerCase();
  const ext = extractExtension(file.name);
  const mimeFromList = (ALLOWED_ARTWORK_MIME_TYPES as readonly string[]).includes(normalizedMime)
    ? (normalizedMime as (typeof ALLOWED_ARTWORK_MIME_TYPES)[number])
    : null;
  const mimeFromExt = ext ? (EXT_TO_MIME[ext] ?? null) : null;
  const resolvedMime = mimeFromList ?? (normalizedMime === '' ? mimeFromExt : null);

  if (!resolvedMime) {
    return {
      ok: false,
      code: 'unsupported_type',
      message: 'Підтримуються формати PNG, JPG, WebP або SVG.',
    };
  }

  return {
    ok: true,
    safeName: sanitizeFilename(file.name),
    resolvedMime,
    isVector: resolvedMime === 'image/svg+xml',
  };
}

export function validateArtworkDimensions(
  naturalWidth: number,
  naturalHeight: number
): { ok: true } | { ok: false; code: FileValidationErrorCode; message: string } {
  if (
    !Number.isFinite(naturalWidth) ||
    !Number.isFinite(naturalHeight) ||
    naturalWidth <= 0 ||
    naturalHeight <= 0
  ) {
    return {
      ok: false,
      code: 'invalid_dimensions',
      message: 'Не вдалося визначити розмір зображення.',
    };
  }

  if (naturalWidth * naturalHeight > MAX_ARTWORK_PIXELS) {
    return {
      ok: false,
      code: 'too_many_pixels',
      message: 'Зображення має занадто велику роздільність (понад 40 Мп). Зменш файл перед завантаженням.',
    };
  }

  return { ok: true };
}
