import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { createReadStream, readFileSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { resolve } from 'node:path';
import { pipeline } from 'node:stream';
import { promisify } from 'node:util';
import { config } from './config.ts';
import {
  CmsError, deleteDraft, findCmsMedia, listRevisions, publishCms, readDraft, readPublished,
  restoreRevision, saveDraft, stageCmsImage, stageCmsMedia,
} from './cms-store.ts';
import { discardPreparedImage, prepareWebsiteImage } from './media.ts';

const scrypt = promisify(scryptCallback);
const sessionTtl = 60 * 60 * 1000;
const loginWindow = 5 * 60 * 1000;
const maxUpload = 15 * 1024 * 1024;
const sessions = new Map<string, number>();
const attempts = new Map<string, { count: number; expiresAt: number }>();
let uploadInProgress = false;

export function validateCmsConfig(): void {
  if (!config.cmsOrigin) return;
  const url = new URL(config.cmsOrigin);
  if (url.origin !== config.cmsOrigin || (url.protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))) {
    throw new Error('CMS_ORIGIN must be an HTTPS origin or an HTTP loopback origin.');
  }
  if (!/^[\da-f]{32}:[\da-f]{128}$/i.test(config.cmsPasswordHash)) {
    throw new Error('CMS_ADMIN_PASSWORD_HASH must contain a hex scrypt salt and digest.');
  }
}

function json(res: ServerResponse, status: number, data: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function sessionId(req: IncomingMessage): string {
  return req.headers.cookie?.match(/(?:^|; *)schule_editor=([a-f\d]{64})(?:;|$)/)?.[1] ?? '';
}

function setSession(res: ServerResponse, token: string, maxAge: number): void {
  const secure = config.cmsOrigin.startsWith('https:') ? '; Secure' : '';
  res.setHeader('Set-Cookie', `schule_editor=${token}; Path=/api/cms; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`);
}

function readBody(req: IncomingMessage, limit: number): Promise<Buffer> {
  return new Promise((accept, reject) => {
    let bytes = 0;
    const chunks: Buffer[] = [];
    if (Number(req.headers['content-length']) > limit) {
      req.resume();
      reject(new CmsError(413, 'Die Datei oder Anfrage ist zu groß.'));
      return;
    }
    req.on('data', (chunk: Buffer) => {
      bytes += chunk.length;
      if (bytes > limit) {
        chunks.length = 0;
        reject(new CmsError(413, 'Die Datei oder Anfrage ist zu groß.'));
      } else {
        chunks.push(chunk);
      }
    });
    req.once('end', () => accept(Buffer.concat(chunks)));
    req.once('aborted', () => reject(new CmsError(400, 'Die Anfrage wurde abgebrochen.')));
    req.once('error', reject);
  });
}

async function readJson(req: IncomingMessage, limit = 2 * 1024 * 1024 + 1024): Promise<Record<string, unknown>> {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') {
    throw new CmsError(415, 'Die Anfrage muss JSON enthalten.');
  }
  const raw = await readBody(req, limit);
  try {
    const value: unknown = JSON.parse(raw.toString('utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('object expected');
    return value as Record<string, unknown>;
  } catch {
    throw new CmsError(400, 'Die Anfrage enthält ungültiges JSON.');
  }
}

function version(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) {
    throw new CmsError(400, 'Die Versionsnummer fehlt oder ist ungültig.');
  }
  return value;
}

async function login(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const { username, password } = await readJson(req, 4096);
  if (typeof username !== 'string' || typeof password !== 'string' || password.length > 1024) {
    throw new CmsError(400, 'Bitte geben Sie Benutzername und Passwort ein.');
  }
  const now = Date.now();
  for (const [key, entry] of attempts) if (entry.expiresAt <= now) attempts.delete(key);
  const peer = req.socket.remoteAddress ?? 'unknown';
  const entry = attempts.get(peer) ?? { count: 0, expiresAt: now + loginWindow };
  if (entry.count >= 10 || attempts.size >= 5000) {
    throw new CmsError(429, 'Zu viele Anmeldeversuche. Bitte warten Sie einige Minuten.');
  }
  entry.count += 1;
  attempts.set(peer, entry);
  const [salt, stored] = config.cmsPasswordHash.split(':');
  const digest = await scrypt(password, Buffer.from(salt, 'hex'), 64) as Buffer;
  if (!timingSafeEqual(digest, Buffer.from(stored, 'hex')) || username !== config.cmsUsername) {
    throw new CmsError(401, 'Benutzername oder Passwort stimmt nicht.');
  }
  attempts.delete(peer);
  for (const [id, expires] of sessions) if (expires <= now) sessions.delete(id);
  if (sessions.size >= 200) throw new CmsError(429, 'Zu viele aktive Anmeldungen.');
  sessions.delete(sessionId(req));
  const id = randomBytes(32).toString('hex');
  sessions.set(id, now + sessionTtl);
  setSession(res, id, sessionTtl / 1000);
  json(res, 200, { authenticated: true });
}

async function upload(req: IncomingMessage): Promise<{ url: string; previewUrl: string }> {
  if (uploadInProgress) throw new CmsError(429, 'Eine Datei wird bereits verarbeitet.');
  const kind = req.headers['content-type']?.split(';')[0];
  if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(kind ?? '')) {
    throw new CmsError(415, 'Unterstützt werden PDF, JPEG, PNG und WebP.');
  }
  uploadInProgress = true;
  try {
    const bytes = await readBody(req, maxUpload);
    if (kind === 'application/pdf') {
      if (bytes.toString('ascii', 0, 5) !== '%PDF-' || !bytes.subarray(-1024).includes('%%EOF')) {
        throw new CmsError(422, 'Die Datei ist kein gültiges PDF.');
      }
      return stageCmsMedia(bytes, 'pdf');
    }
    const image = await prepareWebsiteImage(bytes, 'panel').catch(() => {
      throw new CmsError(422, 'Das Bild konnte nicht verarbeitet werden.');
    });
    try {
      return stageCmsImage(readFileSync(image.absolutePath));
    } finally {
      discardPreparedImage(image);
    }
  } finally {
    uploadInProgress = false;
  }
}

function sendMedia(res: ServerResponse, id: string, authenticated: boolean, head: boolean): void {
  const record = findCmsMedia(id);
  if (!record || (!record.published && !authenticated)) throw new CmsError(404, 'Datei nicht gefunden.');
  const path = resolve(config.cmsMediaDir, record.id);
  const file = statSync(path, { throwIfNoEntry: false });
  if (!file?.isFile()) throw new CmsError(404, 'Datei nicht gefunden.');
  const pdf = record.id.endsWith('.pdf');
  if (pdf) res.setHeader('Content-Disposition', 'attachment; filename="Dokument.pdf"');
  if (record.published) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.writeHead(200, {
    'Content-Type': pdf ? 'application/pdf' : 'image/webp',
    'Content-Length': file.size,
  });
  if (head) res.end();
  else pipeline(createReadStream(path), res, error => {
    if (error && error.code !== 'ERR_STREAM_PREMATURE_CLOSE') console.warn('[cms] Media stream failed:', error.code);
  });
}

async function handle(req: IncomingMessage, res: ServerResponse, path: string): Promise<void> {
  const method = req.method ?? 'GET';
  const enabled = Boolean(config.cmsOrigin);
  const authenticated = enabled && (sessions.get(sessionId(req)) ?? 0) > Date.now();
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (method === 'GET' && path === '/status') return json(res, 200, { enabled, authenticated });
  if (!enabled) throw new CmsError(404, 'Der Editor ist noch nicht eingerichtet.');
  if (method === 'GET' && path === '/content') return json(res, 200, readPublished());
  if ((method === 'GET' || method === 'HEAD') && path.startsWith('/media/')) {
    return sendMedia(res, path.slice('/media/'.length), authenticated, method === 'HEAD');
  }
  if (method !== 'GET' && req.headers.origin !== config.cmsOrigin) throw new CmsError(403, 'Ungültiger Ursprung der Anfrage.');
  if (method === 'POST' && path === '/login') return login(req, res);
  if (!authenticated) throw new CmsError(401, 'Bitte melden Sie sich an.');
  if (method === 'POST' && path === '/logout') {
    sessions.delete(sessionId(req));
    setSession(res, '', 0);
    return json(res, 200, { authenticated: false });
  }
  if (method === 'GET' && path === '/editor') {
    return json(res, 200, { ...readPublished(), draft: readDraft(), revisions: listRevisions() });
  }
  if (method === 'GET' && path === '/preview') {
    const draft = readDraft();
    if (!draft) throw new CmsError(404, 'Es ist kein Entwurf gespeichert.');
    return json(res, 200, draft);
  }
  if (method === 'DELETE' && path === '/draft') {
    deleteDraft();
    return json(res, 200, { ok: true });
  }
  if (method === 'POST' && path === '/upload') return json(res, 201, await upload(req));
  if (method === 'PUT' && path === '/draft') {
    const body = await readJson(req);
    saveDraft(version(body.version), body.content);
    return json(res, 200, { ok: true });
  }
  if (method === 'POST' && path === '/publish') {
    const body = await readJson(req);
    return json(res, 200, { version: publishCms(version(body.version), body.content, `Web:${config.cmsUsername}`) });
  }
  if (method === 'POST' && path === '/restore') {
    const body = await readJson(req, 4096);
    return json(res, 200, { version: restoreRevision(version(body.version), version(body.revision), `Web:${config.cmsUsername}`) });
  }
  throw new CmsError(404, 'Diese Seite ist nicht verfügbar.');
}

export function handleCmsHttp(req: IncomingMessage, res: ServerResponse): boolean {
  const path = req.url?.split('?', 1)[0];
  if (!path?.startsWith('/api/cms/')) return false;
  void handle(req, res, path.slice('/api/cms'.length)).catch(error => {
    if (error instanceof CmsError) return json(res, error.status, { error: error.message });
    console.error('[cms]', error);
    if (!res.headersSent) json(res, 500, { error: 'Die Anfrage konnte nicht verarbeitet werden.' });
    else res.destroy();
  });
  return true;
}
