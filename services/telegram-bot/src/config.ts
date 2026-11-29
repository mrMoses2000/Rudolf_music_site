import { statSync } from 'node:fs';

function requireEnv(name: string): string {
  const val = process.env[name];
  if (!val) throw new Error(`Missing required environment variable: ${name}`);
  return val;
}

function optionalEnv(name: string, defaultValue: string): string {
  return process.env[name] || defaultValue;
}

function optionalId(name: string, defaultValue: number): number {
  const raw = optionalEnv(name, String(defaultValue));
  const value = Number(raw);
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(value) || value >= 0xffffffff) {
    throw new Error(`${name} must be a nonnegative numeric user or group ID`);
  }
  return value;
}

function parseAllowedUsers(raw: string): number[] {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const n = parseInt(s, 10);
      if (isNaN(n)) throw new Error(`TELEGRAM_ALLOWED_USERS: "${s}" is not a valid numeric user ID`);
      return n;
    });
}

export function normalizePhone(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  const digits = trimmed.replace(/[^\d]/g, '');
  if (!digits) return '';

  if (digits.startsWith('00')) return `+${digits.slice(2)}`;
  return `+${digits}`;
}

function parseAllowedPhones(raw: string): string[] {
  return Array.from(new Set(
    raw
      .split(',')
      .map(normalizePhone)
      .filter(Boolean),
  ));
}

const siteRepoPath = requireEnv('SITE_REPO_PATH').replace(/\/$/, '');
const botPort = parseInt(optionalEnv('BOT_PORT', '8443'), 10);
const domain = optionalEnv('DOMAIN', 'musikschule-cms-bielefeld.de');
const cmsOrigin = optionalEnv('CMS_ORIGIN', '');
const repoOwner = cmsOrigin && process.getuid?.() === 0 ? statSync(siteRepoPath) : undefined;

export const config = {
  // ── Telegram ──────────────────────────────────────────────
  botToken: requireEnv('TELEGRAM_BOT_TOKEN'),
  webhookSecret: requireEnv('TELEGRAM_WEBHOOK_SECRET'),
  allowedUsers: parseAllowedUsers(optionalEnv('TELEGRAM_ALLOWED_USERS', '')),
  allowedPhones: parseAllowedPhones(optionalEnv('TELEGRAM_ALLOWED_PHONES', '')),

  // ── Google Antigravity (AGY) CLI ──────────────────────────
  agyBin: optionalEnv('AGY_BIN', 'agy'),
  agyModel: optionalEnv('AGY_MODEL', '').trim(),
  agyWorkdir: optionalEnv('AGY_WORKDIR', `${siteRepoPath}/site`),
  agyUid: optionalId('AGY_UID', repoOwner?.uid ?? process.getuid?.() ?? 0),
  agyGid: optionalId('AGY_GID', repoOwner?.gid ?? process.getgid?.() ?? 0),
  /** ms before the AGY CLI process group is terminated */
  agyTimeoutMs: parseInt(optionalEnv('AGY_TIMEOUT_MS', '180000'), 10),

  // ── HTTPS server ──────────────────────────────────────────
  port: botPort,
  host: optionalEnv('BOT_HOST', '0.0.0.0'),
  sslCert: optionalEnv('SSL_CERT', '/etc/letsencrypt/live/musikschule-cms-bielefeld.de/fullchain.pem'),
  sslKey: optionalEnv('SSL_KEY', '/etc/letsencrypt/live/musikschule-cms-bielefeld.de/privkey.pem'),
  webhookUrl: optionalEnv(
    'TELEGRAM_WEBHOOK_URL',
    `https://${domain}:${botPort}/api/telegram/webhook`,
  ),

  // ── Site ──────────────────────────────────────────────────
  siteRepoPath,
  contentFile: optionalEnv('SITE_CONTENT_FILE', 'site/src/data/content.js'),

  // ── Shared web CMS ──────────────────────────────────────────
  cmsOrigin,
  cmsUsername: optionalEnv('CMS_ADMIN_USERNAME', 'admin'),
  cmsPasswordHash: optionalEnv('CMS_ADMIN_PASSWORD_HASH', ''),
  cmsMediaDir: optionalEnv('CMS_MEDIA_DIR', 'data/cms-media'),

  // ── UX ───────────────────────────────────────────────────
  /** ms user has to confirm/cancel before auto-rollback */
  confirmTimeoutMs: parseInt(optionalEnv('CONFIRM_TIMEOUT_MS', '300000'), 10),

  // ── AssemblyAI (voice transcription) ─────────────────────
  /** Leave empty to disable voice transcription */
  assemblyAiKey: optionalEnv('ASSEMBLYAI_API_KEY', ''),
  /** 'ru' | 'de' | 'en' | 'auto' (automatic detection) */
  transcriptionLanguage: optionalEnv('TRANSCRIPTION_LANGUAGE', 'ru'),

  // ── Media processing ──────────────────────────────────────
  ffmpegPath: optionalEnv('FFMPEG_PATH', 'ffmpeg'),

  // ── Database ──────────────────────────────────────────────
  /** Path to the SQLite database file (relative to WorkingDirectory or absolute) */
  dbPath: optionalEnv('DB_PATH', 'data/bot.db'),
} as const;
