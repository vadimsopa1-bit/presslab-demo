import type {
  AllowedArtworkMime,
  Env,
  FileProcessResult,
  GarmentSide,
  VerifiedFileInfo,
} from './types';

export const MAX_ARTWORK_FILE_BYTES = 25 * 1024 * 1024; // 25 MB
const MAX_FILENAME_LENGTH = 120;
const MAX_ORDER_ID_LENGTH = 64;

const PNG_MAGIC = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG_MAGIC = new Uint8Array([0xff, 0xd8, 0xff]);
const RIFF_MAGIC = new Uint8Array([0x52, 0x49, 0x46, 0x46]); // "RIFF"
const WEBP_MAGIC = new Uint8Array([0x57, 0x45, 0x42, 0x50]); // "WEBP"

const MIME_TO_EXTENSION: Record<AllowedArtworkMime, '.png' | '.jpg' | '.webp' | '.svg'> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'image/svg+xml': '.svg',
};

const ACTIVE_SVG_TAG_PATTERN =
  /<\s*(?:[a-z0-9_-]+:)?(?:script|foreignObject|iframe|object|embed|applet|meta|base|link|animate|set)\b/i;
const SVG_DTD_OR_ENTITY_PATTERN = /<!\s*(?:DOCTYPE|ENTITY)\b/i;
const SVG_EVENT_HANDLER_PATTERN = /[\s/"']on[a-z0-9_-]+\s*=/i;
const SVG_DANGEROUS_SCHEME_PATTERN =
  /\b(?:javascript|vbscript|file)\s*:|data\s*:\s*(?:text\/html|image\/svg\+xml|application\/)/i;
const SVG_EXTERNAL_REF_PATTERN =
  /\b(?:xlink:href|href|src|action|formaction)\s*=\s*["']?\s*(?:https?:|\/\/)/i;
const SVG_DANGEROUS_CSS_PATTERN = /@import\b|expression\s*\(|url\s*\(\s*["']?\s*(?:https?:|\/\/|javascript:|data\s*:\s*text\/html)/i;
const SVG_ROOT_PATTERN = /<\s*(?:[a-z0-9_-]+:)?svg\b/i;

function startsWithBytes(bytes: Uint8Array, prefix: Uint8Array, offset = 0): boolean {
  if (bytes.byteLength < offset + prefix.byteLength) return false;
  for (let i = 0; i < prefix.byteLength; i += 1) {
    if (bytes[offset + i] !== prefix[i]) return false;
  }
  return true;
}

/**
 * Computes lowercase hex SHA-256 checksum via Web Crypto (Workers & Node compatible).
 */
async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  const hashBytes = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < hashBytes.length; i += 1) {
    hex += hashBytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

/**
 * Detects raster MIME type exclusively from binary magic bytes.
 */
export function detectRasterMimeFromMagic(bytes: Uint8Array): Exclude<AllowedArtworkMime, 'image/svg+xml'> | null {
  if (startsWithBytes(bytes, PNG_MAGIC)) return 'image/png';
  if (startsWithBytes(bytes, JPEG_MAGIC)) return 'image/jpeg';
  if (startsWithBytes(bytes, RIFF_MAGIC, 0) && startsWithBytes(bytes, WEBP_MAGIC, 8)) {
    return 'image/webp';
  }
  return null;
}

function stripFileExtension(name: string): string {
  const dotIdx = name.lastIndexOf('.');
  if (dotIdx <= 0) return name;
  return name.slice(0, dotIdx);
}

/**
 * Sanitizes an untrusted filename to prevent path traversal, control chars,
 * header injection, and unsafe characters.
 */
export function sanitizeFilename(rawName: string, forcedExtension?: string): string {
  const base = (rawName || 'artwork').split(/[\\/]/).pop() ?? 'artwork';
  const normalized = base
    .replace(/[\u0000-\u001F\u007F<>:"/\\|?*;'`]/g, '_')
    .replace(/\.\.+/g, '_')
    .replace(/\s+/g, '_')
    .replace(/[^A-Za-z0-9._\-\p{L}\p{N}]/gu, '_')
    .replace(/_+/g, '_')
    .replace(/^[._-]+/, '')
    .trim();

  const ext = forcedExtension
    ? forcedExtension.startsWith('.')
      ? forcedExtension.toLowerCase()
      : `.${forcedExtension.toLowerCase()}`
    : '';

  const fallbackStem = normalized || 'artwork';
  const stem = ext
    ? stripFileExtension(fallbackStem).replace(/\./g, '_').replace(/[._-]+$/, '') || 'artwork'
    : fallbackStem;
  const maxStemLen = Math.max(8, MAX_FILENAME_LENGTH - ext.length);
  const clampedStem = stem.length > maxStemLen ? stem.slice(0, maxStemLen) : stem;
  return `${clampedStem}${ext}`;
}

function buildContentDisposition(safeName: string): string {
  const asciiFallback = safeName.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_') || 'artwork';
  if (asciiFallback === safeName) {
    return `attachment; filename="${asciiFallback}"`;
  }
  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(safeName)}`;
}

/**
 * Sanitizes orderId before embedding into an R2 storage key path.
 */
export function sanitizeOrderId(rawOrderId: string): string {
  const cleaned = (rawOrderId || 'order')
    .replace(/[^A-Za-z0-9_-]/g, '')
    .slice(0, MAX_ORDER_ID_LENGTH);
  return cleaned || 'order';
}

export type SvgCheckResult =
  | { ok: true }
  | { ok: false; code: 'invalid_signature' | 'unsafe_svg'; message: string };

/**
 * Inspects decoded UTF-8 SVG content to ensure it is a static SVG root
 * with no executable scripts, active tags, event handlers, DTD/entities,
 * dangerous URL schemes, or external resource fetches.
 */
export function inspectSvgSafety(bytes: Uint8Array): SvgCheckResult {
  // Reject binary null bytes inside text SVG payloads
  for (let i = 0; i < bytes.byteLength; i += 1) {
    if (bytes[i] === 0x00) {
      return {
        ok: false,
        code: 'invalid_signature',
        message: 'Файл містить некоректні бінарні байти для SVG.',
      };
    }
  }

  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return {
      ok: false,
      code: 'invalid_signature',
      message: 'SVG-файл повинен бути у кодуванні UTF-8.',
    };
  }

  // Strip UTF-8 BOM and leading whitespace
  const trimmed = text.replace(/^\uFEFF/, '').trimStart();

  // Fast check for DTD / XXE before inspecting root
  if (SVG_DTD_OR_ENTITY_PATTERN.test(trimmed)) {
    return {
      ok: false,
      code: 'unsafe_svg',
      message: 'SVG містить заборонені інструкції DOCTYPE/ENTITY.',
    };
  }

  // Verify the file actually starts with XML prolog, comments, or <svg
  const withoutProlog = trimmed
    .replace(/^<\?xml[\s\S]*?\?>\s*/i, '')
    .replace(/^(?:<!--[\s\S]*?-->\s*)+/, '');

  if (!SVG_ROOT_PATTERN.test(withoutProlog) || !withoutProlog.startsWith('<')) {
    return {
      ok: false,
      code: 'invalid_signature',
      message: 'Вміст файлу не є коректним SVG-зображенням.',
    };
  }

  // Decode common HTML/XML numeric entities in case of attribute obfuscation
  const normalizedForScan = trimmed
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 0x110000
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#([0-9]+);?/g, (_, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000
        ? String.fromCodePoint(code)
        : '';
    });

  if (
    ACTIVE_SVG_TAG_PATTERN.test(normalizedForScan) ||
    SVG_EVENT_HANDLER_PATTERN.test(normalizedForScan) ||
    SVG_DANGEROUS_SCHEME_PATTERN.test(normalizedForScan) ||
    SVG_EXTERNAL_REF_PATTERN.test(normalizedForScan) ||
    SVG_DANGEROUS_CSS_PATTERN.test(normalizedForScan)
  ) {
    return {
      ok: false,
      code: 'unsafe_svg',
      message: 'SVG містить потенційно небезпечні теги, обробники подій або зовнішні посилання.',
    };
  }

  return { ok: true };
}

export interface ProcessArtworkOptions {
  side: GarmentSide;
  orderId: string;
  env?: Pick<Env, 'ARTWORKS_BUCKET'>;
  maxBytes?: number;
  /** Set false to reject all SVG uploads outright on the server. */
  allowSvg?: boolean;
}

function buildR2Key(orderId: string, side: GarmentSide, safeFileName: string): string {
  const safeOrderId = sanitizeOrderId(orderId);
  return `orders/${safeOrderId}/${side}-${safeFileName}`;
}

function hasSvgHint(fileName: string, claimedMime: string): boolean {
  const lowerMime = claimedMime.split(';')[0].trim().toLowerCase();
  const lowerName = fileName.trim().toLowerCase();
  return lowerMime === 'image/svg+xml' || lowerName.endsWith('.svg');
}

function areMimesCompatible(claimedMime: string, detectedMime: AllowedArtworkMime): boolean {
  const norm = claimedMime.split(';')[0].trim().toLowerCase();
  if (!norm || norm === 'application/octet-stream') return true;
  if (norm === 'image/jpg' && detectedMime === 'image/jpeg') return true;
  return norm === detectedMime;
}

/**
 * Validates artwork size, real binary magic bytes (PNG/JPEG/WebP), and SVG safety.
 * Does not touch storage; safe to reuse independently in tests and route handlers.
 */
export async function verifyArtworkBytes(
  bytes: Uint8Array,
  meta: {
    name: string;
    claimedMime?: string;
    side: GarmentSide;
    maxBytes?: number;
    allowSvg?: boolean;
  }
): Promise<
  | { ok: true; info: VerifiedFileInfo }
  | { ok: false; side: GarmentSide; code: Exclude<FileProcessResult & { ok: false }, never>['code']; message: string }
> {
  const maxBytes = meta.maxBytes ?? MAX_ARTWORK_FILE_BYTES;
  const allowSvg = meta.allowSvg ?? true;
  const claimedMime = meta.claimedMime ?? '';

  if (bytes.byteLength <= 0) {
    return {
      ok: false,
      side: meta.side,
      code: 'empty',
      message: 'Завантажений файл порожній.',
    };
  }

  if (bytes.byteLength > maxBytes) {
    const maxMb = (maxBytes / (1024 * 1024)).toFixed(0);
    return {
      ok: false,
      side: meta.side,
      code: 'too_large',
      message: `Файл завеликий. Максимально дозволений розмір — ${maxMb} МБ.`,
    };
  }

  let verifiedMime: AllowedArtworkMime | null = detectRasterMimeFromMagic(bytes);

  if (!verifiedMime) {
    // Check if the upload appears to be SVG text
    const sampleText = new TextDecoder('utf-8', { fatal: false })
      .decode(bytes.subarray(0, Math.min(512, bytes.byteLength)))
      .trimStart();
    const looksLikeSvg =
      hasSvgHint(meta.name, claimedMime) ||
      sampleText.startsWith('<svg') ||
      (sampleText.startsWith('<?xml') && sampleText.toLowerCase().includes('<svg'));

    if (looksLikeSvg) {
      if (!allowSvg) {
        return {
          ok: false,
          side: meta.side,
          code: 'svg_disallowed',
          message: 'SVG-файли тимчасово вимкнені. Завантажте PNG, JPEG або WebP.',
        };
      }

      const svgCheck = inspectSvgSafety(bytes);
      if (!svgCheck.ok) {
        return {
          ok: false,
          side: meta.side,
          code: svgCheck.code,
          message: svgCheck.message,
        };
      }

      verifiedMime = 'image/svg+xml';
    }
  }

  if (!verifiedMime) {
    return {
      ok: false,
      side: meta.side,
      code: 'invalid_signature',
      message: 'Непідтримуваний або пошкоджений формат файлу. Дозволені PNG, JPEG, WebP або безпечний SVG.',
    };
  }

  if (!areMimesCompatible(claimedMime, verifiedMime)) {
    return {
      ok: false,
      side: meta.side,
      code: 'mime_mismatch',
      message: 'Тип файлу не відповідає його реальному вмісту.',
    };
  }

  const extension = MIME_TO_EXTENSION[verifiedMime];
  const safeName = sanitizeFilename(meta.name, extension);
  const sha256 = await computeSha256Hex(bytes);

  return {
    ok: true,
    info: {
      side: meta.side,
      originalName: (meta.name || safeName).slice(0, 180),
      safeName,
      mimeType: verifiedMime,
      extension,
      sizeBytes: bytes.byteLength,
      isVector: verifiedMime === 'image/svg+xml',
      sha256,
    },
  };
}

/**
 * Validates an uploaded File and persists the original into Cloudflare R2 under
 * `orders/{orderId}/{side}-{safeName}` when `env.ARTWORKS_BUCKET` is bound.
 * If R2 is not configured, returns a safe metadata-only fallback without throwing.
 */
export async function processAndStoreArtwork(
  file: File,
  options: ProcessArtworkOptions
): Promise<FileProcessResult> {
  const maxBytes = options.maxBytes ?? MAX_ARTWORK_FILE_BYTES;

  // Guard before reading the full body into Worker memory
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return {
      ok: false,
      side: options.side,
      code: 'empty',
      message: 'Завантажений файл порожній.',
    };
  }

  if (file.size > maxBytes) {
    const maxMb = (maxBytes / (1024 * 1024)).toFixed(0);
    return {
      ok: false,
      side: options.side,
      code: 'too_large',
      message: `Файл завеликий. Максимально дозволений розмір — ${maxMb} МБ.`,
    };
  }

  const arrayBuffer = await file.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);

  const verified = await verifyArtworkBytes(bytes, {
    name: file.name,
    claimedMime: file.type,
    side: options.side,
    maxBytes,
    allowSvg: options.allowSvg,
  });

  if (!verified.ok) {
    return verified;
  }

  const info = verified.info;
  const bucket = options.env?.ARTWORKS_BUCKET;

  if (!bucket) {
    return {
      ok: true,
      file: {
        ...info,
        stored: false,
        storage: 'none',
        key: null,
        fallbackReason: 'r2_not_bound',
      },
    };
  }

  const key = buildR2Key(options.orderId, options.side, info.safeName);

  try {
    await bucket.put(key, bytes, {
      httpMetadata: {
        contentType: info.mimeType,
        contentDisposition: buildContentDisposition(info.safeName),
        cacheControl: 'private, max-age=31536000, immutable',
      },
      customMetadata: {
        orderId: sanitizeOrderId(options.orderId),
        side: options.side,
        originalName: info.safeName,
        verifiedMime: info.mimeType,
        sizeBytes: String(info.sizeBytes),
        sha256: info.sha256,
        nosniff: 'true',
      },
    });

    return {
      ok: true,
      file: {
        ...info,
        stored: true,
        storage: 'r2',
        key,
      },
    };
  } catch {
    return {
      ok: false,
      side: options.side,
      code: 'storage_error',
      message: 'Не вдалося зберегти макет у сховищі R2.',
    };
  }
}

/**
 * Convenience helper to validate & store optional front/back artwork files in one call.
 */
export async function processOrderArtworks(params: {
  orderId: string;
  files: Partial<Record<GarmentSide, File | null | undefined>>;
  env?: Pick<Env, 'ARTWORKS_BUCKET'>;
  maxBytes?: number;
  allowSvg?: boolean;
}): Promise<{
  ok: boolean;
  stored: Partial<Record<GarmentSide, Extract<FileProcessResult, { ok: true }>['file']>>;
  errors: Extract<FileProcessResult, { ok: false }>[];
}> {
  const stored: Partial<Record<GarmentSide, Extract<FileProcessResult, { ok: true }>['file']>> = {};
  const errors: Extract<FileProcessResult, { ok: false }>[] = [];

  for (const side of ['front', 'back'] as const) {
    const file = params.files[side];
    if (!file) continue;

    const result = await processAndStoreArtwork(file, {
      side,
      orderId: params.orderId,
      env: params.env,
      maxBytes: params.maxBytes,
      allowSvg: params.allowSvg,
    });

    if (result.ok) {
      stored[side] = result.file;
    } else {
      errors.push(result);
    }
  }

  return {
    ok: errors.length === 0,
    stored,
    errors,
  };
}
