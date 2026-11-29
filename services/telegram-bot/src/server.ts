/**
 * Musikschule CMS Bielefeld — Telegram Admin Bot
 *
 * HTTPS server on port 8443 (Telegram-supported).
 * Uses the same Let's Encrypt certs as the main nginx site.
 *
 * Flow overview:
 *   text message   → history-aware AGY call → chat reply OR diff+confirm
 *   voice message  → AssemblyAI transcription → show transcript → same as text
 *   photo/document → validate → WebP asset → AGY content reference → confirm/deploy
 *   /command       → instant handler (no AGY)
 *   callback_query → confirm (deploy) or cancel (rollback)
 */
import https from 'node:https';
import {
  chmodSync,
  chownSync,
  closeSync,
  constants,
  fstatSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { IncomingMessage, ServerResponse } from 'node:http';
import { config } from './config.ts';
import * as bot from './bot.ts';
import { buildCmsPrompt, buildPrompt, runAgy, extractChatResponse } from './agy.ts';
import { handleCmsHttp, validateCmsConfig } from './cms-http.ts';
import {
  CmsError,
  discardCmsMedia,
  initializeCms,
  publishCms,
  readPublished,
  stageCmsImage,
  validateCmsContent,
} from './cms-store.ts';
import {
  getDiff,
  hasDisallowedFilesChanged,
  onlyAllowedFilesChanged,
  isWorkspaceReadyForAgent,
  rollback,
  commitAndRebuild,
  getRecentLog,
} from './deploy.ts';
import { transcribeAudio } from './transcribe.ts';
import { addMessage, getHistory, clearHistory } from './history.ts';
import { authorizeFromContact, isUserAuthorized } from './auth.ts';
import {
  activateWebsiteImage,
  cleanupPreparedImages,
  discardPreparedImage,
  findPublishedImageUrl,
  prepareWebsiteImage,
} from './media.ts';
import type { PreparedWebsiteImage } from './media.ts';
import type { TelegramDocument, TelegramUpdate, PendingChange } from './types.ts';

// ── State ─────────────────────────────────────────────────────────────────────

const processedIds = new Set<number>();
let isBusy = false;
const pendingChanges = new Map<number, PendingChange>();
const pendingImages = new Map<number, { image: PreparedWebsiteImage; timeoutHandle: NodeJS.Timeout }>();
const PENDING_IMAGE_TIMEOUT_MS = 10 * 60 * 1000;
const MAX_AGENT_CONTENT_BYTES = 2 * 1024 * 1024;

// ── HTTPS Server ──────────────────────────────────────────────────────────────

function startServer(): void {
  let sslOptions: { cert: Buffer; key: Buffer };
  try {
    sslOptions = {
      cert: readFileSync(config.sslCert),
      key: readFileSync(config.sslKey),
    };
  } catch (err) {
    console.error('[server] Cannot read SSL certificates:', err);
    console.error('[server] cert:', config.sslCert);
    console.error('[server] key: ', config.sslKey);
    process.exit(1);
  }

  const server = https.createServer(sslOptions, handleRequest);

  server.listen(config.port, config.host, () => {
    console.log(`[server] Listening on https://${config.host}:${config.port}`);
    console.log(`[server] Allowed users: ${config.allowedUsers.join(', ') || 'NONE — check TELEGRAM_ALLOWED_USERS!'}`);
    console.log(`[server] Allowed phone self-auth entries: ${config.allowedPhones.length}`);
    console.log(`[server] AssemblyAI: ${config.assemblyAiKey ? 'configured ✓' : 'not set (voice disabled)'}`);
    void bot.setWebhook(config.webhookUrl).catch((err) => {
      console.error('[server] Failed to register Telegram webhook:', err);
    });
  });

  for (const sig of ['SIGTERM', 'SIGINT'] as const) {
    process.on(sig, () => {
      console.log(`[server] ${sig} received, shutting down…`);
      server.close(() => process.exit(0));
    });
  }
}

// ── Request router ────────────────────────────────────────────────────────────

function handleRequest(req: IncomingMessage, res: ServerResponse): void {
  if (handleCmsHttp(req, res)) return;

  if (req.method === 'GET' && req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, uptime: process.uptime() }));
    return;
  }

  if (req.method === 'POST' && req.url === '/api/telegram/webhook') {
    handleWebhook(req, res);
    return;
  }

  res.writeHead(404);
  res.end('Not found');
}

// ── Webhook handler ───────────────────────────────────────────────────────────

function handleWebhook(req: IncomingMessage, res: ServerResponse): void {
  const secret = req.headers['x-telegram-bot-api-secret-token'];
  if (secret !== config.webhookSecret) {
    console.warn('[webhook] Rejected request with invalid secret token');
    res.writeHead(403, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false }));
    return;
  }

  let body = '';
  req.on('data', (chunk: Buffer) => (body += chunk.toString()));
  req.on('end', () => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
    parseAndProcess(body).catch((err) => {
      console.error('[webhook] Unhandled error:', err);
    });
  });
}

async function parseAndProcess(rawBody: string): Promise<void> {
  let update: TelegramUpdate;
  try {
    update = JSON.parse(rawBody) as TelegramUpdate;
  } catch {
    console.error('[webhook] Failed to parse update JSON');
    return;
  }

  console.log(`[webhook] Accepted update ${update.update_id}`);

  if (processedIds.has(update.update_id)) return;
  processedIds.add(update.update_id);
  if (processedIds.size > 1000) {
    const first = processedIds.values().next().value!;
    processedIds.delete(first);
  }

  const msg = update.message;
  if (msg) {
    const chatId = msg.chat.id;

    if (!(await ensureAuthorizedMessage(msg))) {
      return;
    }

    if (msg.contact) {
      await bot.sendMessage(chatId, '✅ Zugang ist bereits aktiv. Schreib mir einfach, was ich an der Website ändern soll.', {
        remove_keyboard: true,
      });
    } else if (msg.text?.startsWith('/')) {
      await handleCommand(msg.text, chatId);
    } else if (msg.voice || msg.audio) {
      await handleVoice(chatId, msg.voice?.file_id ?? msg.audio!.file_id, msg.voice?.mime_type ?? msg.audio?.mime_type);
    } else if (msg.photo) {
      const caption = msg.caption?.trim() ?? '';
      await handlePhoto(chatId, msg.photo, caption);
    } else if (msg.document) {
      const caption = msg.caption?.trim() ?? '';
      await handleImageDocument(chatId, msg.document, caption);
    } else if (msg.text) {
      const pendingImage = takePendingImage(chatId);
      await processRequest(chatId, msg.text.trim(), pendingImage);
    }
  } else if (update.callback_query) {
    await handleCallback(update);
  }
}

async function ensureAuthorizedMessage(msg: NonNullable<TelegramUpdate['message']>): Promise<boolean> {
  const chatId = msg.chat.id;
  const userId = msg.from?.id;

  if (!userId) {
    await bot.sendContactAuthPrompt(chatId);
    return false;
  }

  if (isUserAuthorized(userId)) return true;

  if (msg.contact) {
    const result = authorizeFromContact(userId, msg.contact);
    if (result.ok) {
      console.log(`[auth] User ${userId} authorized through allowed phone contact`);
      await bot.sendMessage(
        chatId,
        '✅ Zugang freigeschaltet. Schreib mir jetzt einfach, was ich an der Website ändern soll.',
        { remove_keyboard: true },
      );
      return false;
    }

    console.log(`[auth] Contact auth rejected for user ${userId}: ${result.reason}`);
    const reason =
      result.reason === 'contact_not_self'
        ? 'Bitte teile deinen eigenen Telegram-Kontakt über den Button, nicht einen gespeicherten Kontakt.'
        : 'Diese Telefonnummer ist nicht für den Website-Bot freigeschaltet.';
    await bot.sendMessage(chatId, `🚫 Zugang verweigert.\n\n${reason}`, { remove_keyboard: true });
    return false;
  }

  console.log(`[webhook] Unauthorized user ${userId}`);
  await bot.sendContactAuthPrompt(chatId, userId);
  return false;
}

// ── Command handler ───────────────────────────────────────────────────────────

async function handleCommand(text: string, chatId: number): Promise<void> {
  const [cmd] = text.split(/\s+/);

  switch (cmd) {
    case '/start':
      await bot.sendMessage(
        chatId,
        `👋 <b>Musikschule Admin Bot</b>\n\n` +
          `Ich bin dein KI-Assistent für die Website-Verwaltung.\n\n` +
          `<b>Was ich kann:</b>\n` +
          `• Fragen zur Website beantworten\n` +
          `• Texte, Preise, Kontaktdaten ändern\n` +
          `• Sprachnachrichten verstehen (transkribiere und verarbeite sie)\n` +
          `• Bilder veröffentlichen oder ersetzen (Foto + Beschreibung)\n` +
          `${config.cmsOrigin ? '' : '• Screenshots analysieren\n'}\n` +
          `<b>Befehle:</b>\n` +
          `/help — diese Hilfe\n` +
          `/status — letzte Änderungen an der Website\n` +
          `/clear — Gesprächsverlauf löschen\n` +
          `/rollback — ausstehende Änderung verwerfen\n\n` +
          `Schreib einfach los — auf Russisch, Deutsch oder Englisch.`,
      );
      break;

    case '/help':
      await bot.sendMessage(
        chatId,
        `<b>Wie ich funktioniere:</b>\n\n` +
          `1. Schick mir eine Nachricht (Text, Sprache oder Bild)\n` +
          `2. Ich analysiere sie und antworte oder bereite eine Änderung vor\n` +
          `3. Bei Änderungen siehst du eine Vorschau (diff) und bestätigst\n` +
          (config.cmsOrigin
            ? `4. Nach deiner Bestätigung wird die Änderung direkt veröffentlicht\n\n`
            : `4. Die Website wird automatisch neu gebaut (~2-4 Min)\n\n`) +
          `<b>Beispiele:</b>\n` +
          `• "Какой сейчас номер телефона?" → ответ по текущему содержанию сайта\n` +
          `• "Измени телефон на 0521-123456" → покажу diff\n` +
          `• 🎤 Голосовое: "Добавь новость про летний концерт" → транскрибирую и выполню\n` +
          `• 📷 Foto + "Setze dieses Bild auf Aktuelles" → bereite Bild und Änderung zur Bestätigung vor` +
          (config.cmsOrigin ? '' : `\n• 📷 Скриншот + "Измени вот этот заголовок" → пойму контекст и изменю`),
      );
      break;

    case '/status': {
      if (config.cmsOrigin) {
        const { version } = readPublished();
        const pending = pendingChanges.has(chatId) ? '\n⏳ Eine Änderung wartet auf Bestätigung.' : '';
        await bot.sendMessage(chatId, `📋 <b>Veröffentlichte Website-Version ${version}</b>${pending}`);
        break;
      }
      try {
        const log = getRecentLog(5);
        await bot.sendMessage(chatId, `📋 <b>Letzte Änderungen:</b>\n\n<pre>${escapeHtml(log)}</pre>`);
      } catch {
        await bot.sendMessage(chatId, '❌ Konnte den Git-Log nicht lesen.');
      }
      break;
    }

    case '/clear':
      clearHistory(chatId);
      discardPendingImage(chatId);
      await bot.sendMessage(chatId, '🧹 Gesprächsverlauf gelöscht.');
      break;

    case '/rollback': {
      if (isBusy) {
        await bot.sendMessage(chatId, '⏳ Gerade läuft eine andere Aktion. Bitte warte.');
        return;
      }
      try {
        const pending = takePendingChange(chatId);
        if (pending) discardChange(pending);
        else if (!config.cmsOrigin) rollback();
        discardPendingImage(chatId);
        await bot.sendMessage(chatId, '↩️ Alle nicht übernommenen Änderungen wurden verworfen.');
      } catch {
        await bot.sendMessage(chatId, '❌ Rollback fehlgeschlagen. Prüfe die Server-Logs.');
      }
      break;
    }

    default:
      await bot.sendMessage(chatId, `❓ Unbekannter Befehl: <code>${escapeHtml(cmd)}</code>\nTipp: /help`);
  }
}

// ── Voice handler ─────────────────────────────────────────────────────────────

async function handleVoice(chatId: number, fileId: string, mimeType?: string): Promise<void> {
  if (!config.assemblyAiKey) {
    await bot.sendMessage(
      chatId,
      '🎤 Sprachnachrichten sind nicht aktiviert.\n' +
        'Setze <code>ASSEMBLYAI_API_KEY</code> in der .env-Datei.',
    );
    return;
  }

  if (isBusy) {
    await bot.sendMessage(chatId, '⏳ Gerade läuft eine andere Aktion. Bitte warte.');
    return;
  }

  try {
    await bot.sendRecordingTyping(chatId);

    // Download voice file from Telegram
    const fileInfo = await bot.getFile(fileId);
    const audioBuffer = await bot.downloadFile(fileInfo.file_path);

    // Determine extension: Telegram voice = .oga (OGG Opus)
    const ext = extname(fileInfo.file_path).replace('.', '') || (mimeType?.includes('mp4') ? 'mp4' : 'oga');

    await bot.sendTyping(chatId);
    const transcript = await transcribeAudio(audioBuffer, ext);

    if (!transcript.trim()) {
      await bot.sendMessage(chatId, '🎤 Konnte die Sprachnachricht nicht transkribieren. Bitte versuche es erneut.');
      return;
    }

    // Show transcript so user can verify
    await bot.sendMessage(chatId, `🎤 <i>Transkription:</i> "${escapeHtml(transcript)}"`);

    // Process as regular text
    await processRequest(chatId, transcript);
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error('[voice] Error:', errMsg);
    await bot.sendMessage(
      chatId,
      `❌ Fehler bei der Sprachverarbeitung:\n<pre>${escapeHtml(errMsg.slice(0, 200))}</pre>`,
    );
  }
}

// ── Photo handler ─────────────────────────────────────────────────────────────

async function handlePhoto(
  chatId: number,
  photos: NonNullable<import('./types.ts').TelegramMessage['photo']>,
  caption: string,
): Promise<void> {
  if (isBusy) {
    await bot.sendMessage(chatId, '⏳ Gerade läuft eine andere Aktion. Bitte warte.');
    return;
  }

  try {
    await bot.sendTyping(chatId);

    // Download the largest photo size
    const largest = photos.reduce((a, b) => (a.file_size ?? 0) > (b.file_size ?? 0) ? a : b);
    if ((largest.file_size ?? 0) > 15 * 1024 * 1024) {
      await bot.sendMessage(chatId, '❌ Das Bild ist größer als 15 MB. Bitte sende eine kleinere Datei.');
      return;
    }
    const image = await downloadAndPrepareImage(largest.file_id, largest.file_unique_id);
    await handlePreparedImage(chatId, image, caption);
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error('[photo] Error:', errMsg);
    await bot.sendMessage(
      chatId,
      `❌ Fehler bei der Bildverarbeitung:\n<pre>${escapeHtml(errMsg.slice(0, 200))}</pre>`,
    );
  }
}

async function handleImageDocument(
  chatId: number,
  document: TelegramDocument,
  caption: string,
): Promise<void> {
  if (!document.mime_type?.startsWith('image/')) {
    await bot.sendMessage(chatId, '❌ Bitte sende das Bild als Foto oder als JPEG-, PNG- bzw. WebP-Datei.');
    return;
  }
  if ((document.file_size ?? 0) > 15 * 1024 * 1024) {
    await bot.sendMessage(chatId, '❌ Das Bild ist größer als 15 MB. Bitte sende eine kleinere Datei.');
    return;
  }
  if (isBusy) {
    await bot.sendMessage(chatId, '⏳ Gerade läuft eine andere Aktion. Bitte warte.');
    return;
  }

  try {
    await bot.sendTyping(chatId);
    const image = await downloadAndPrepareImage(document.file_id, document.file_unique_id);
    await handlePreparedImage(chatId, image, caption);
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error('[document-image] Error:', errMsg);
    await bot.sendMessage(chatId, `❌ Fehler bei der Bildverarbeitung:\n<pre>${escapeHtml(errMsg.slice(0, 200))}</pre>`);
  }
}

async function downloadAndPrepareImage(fileId: string, uniqueId: string): Promise<PreparedWebsiteImage> {
  const fileInfo = await bot.getFile(fileId);
  const imageBuffer = await bot.downloadFile(fileInfo.file_path);
  return prepareWebsiteImage(imageBuffer, uniqueId);
}

async function handlePreparedImage(
  chatId: number,
  image: PreparedWebsiteImage,
  caption: string,
): Promise<void> {
  if (caption) {
    await processRequest(chatId, caption, image);
    return;
  }

  discardPendingImage(chatId);
  const timeoutHandle = setTimeout(async () => {
    pendingImages.delete(chatId);
    discardPreparedImage(image);
    await bot.sendMessage(chatId, '⏰ Das Bild wurde verworfen, weil keine Beschreibung gesendet wurde.');
  }, PENDING_IMAGE_TIMEOUT_MS);
  pendingImages.set(chatId, { image, timeoutHandle });
  await bot.sendMessage(
    chatId,
    '📷 Bild vorbereitet. Schreib mir jetzt innerhalb von 10 Minuten, wo es erscheinen oder welches Bild es ersetzen soll.',
  );
}

function takePendingImage(chatId: number): PreparedWebsiteImage | undefined {
  const pending = pendingImages.get(chatId);
  if (!pending) return undefined;
  clearTimeout(pending.timeoutHandle);
  pendingImages.delete(chatId);
  return pending.image;
}

function discardPendingImage(chatId: number): void {
  const pending = pendingImages.get(chatId);
  if (!pending) return;
  clearTimeout(pending.timeoutHandle);
  pendingImages.delete(chatId);
  discardPreparedImage(pending.image);
}

function takePendingChange(chatId: number): PendingChange | undefined {
  const pending = pendingChanges.get(chatId);
  if (!pending) return undefined;
  clearTimeout(pending.timeoutHandle);
  pendingChanges.delete(chatId);
  return pending;
}

function discardChange(pending: PendingChange): void {
  if (pending.cms) {
    if (pending.cms.mediaUrl) discardCmsMedia(pending.cms.mediaUrl);
    return;
  }
  rollback(pending.assetPaths);
}

// The agent can only replace the JSON file in the data directory. Its parent
// directories remain owned by the HTTPS bot user so the agent cannot swap them.
function writeCmsWorkspace(directory: string, content: Record<string, unknown>): string {
  const src = join(directory, 'src');
  const data = join(src, 'data');
  const contentPath = join(data, 'content.json');
  mkdirSync(src);
  mkdirSync(data);
  writeFileSync(contentPath, `${JSON.stringify(content, null, 2)}\n`, { mode: 0o600 });

  if (process.getuid?.() === 0) {
    chownSync(directory, 0, config.agyGid);
    chownSync(src, 0, config.agyGid);
    chownSync(data, config.agyUid, config.agyGid);
    chownSync(contentPath, config.agyUid, config.agyGid);
  }
  for (const path of [directory, src, data]) chmodSync(path, 0o750);
  return contentPath;
}

function readCmsProposal(path: string): Record<string, unknown> {
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.nlink !== 1 || stat.size > MAX_AGENT_CONTENT_BYTES) {
      throw new Error('Invalid content file returned by AGY');
    }
    return validateCmsContent(JSON.parse(readFileSync(fd, 'utf8')));
  } finally {
    closeSync(fd);
  }
}

function cmsPreviewDiff(previous: unknown, next: unknown, path = ''): string {
  if (isDeepStrictEqual(previous, next)) return '';
  if (previous && next && typeof previous === 'object' && typeof next === 'object'
      && Array.isArray(previous) === Array.isArray(next)) {
    const before = previous as Record<string, unknown>;
    const after = next as Record<string, unknown>;
    return Array.from(new Set([...Object.keys(before), ...Object.keys(after)]))
      .map((key) => cmsPreviewDiff(
        Object.hasOwn(before, key) ? before[key] : undefined,
        Object.hasOwn(after, key) ? after[key] : undefined,
        path ? `${path}.${key}` : key,
      ))
      .join('');
  }

  const formatLine = (sign: string, value: unknown): string => {
    if (value === undefined) return '';
    const text = typeof value === 'string' ? value : JSON.stringify(value);
    const label = `${path}: ${text}`.replace(/"/g, '„').replace(/\s+/g, ' ');
    return `${sign} {"text": "${label}"}\n`;
  };
  return formatLine('-', previous) + formatLine('+', next);
}

function hasCmsImageReference(value: unknown, url: string): boolean {
  if (!value || typeof value !== 'object') return false;
  return Object.entries(value).some(([key, child]) =>
    (['src', 'image', 'headerImage', 'backgroundImage', 'url'].includes(key) && child === url)
      || hasCmsImageReference(child, url),
  );
}

async function processCmsRequest(chatId: number, userText: string, image?: PreparedWebsiteImage): Promise<void> {
  const prior = takePendingChange(chatId);
  let directory: string | undefined;
  let mediaUrl: string | undefined;
  let keepMedia = false;
  isBusy = true;
  try {
    if (prior) discardChange(prior);
    addMessage(chatId, 'user', userText);
    await bot.sendTyping(chatId);

    const published = readPublished();
    directory = mkdtempSync(join(tmpdir(), 'musikschule-cms-'));
    const contentPath = writeCmsWorkspace(directory, published.content);
    if (image) mediaUrl = stageCmsImage(readFileSync(image.absolutePath)).url;

    const prompt = buildCmsPrompt(userText, getHistory(chatId), mediaUrl);
    const result = await runAgy(prompt, directory);
    if (!result.success) {
      await bot.sendMessage(chatId, formatAgyFailure(result.stderr));
      return;
    }

    const proposed = readCmsProposal(contentPath);
    const diff = cmsPreviewDiff(published.content, proposed);
    const chatResponse = extractChatResponse(result.stdout);
    if (!diff || (mediaUrl && !hasCmsImageReference(proposed, mediaUrl))) {
      const status = mediaUrl
        ? '⚠️ Das Bild wurde nicht zur Veröffentlichung vorbereitet. Bitte nenne die Zielseite und die Position.'
        : 'ℹ️ Auf der Website wurde nichts geändert.';
      const reply = chatResponse ? `${chatResponse.slice(0, 3700)}\n\n${status}` : status;
      await bot.sendMessage(chatId, reply);
      addMessage(chatId, 'assistant', reply);
      return;
    }

    const previewMsgId = await bot.sendDiffPreview(chatId, diff);
    if (!previewMsgId) throw new Error('Missing Telegram preview message ID');
    const timeoutHandle = setTimeout(() => {
      const pending = takePendingChange(chatId);
      if (!pending) return;
      discardChange(pending);
      void bot.editMessage(chatId, previewMsgId, '⏰ Zeit abgelaufen. Die Änderung wurde verworfen.')
        .catch((err: unknown) => console.error('[cms-telegram] Could not close expired preview:', err));
    }, config.confirmTimeoutMs);
    pendingChanges.set(chatId, {
      chatId,
      previewMessageId: previewMsgId,
      diff,
      timeoutHandle,
      userMessage: userText,
      assetPaths: [],
      cms: { version: published.version, content: proposed, mediaUrl },
    });
    keepMedia = true;
    addMessage(chatId, 'assistant', 'Änderung vorbereitet. Bitte bestätigen.');
  } catch (err) {
    console.error('[cms-telegram] Error while preparing preview:', err);
    const detail = err instanceof CmsError && err.status < 500
      ? escapeHtml(err.message)
      : 'Bitte versuche es erneut.';
    await bot.sendMessage(chatId, `❌ Die Änderung konnte nicht vorbereitet werden. ${detail}`);
  } finally {
    isBusy = false;
    if (directory) rmSync(directory, { recursive: true, force: true });
    if (image) discardPreparedImage(image);
    if (mediaUrl && !keepMedia) discardCmsMedia(mediaUrl);
  }
}

// ── Core request processor ────────────────────────────────────────────────────

/**
 * Shared processing pipeline for text, voice transcript, and photo+caption.
 * Runs AGY → if diff found: show for confirmation; otherwise: show chat reply.
 */
async function processRequest(
  chatId: number,
  userText: string,
  image?: PreparedWebsiteImage,
): Promise<void> {
  if (isBusy) {
    if (image) discardPreparedImage(image);
    await bot.sendMessage(chatId, '⏳ Gerade läuft eine andere Aktion. Bitte warte.');
    return;
  }

  if (config.cmsOrigin) {
    await processCmsRequest(chatId, userText, image);
    return;
  }

  // A new request replaces any previous unconfirmed change for this chat.
  const existing = takePendingChange(chatId);
  if (existing) discardChange(existing);

  let websiteImage: PreparedWebsiteImage | undefined;
  try {
    websiteImage = image ? activateWebsiteImage(image) : undefined;
  } catch (err) {
    if (image) discardPreparedImage(image);
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error('[media] Failed to activate prepared image:', errMsg);
    await bot.sendMessage(chatId, `❌ Bild konnte nicht vorbereitet werden:\n<pre>${escapeHtml(errMsg.slice(0, 200))}</pre>`);
    return;
  }

  const expectedWorkspaceChanges = websiteImage ? [websiteImage.repoRelativePath] : [];
  if (!isWorkspaceReadyForAgent(expectedWorkspaceChanges)) {
    if (websiteImage) cleanupPreparedImages(expectedWorkspaceChanges);
    console.error('[processRequest] Refusing AGY run because the repository is not clean');
    await bot.sendMessage(
      chatId,
      '⚠️ Der Website-Arbeitsbereich enthält bereits eine andere Änderung. Bitte versuche es später erneut.',
    );
    return;
  }

  // Add user message to history
  addMessage(chatId, 'user', userText);

  isBusy = true;

  try {
    await bot.sendTyping(chatId);

    const history = getHistory(chatId);
    const prompt = buildPrompt(userText, history, websiteImage?.absolutePath, websiteImage?.publicUrl);
    const agentResult = await runAgy(prompt);

    if (!agentResult.success) {
      await bot.sendMessage(chatId, formatAgyFailure(agentResult.stderr));
      rollback(websiteImage ? [websiteImage.repoRelativePath] : []);
      return;
    }

    const chatResponse = extractChatResponse(agentResult.stdout);
    if (hasDisallowedFilesChanged()) {
      await bot.sendMessage(
        chatId,
        '⚠️ Der KI-Agent hat versucht, andere Dateien zu ändern. Die Änderungen wurden verworfen.',
      );
      rollback(websiteImage ? [websiteImage.repoRelativePath] : []);
      return;
    }

    const diff = getDiff();

    // ── Path A: AGY made a content change → show diff for confirmation ───────
    if (diff) {
      if (!onlyAllowedFilesChanged()) {
        await bot.sendMessage(
          chatId,
          '⚠️ Der KI-Agent hat versucht, andere Dateien zu ändern. Die Änderungen wurden verworfen.',
        );
        rollback(websiteImage ? [websiteImage.repoRelativePath] : []);
        return;
      }

      const previewMsgId = await bot.sendDiffPreview(chatId, diff, chatResponse || undefined);

      const timeoutHandle = setTimeout(async () => {
        pendingChanges.delete(chatId);
        rollback(websiteImage ? [websiteImage.repoRelativePath] : []);
        await bot.editMessage(chatId, previewMsgId, '⏰ Zeit abgelaufen. Die Änderung wurde verworfen.');
      }, config.confirmTimeoutMs);

      pendingChanges.set(chatId, {
        chatId,
        previewMessageId: previewMsgId,
        diff,
        timeoutHandle,
        userMessage: userText,
        assetPaths: websiteImage ? [websiteImage.repoRelativePath] : [],
      });

      // Store assistant's response in history
      addMessage(chatId, 'assistant', chatResponse || 'Änderung vorbereitet. Bitte bestätigen.');

    // ── Path B: AGY just chatted → show its text reply ───────────────────────
    } else {
      if (websiteImage) {
        const publishedUrl = findPublishedImageUrl(websiteImage);
        cleanupPreparedImages([websiteImage.repoRelativePath]);
        const reply = publishedUrl
          ? 'ℹ️ <b>Dieses Foto ist bereits auf der Website veröffentlicht.</b>\n\n' +
            `Bild öffnen: <a href="https://${new URL(config.webhookUrl).hostname}${publishedUrl}">Foto ansehen</a>. ` +
            'Wenn du es an einer weiteren Stelle zeigen oder ein anderes Bild ersetzen möchtest, nenne bitte die genaue Stelle.'
          : '⚠️ <b>Das Bild wurde nicht veröffentlicht.</b>\n\n' +
            'Der KI-Agent hat keine Änderung an der Website erzeugt. Bitte sende das Bild erneut und nenne die Zielseite oder das Bild, das ersetzt werden soll.';
        console.log(`[processRequest] AGY returned no website change; duplicate=${Boolean(publishedUrl)}`);
        await bot.sendMessage(chatId, reply);
        addMessage(chatId, 'assistant', reply);
        return;
      }
      const reply = chatResponse || '✅ Erledigt.';
      await bot.sendMessage(chatId, reply);
      addMessage(chatId, 'assistant', reply);
    }
  } catch (err) {
    console.error('[processRequest] Error:', err);
    rollback(websiteImage ? [websiteImage.repoRelativePath] : []);
    await bot.sendMessage(chatId, '❌ Ein unerwarteter Fehler ist aufgetreten. Bitte versuche es erneut.');
  } finally {
    isBusy = false;
  }
}

// ── Callback handler (user clicks Bestätigen / Abbrechen) ────────────────────

async function handleCallback(update: TelegramUpdate): Promise<void> {
  const cb = update.callback_query!;
  const chatId = cb.message?.chat.id;
  const msgId = cb.message?.message_id;
  const userId = cb.from.id;
  const data = cb.data;

  if (!chatId || !msgId) return;

  if (!isUserAuthorized(userId)) {
    await bot.answerCallback(cb.id, '🚫 Zugang verweigert');
    return;
  }

  const pending = pendingChanges.get(chatId);
  if (!pending || pending.previewMessageId !== msgId) {
    await bot.answerCallback(cb.id, '⚠️ Keine ausstehende Änderung gefunden.');
    await bot.removeKeyboard(chatId, msgId);
    return;
  }

  if (data !== 'cancel' && data !== 'confirm') {
    await bot.answerCallback(cb.id);
    return;
  }

  if (!pending.cms && isBusy) {
    await bot.answerCallback(cb.id, '⏳ Gerade läuft eine andere Aktion. Bitte warte.');
    return;
  }

  takePendingChange(chatId);

  if (data === 'cancel') {
    discardChange(pending);
    await bot.answerCallback(cb.id, 'Abgebrochen');
    await bot.editMessage(chatId, msgId, '❌ Änderung abgebrochen.');
    console.log('[callback] User cancelled change');
    return;
  }

  if (pending.cms) {
    let reply: string;
    try {
      const version = publishCms(pending.cms.version, pending.cms.content, `telegram:${userId}`);
      reply = `✅ <b>Änderung veröffentlicht.</b> Website-Version ${version}.\n` +
        `🔗 <a href="${escapeHtml(config.cmsOrigin)}">Seite öffnen</a>`;
    } catch (err) {
      discardChange(pending);
      if (err instanceof CmsError && err.status === 409) {
        reply = '⚠️ Die Website wurde seit der Vorschau geändert. Sende deine Anfrage erneut, um eine aktuelle Vorschau zu erhalten.';
      } else {
        console.error('[cms-telegram] Publication failed:', err);
        reply = '❌ Die Änderung konnte nicht veröffentlicht werden. Bitte versuche es erneut.';
      }
    }
    await bot.answerCallback(cb.id);
    await bot.editMessage(chatId, msgId, reply);
    return;
  }

  isBusy = true;
  try {
    await bot.answerCallback(cb.id, 'Bestätigt ✅');
    await bot.removeKeyboard(chatId, msgId);
    await commitAndRebuild(pending.userMessage, async (msg) => {
      await bot.sendMessage(chatId, msg);
    });

    await bot.sendMessage(
      chatId,
      '✅ <b>Änderung übernommen!</b>\n\nDie Website wird in ~2-4 Minuten aktualisiert.\n' +
        '🔗 <a href="https://musikschule-cms-bielefeld.de">Seite öffnen</a>',
    );
    console.log('[callback] Rebuild triggered successfully');
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error('[callback] Rebuild failed:', errMsg);
    await bot.sendMessage(
      chatId,
      `❌ <b>Fehler beim Neubau der Website:</b>\n<pre>${escapeHtml(errMsg.slice(0, 300))}</pre>\n\nBitte prüfe die Server-Logs.`,
    );
  } finally {
    isBusy = false;
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function formatAgyFailure(stderr: string): string {
  if (/(usage limit|quota|resource exhausted|rate limit)/i.test(stderr)) {
    const resetTime = stderr.match(/try again at ([^.\n]+)/i)?.[1]?.trim();
    return (
      `⏳ <b>Das KI-Kontingent ist vorübergehend ausgeschöpft.</b>\n\n` +
      (resetTime ? `Bitte versuche es nach <b>${escapeHtml(resetTime)}</b> erneut. ` : 'Bitte versuche es später erneut. ') +
      `Das Bild und nicht bestätigte Änderungen wurden sicher verworfen.`
    );
  }

  if (/(soft[- ]deny|auto[- ]denied|cannot prompt|requires? .*permission|permission .*denied)/i.test(stderr)) {
    return (
      '❌ <b>AGY не смог выполнить изменение.</b>\n\n' +
      'Команда агента была остановлена политикой разрешений headless-режима. ' +
      'Изображение и незаписанные изменения удалены; сайт не затронут.'
    );
  }

  const errText = stderr.trim().slice(0, 300) || 'Unbekannter AGY-Fehler';
  return `❌ <b>KI-Fehler:</b>\n<pre>${escapeHtml(errText)}</pre>`;
}

// ── Entry point ───────────────────────────────────────────────────────────────

console.log('[server] Starting Musikschule Telegram Admin Bot…');
console.log(`[server] AGY binary: ${config.agyBin}`);
console.log(`[server] AGY model: ${config.agyModel || 'profile default'}`);
if (config.cmsOrigin) {
  validateCmsConfig();
  await initializeCms();
}
startServer();
