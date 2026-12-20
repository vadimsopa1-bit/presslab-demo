import type {
  ArtworkPrintPayload,
  Env,
  GarmentSide,
  ServerPricingResult,
  ValidatedOrderPayload,
} from './types';

export const TELEGRAM_API_ORIGIN = 'https://api.telegram.org';
export const DEFAULT_TELEGRAM_MAX_DOC_BYTES = 50 * 1024 * 1024; // 50 MB Bot API limit
export const DEFAULT_TELEGRAM_TEXT_TIMEOUT_MS = 12_000;
export const DEFAULT_TELEGRAM_FILE_TIMEOUT_MS = 25_000;
const MAX_TELEGRAM_TEXT_LENGTH = 4_000;
const MAX_CAPTION_LENGTH = 1_000;

export interface TelegramUploadFile {
  file?: File | null;
  bytes?: Uint8Array | null;
  fileName: string;
  mimeType?: string;
  storageKey?: string | null;
  publicUrl?: string | null;
}

export interface TelegramOrderNotificationInput {
  orderId: string;
  order: ValidatedOrderPayload;
  pricing: ServerPricingResult;
  /** Clean print-ready PNG/artwork files (sent uncompressed via sendDocument). */
  printFiles?: Partial<Record<GarmentSide, TelegramUploadFile | null | undefined>>;
  /** Garment mockup/preview images (`mockup_front`, `mockup_back`) sent separately via sendDocument. */
  mockupFiles?: Partial<Record<GarmentSide, TelegramUploadFile | null | undefined>>;
  maxDocumentBytes?: number;
  textTimeoutMs?: number;
  fileTimeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export type TelegramResult =
  | {
      ok: true;
      messageId?: number;
      documentIds: string[];
      sentFiles: string[];
      skippedFiles: string[];
    }
  | {
      ok: false;
      error: string;
      partialMessageId?: number;
    };

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function scrubToken(message: string, token: string): string {
  if (!token) return message;
  return message.split(token).join('[redacted]').slice(0, 400);
}

function sanitizeTelegramFileName(rawName: string): string {
  const base = (rawName || 'file.png').split(/[\\/]/).pop() ?? 'file.png';
  const cleaned = base
    .replace(/[\u0000-\u001F\u007F<>:"/\\|?*;'`]/g, '_')
    .replace(/\s+/g, '_')
    .trim();
  const safe = cleaned.replace(/^[._-]+/, '') || 'file.png';
  return safe.length > 120 ? safe.slice(safe.length - 120) : safe;
}

function isSafeHttpUrl(rawUrl: string | null | undefined): rawUrl is string {
  if (typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function hasRequestedEdits(print: ArtworkPrintPayload | null): boolean {
  if (!print) return false;
  if (print.knockout?.enabled && print.knockout.strength > 0) return true;
  if (print.vignette && print.vignette.shape !== 'off' && print.vignette.strength > 0) return true;
  if (print.upscale && print.upscale.factor > 1 && print.upscale.engine === 'classic') return true;
  return false;
}

export function getPrintFileStatusBadge(
  print: ArtworkPrintPayload | null
): 'EDITED' | 'RAW_UNPROCESSED' | 'ORIGINAL' {
  if (!hasRequestedEdits(print)) return 'ORIGINAL';
  return print?.processed === true ? 'EDITED' : 'RAW_UNPROCESSED';
}

function formatPrintSpecsHtml(label: string, print: ArtworkPrintPayload | null): string | null {
  if (!print) return null;
  const mods: string[] = [];
  if (print.knockout?.enabled) mods.push(`виріз фону (${Math.round(print.knockout.knockedOutPct)}%)`);
  if (print.vignette && print.vignette.shape !== 'off' && print.vignette.strength > 0) {
    mods.push(`віньєтка ${escapeHtml(print.vignette.shape)} ${Math.round(print.vignette.strength)}%`);
  }
  if (print.upscale && print.upscale.factor > 1) {
    mods.push(`апскейл ${print.upscale.factor}x`);
  }

  const badge = getPrintFileStatusBadge(print);
  const badgeHtml =
    badge === 'EDITED'
      ? ' [EDITED PNG]'
      : badge === 'RAW_UNPROCESSED'
        ? ' <b>[RAW / НЕ ОБРОБЛЕНО]</b>'
        : '';

  const sizeInfo = `${print.widthMm}×${print.heightMm} мм`;
  const dpiInfo = `${print.dpi} DPI (${escapeHtml(print.status)})`;
  const modsLine = mods.length > 0 ? ` · ${mods.join(', ')}` : '';
  return `• <b>${label}:</b> ${escapeHtml(print.fileName)}${badgeHtml} — ${sizeInfo}, ${dpiInfo}${modsLine}`;
}

export function formatOrderCardHtml(params: {
  orderId: string;
  order: ValidatedOrderPayload;
  pricing: ServerPricingResult;
}): string {
  const { orderId, order, pricing } = params;
  const lines: string[] = [
    `<b>Нове замовлення PRESSLAB #${escapeHtml(orderId)}</b>`,
    '',
  ];

  if (pricing.priceMismatch) {
    lines.push(
      `<b>УВАГА:</b> розбіжність ціни! Клієнт: ${pricing.clientTotalUah ?? '—'} грн → Сервер: <b>${pricing.totalUah} грн</b>`
    );
    lines.push('');
  }

  const garmentTitle = order.garment.label ?? (order.garment.type === 'longsleeve' ? 'Лонгслів' : 'Футболка');
  const colorLabel = order.garment.blankColorLabel ?? order.garment.blankColor;
  const sidesLabel =
    order.garment.sidesLabel ??
    (pricing.printCount === 2 ? 'Перед + Спина' : pricing.activeSides[0] === 'back' ? 'Спина' : 'Груди');

  lines.push(`<b>Виріб:</b> ${escapeHtml(garmentTitle)} (${escapeHtml(order.garment.type)})`);
  lines.push(`<b>Розмір / Колір:</b> ${escapeHtml(order.garment.size)} · ${escapeHtml(colorLabel)}`);
  lines.push(`<b>Сторони:</b> ${escapeHtml(sidesLabel)} (${pricing.printCount} шт.)`);
  lines.push(`<b>Тираж:</b> ${pricing.quantity} шт.`);
  lines.push(
    `<b>Серверна ціна:</b> ${pricing.unitUah} грн/шт. (знижка ${pricing.discountPct}%) = <b>${pricing.totalUah} грн</b>`
  );

  const frontSpec = formatPrintSpecsHtml('Перед (print)', order.prints.front);
  const backSpec = formatPrintSpecsHtml('Спина (print)', order.prints.back);
  if (frontSpec || backSpec) {
    lines.push('');
    lines.push('<b>Макети:</b>');
    if (frontSpec) lines.push(frontSpec);
    if (backSpec) lines.push(backSpec);
  }

  lines.push('');
  lines.push('<b>Контакти та доставка:</b>');
  lines.push(`• Ім’я: ${escapeHtml(order.customer.contactName)}`);
  lines.push(`• Телефон: ${escapeHtml(order.customer.phone)}`);
  lines.push(`• Email: ${escapeHtml(order.customer.email)}`);

  const deliveryLabelMap: Record<string, string> = {
    np_branch: 'Нова пошта — відділення',
    np_locker: 'Нова пошта — поштомат',
    np_courier: 'Нова пошта — кур’єр',
    ukrposhta: 'Укрпошта — відділення',
    pickup: 'Самовивіз (Київ, вул. Січових Стрільців, 42)',
  };
  const paymentLabelMap: Record<string, string> = {
    full: 'Повна оплата (картка / переказ)',
    prepay: `Передплата 50% (${Math.ceil(pricing.totalUah / 2)} грн)`,
    cod: 'Накладений платіж (післяплата)',
  };

  if (order.delivery_method) {
    const methodLabel = deliveryLabelMap[order.delivery_method] ?? order.delivery_method;
    lines.push(`• Доставка: ${escapeHtml(methodLabel)}`);
    const detailParts = [
      order.delivery_details?.city,
      order.delivery_details?.branchOrLocker,
      order.delivery_details?.address,
    ]
      .map((part) => (typeof part === 'string' ? part.trim() : ''))
      .filter(Boolean);
    if (order.delivery_method !== 'pickup' && detailParts.length > 0) {
      lines.push(`• Адреса / відділення: ${escapeHtml(detailParts.join(', '))}`);
    }
  } else if (order.customer.deliveryOrCity) {
    lines.push(`• Доставка / місто: ${escapeHtml(order.customer.deliveryOrCity)}`);
  }

  if (order.payment_method) {
    const payLabel = paymentLabelMap[order.payment_method] ?? order.payment_method;
    lines.push(`• Оплата: ${escapeHtml(payLabel)}`);
  }

  if (order.customer.comment) {
    lines.push(`• Коментар: ${escapeHtml(order.customer.comment)}`);
  }

  const text = lines.join('\n');
  if (text.length <= MAX_TELEGRAM_TEXT_LENGTH) return text;
  return `${text.slice(0, MAX_TELEGRAM_TEXT_LENGTH - 3)}...`;
}

interface TelegramApiResponse {
  ok?: boolean;
  description?: string;
  result?: {
    message_id?: number;
    document?: {
      file_id?: string;
    };
  };
}

async function sendMessageRequest(params: {
  botBaseUrl: string;
  token: string;
  chatId: string;
  text: string;
  replyToMessageId?: number;
  timeoutMs: number;
  fetchFn: typeof fetch;
}): Promise<{ ok: true; messageId?: number } | { ok: false; error: string }> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), params.timeoutMs);

  try {
    const response = await params.fetchFn(`${params.botBaseUrl}/sendMessage`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        chat_id: params.chatId,
        text: params.text.slice(0, MAX_TELEGRAM_TEXT_LENGTH),
        parse_mode: 'HTML',
        disable_web_page_preview: true,
        ...(params.replyToMessageId ? { reply_to_message_id: params.replyToMessageId } : {}),
      }),
      signal: controller.signal,
    });

    const json = (await response.json().catch(() => null)) as TelegramApiResponse | null;
    if (!response.ok || !json?.ok) {
      const desc = json?.description
        ? scrubToken(json.description, params.token)
        : `Telegram sendMessage повернув HTTP ${response.status}.`;
      return { ok: false, error: desc };
    }

    return { ok: true, messageId: json.result?.message_id };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { ok: false, error: 'Таймаут надсилання картки замовлення в Telegram.' };
    }
    const msg = err instanceof Error ? err.message : 'Помилка мережі при надсиланні в Telegram.';
    return { ok: false, error: scrubToken(msg, params.token) };
  } finally {
    globalThis.clearTimeout(timer);
  }
}

async function sendDocumentRequest(params: {
  botBaseUrl: string;
  token: string;
  chatId: string;
  bytes: Uint8Array;
  fileName: string;
  mimeType: string;
  caption: string;
  replyToMessageId?: number;
  timeoutMs: number;
  fetchFn: typeof fetch;
}): Promise<{ ok: true; documentId?: string } | { ok: false; error: string }> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), params.timeoutMs);

  try {
    const safeName = sanitizeTelegramFileName(params.fileName);
    const copy = new Uint8Array(params.bytes.byteLength);
    copy.set(params.bytes);
    const blob = new Blob([copy.buffer], { type: params.mimeType || 'application/octet-stream' });

    const formData = new FormData();
    formData.append('chat_id', params.chatId);
    formData.append('document', blob, safeName);
    formData.append('caption', params.caption.slice(0, MAX_CAPTION_LENGTH));
    formData.append('parse_mode', 'HTML');
    if (params.replyToMessageId) {
      formData.append('reply_to_message_id', String(params.replyToMessageId));
    }

    const response = await params.fetchFn(`${params.botBaseUrl}/sendDocument`, {
      method: 'POST',
      body: formData,
      signal: controller.signal,
    });

    const json = (await response.json().catch(() => null)) as TelegramApiResponse | null;
    if (!response.ok || !json?.ok) {
      const desc = json?.description
        ? scrubToken(json.description, params.token)
        : `Telegram sendDocument повернув HTTP ${response.status}.`;
      return { ok: false, error: desc };
    }

    return { ok: true, documentId: json.result?.document?.file_id };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { ok: false, error: `Таймаут відправки файлу (${params.fileName}) у Telegram.` };
    }
    const msg = err instanceof Error ? err.message : 'Помилка мережі при відправці файлу в Telegram.';
    return { ok: false, error: scrubToken(msg, params.token) };
  } finally {
    globalThis.clearTimeout(timer);
  }
}

async function resolveUploadBytes(item: TelegramUploadFile): Promise<Uint8Array | null> {
  if (item.bytes instanceof Uint8Array) return item.bytes;
  if (item.file) {
    const ab = await item.file.arrayBuffer();
    return new Uint8Array(ab);
  }
  return null;
}

function buildSkippedAttachmentNote(params: {
  orderId: string;
  label: string;
  item: TelegramUploadFile;
  reason: string;
}): string {
  const parts = [
    `<b>#${escapeHtml(params.orderId)} · ${escapeHtml(params.label)}</b>: ${escapeHtml(params.reason)}`,
    `Файл: ${escapeHtml(sanitizeTelegramFileName(params.item.fileName))}`,
  ];
  if (isSafeHttpUrl(params.item.publicUrl)) {
    parts.push(`Посилання: ${escapeHtml(params.item.publicUrl.trim())}`);
  } else if (params.item.storageKey) {
    parts.push(`Ключ R2: <code>${escapeHtml(params.item.storageKey)}</code>`);
  }
  return parts.join('\n');
}

/**
 * Sends order summary card + uncompressed print PNGs (front/back) + separate mockup
 * previews (`mockup_front`, `mockup_back`) via Telegram Bot API `sendDocument`.
 * Returns `{ ok: true, ... } | { ok: false, error }` without leaking bot token.
 */
export async function sendOrderToTelegram(
  env: Pick<Env, 'TELEGRAM_BOT_TOKEN' | 'TELEGRAM_CHAT_ID'>,
  input: TelegramOrderNotificationInput
): Promise<TelegramResult> {
  const token = typeof env.TELEGRAM_BOT_TOKEN === 'string' ? env.TELEGRAM_BOT_TOKEN.trim() : '';
  const chatId = typeof env.TELEGRAM_CHAT_ID === 'string' ? env.TELEGRAM_CHAT_ID.trim() : '';

  if (!token || !chatId) {
    return {
      ok: false,
      error: 'Не налаштовано TELEGRAM_BOT_TOKEN або TELEGRAM_CHAT_ID.',
    };
  }

  const botBaseUrl = `${TELEGRAM_API_ORIGIN}/bot${token}`;
  const fetchFn: typeof fetch =
    input.fetchImpl ?? ((...args) => globalThis.fetch(...args));
  const maxDocBytes = input.maxDocumentBytes ?? DEFAULT_TELEGRAM_MAX_DOC_BYTES;
  const textTimeoutMs = input.textTimeoutMs ?? DEFAULT_TELEGRAM_TEXT_TIMEOUT_MS;
  const fileTimeoutMs = input.fileTimeoutMs ?? DEFAULT_TELEGRAM_FILE_TIMEOUT_MS;

  const cardText = formatOrderCardHtml({
    orderId: input.orderId,
    order: input.order,
    pricing: input.pricing,
  });

  const textRes = await sendMessageRequest({
    botBaseUrl,
    token,
    chatId,
    text: cardText,
    timeoutMs: textTimeoutMs,
    fetchFn,
  });

  if (!textRes.ok) {
    return { ok: false, error: textRes.error };
  }

  const messageId = textRes.messageId;
  const sentFiles: string[] = [];
  const skippedFiles: string[] = [];
  const documentIds: string[] = [];
  const errors: string[] = [];

  const queue: Array<{ key: string; label: string; item: TelegramUploadFile }> = [];

  // 1) Clean print files (uncompressed PNG/artwork)
  for (const side of ['front', 'back'] as const) {
    const item = input.printFiles?.[side];
    if (!item) continue;
    const baseLabel = side === 'front' ? 'Макет для друку (ПЕРЕД)' : 'Макет для друку (СПИНА)';
    const badge = getPrintFileStatusBadge(input.order.prints[side]);
    const label =
      badge === 'EDITED'
        ? `${baseLabel} [EDITED PNG]`
        : badge === 'RAW_UNPROCESSED'
          ? `${baseLabel} ⚠️ [RAW / НЕ ОБРОБЛЕНО]`
          : baseLabel;
    queue.push({
      key: `print_${side}`,
      label,
      item,
    });
  }

  // 2) Mockups / previews sent separately (`mockup_front`, `mockup_back`)
  for (const side of ['front', 'back'] as const) {
    const item = input.mockupFiles?.[side];
    if (!item) continue;
    queue.push({
      key: `mockup_${side}`,
      label: side === 'front' ? 'Мокап / прев’ю (ПЕРЕД)' : 'Мокап / прев’ю (СПИНА)',
      item,
    });
  }

  for (const entry of queue) {
    const sizeHint = entry.item.bytes?.byteLength ?? entry.item.file?.size ?? 0;

    if (sizeHint > maxDocBytes) {
      const limitMb = (maxDocBytes / (1024 * 1024)).toFixed(0);
      const note = buildSkippedAttachmentNote({
        orderId: input.orderId,
        label: entry.label,
        item: entry.item,
        reason: `файл перевищує ліміт Telegram (${limitMb} МБ)`,
      });
      await sendMessageRequest({
        botBaseUrl,
        token,
        chatId,
        text: note,
        replyToMessageId: messageId,
        timeoutMs: textTimeoutMs,
        fetchFn,
      });
      skippedFiles.push(entry.key);
      continue;
    }

    const bytes = await resolveUploadBytes(entry.item);
    if (!bytes || bytes.byteLength === 0) {
      if (isSafeHttpUrl(entry.item.publicUrl) || entry.item.storageKey) {
        const note = buildSkippedAttachmentNote({
          orderId: input.orderId,
          label: entry.label,
          item: entry.item,
          reason: 'бінарний файл не передано, див. посилання/ключ сховища',
        });
        await sendMessageRequest({
          botBaseUrl,
          token,
          chatId,
          text: note,
          replyToMessageId: messageId,
          timeoutMs: textTimeoutMs,
          fetchFn,
        });
      }
      skippedFiles.push(entry.key);
      continue;
    }

    if (bytes.byteLength > maxDocBytes) {
      const limitMb = (maxDocBytes / (1024 * 1024)).toFixed(0);
      const note = buildSkippedAttachmentNote({
        orderId: input.orderId,
        label: entry.label,
        item: entry.item,
        reason: `файл перевищує ліміт Telegram (${limitMb} МБ)`,
      });
      await sendMessageRequest({
        botBaseUrl,
        token,
        chatId,
        text: note,
        replyToMessageId: messageId,
        timeoutMs: textTimeoutMs,
        fetchFn,
      });
      skippedFiles.push(entry.key);
      continue;
    }

    const docRes = await sendDocumentRequest({
      botBaseUrl,
      token,
      chatId,
      bytes,
      fileName: entry.item.fileName,
      mimeType: entry.item.mimeType ?? entry.item.file?.type ?? 'image/png',
      caption: `#${escapeHtml(input.orderId)} · ${escapeHtml(entry.label)}`,
      replyToMessageId: messageId,
      timeoutMs: fileTimeoutMs,
      fetchFn,
    });

    if (!docRes.ok) {
      errors.push(`${entry.key}: ${docRes.error}`);
      continue;
    }

    sentFiles.push(entry.key);
    if (docRes.documentId) documentIds.push(docRes.documentId);
  }

  if (errors.length > 0) {
    return {
      ok: false,
      partialMessageId: messageId,
      error: scrubToken(errors.join('; '), token),
    };
  }

  return {
    ok: true,
    messageId,
    documentIds,
    sentFiles,
    skippedFiles,
  };
}
