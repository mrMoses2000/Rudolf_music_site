import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { config } from './config.ts';
import db from './db.ts';

type Content = Record<string, unknown>;
type Snapshot = { version: number; content: Content };
type Stored = { version: number; payload: string };
type Medium = { id: string; published: number; createdAt: number };

export class CmsError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

const mediaPath = '/api/cms/media/';
const mediaId = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\.(webp|pdf)$/;
const optionalBlocks = new Set(['h1', 'h2', 'h3', 'h4', 'p', 'li', 'ul', 'image', 'document']);
const localPages = /^\/(?:about|offer(?:\/[a-z0-9-]+)?|standorte|musikunterricht|fees|aktuelles|jekits|kunst|contact|jobs|agb|impressum|datenschutz)?$/;
const bytesLimit = 2 * 1024 * 1024;
let seed: Content | undefined;

function isObject(value: unknown): value is Content {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export async function initializeCms(): Promise<void> {
  if (!config.cmsOrigin || seed) return;
  const module = await import(pathToFileURL(resolve(config.siteRepoPath, config.contentFile)).href);
  if (!isObject(module.content)) throw new Error('CMS initial content must export a content object');
  db.exec(`
    CREATE TABLE IF NOT EXISTS cms_revisions (
      version INTEGER PRIMARY KEY, payload TEXT NOT NULL, createdAt TEXT NOT NULL, actor TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS cms_draft (
      id INTEGER PRIMARY KEY CHECK (id = 1), version INTEGER NOT NULL, payload TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS cms_media (
      id TEXT PRIMARY KEY, published INTEGER NOT NULL DEFAULT 0, createdAt INTEGER NOT NULL
    );
  `);
  db.prepare('INSERT OR IGNORE INTO cms_revisions VALUES (1, ?, ?, ?)').run(
    JSON.stringify(module.content), new Date().toISOString(), 'Import',
  );
  const initial = db.prepare('SELECT version, payload FROM cms_revisions WHERE version = 1').get() as Stored;
  seed = parse(initial).content;
}

function matches(value: unknown, example: unknown, field?: string): boolean {
  if (field === 'blocks') {
    if (!Array.isArray(value)) return false;
    value.forEach(checkBlock);
    return true;
  }
  if (Array.isArray(example)) {
    return Array.isArray(value) && value.every(item => example.length === 0 || example.some(sample => matches(item, sample)));
  }
  if (isObject(example)) {
    return isObject(value) && Object.entries(example).every(([key, item]) => matches(value[key], item, key));
  }
  return typeof value === typeof example && (example !== null || value === null);
}

function checkBlock(block: unknown): void {
  if (!isObject(block) || typeof block.type !== 'string' || !optionalBlocks.has(block.type)) {
    throw new CmsError(422, 'Unbekannter Inhaltstyp.');
  }
  if (block.type === 'image' && typeof block.src === 'string' && block.src) return;
  if (block.type === 'document' && typeof block.url === 'string' && block.url && typeof (block.name ?? block.title) === 'string') return;
  if (block.type === 'ul' && Array.isArray(block.items) && block.items.every(item => typeof item === 'string')) return;
  if (!['image', 'document', 'ul'].includes(block.type) && typeof block.text === 'string') return;
  throw new CmsError(422, 'Ein Inhaltsblock ist unvollständig.');
}

function safeLink(value: string): boolean {
  return value === '' || (!/[\u0000-\u0020\\]/.test(value) && /^(?:\/(?!\/)|#|https?:\/\/|mailto:|tel:)/i.test(value));
}

function inspect(value: unknown, found: Set<string>, depth = 0): void {
  if (depth > 24) throw new CmsError(422, 'Der Inhalt ist zu tief verschachtelt.');
  if (Array.isArray(value)) {
    if (value.length > 1000) throw new CmsError(422, 'Die Liste enthält zu viele Einträge.');
    for (const item of value) inspect(item, found, depth + 1);
  } else if (isObject(value)) {
    for (const [key, item] of Object.entries(value)) {
      if (['__proto__', 'prototype', 'constructor'].includes(key)) throw new CmsError(422, 'Ungültiger Feldname.');
      if (typeof item === 'string' && /^(?:href|to|url|src|image|headerImage|videoLink)$/i.test(key) && !safeLink(item)) {
        throw new CmsError(422, 'Ein Link ist ungültig.');
      }
      if (key === 'effectiveDate' && item !== '' && (typeof item !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(item) ||
          new Date(`${item}T00:00:00Z`).toJSON()?.slice(0, 10) !== item)) {
        throw new CmsError(422, 'Das Gültigkeitsdatum ist ungültig.');
      }
      inspect(item, found, depth + 1);
    }
  } else if (typeof value === 'string' && value.startsWith(mediaPath)) {
    const id = value.slice(mediaPath.length);
    if (!mediaId.test(id)) throw new CmsError(422, 'Ungültige Mediendatei.');
    found.add(id);
  }
}

export function validateCmsContent(content: unknown): Content {
  if (!seed || !isObject(content)) throw new CmsError(422, 'Die Inhaltsdaten fehlen.');
  const media = new Set<string>();
  inspect(content, media);
  if (Buffer.byteLength(JSON.stringify(content)) > bytesLimit) throw new CmsError(413, 'Die Inhaltsdaten sind zu groß.');
  for (const [section, value] of Object.entries(seed)) {
    if (!matches(content[section], value)) throw new CmsError(422, `Ungültige Felder im Bereich „${section}“.`);
  }
  if (isObject(content.fees) && Array.isArray(content.fees.table)) {
    for (const row of content.fees.table) {
      if (!isObject(row) || typeof row.price !== 'string' || (row.price !== '' && !/^\d{1,6}(?:[,.]\d{1,2})?\s*€$/.test(row.price))) {
        throw new CmsError(422, 'Ein Tarif enthält keinen gültigen Eurobetrag.');
      }
    }
  }
  if (content.cmsPages !== undefined) {
    if (!isObject(content.cmsPages)) throw new CmsError(422, 'Die Seitenblöcke sind ungültig.');
    for (const [path, blocks] of Object.entries(content.cmsPages)) {
      if (!localPages.test(path) || !Array.isArray(blocks)) throw new CmsError(422, 'Ungültige Seite für Inhaltsblöcke.');
      blocks.forEach(checkBlock);
    }
  }
  for (const id of media) {
    if (!db.prepare('SELECT id FROM cms_media WHERE id = ?').get(id) || !existsSync(resolve(config.cmsMediaDir, id))) {
      throw new CmsError(422, 'Eine Mediendatei ist nicht mehr verfügbar.');
    }
  }
  return content;
}

function parse(row: Stored): Snapshot {
  return { version: row.version, content: JSON.parse(row.payload) as Content };
}

export function readPublished(): Snapshot {
  const row = db.prepare('SELECT version, payload FROM cms_revisions ORDER BY version DESC LIMIT 1').get() as Stored | undefined;
  if (!row) throw new CmsError(503, 'Die Website-Inhalte sind noch nicht bereit.');
  return parse(row);
}

export function readDraft(): Snapshot | null {
  const row = db.prepare('SELECT version, payload FROM cms_draft WHERE id = 1').get() as Stored | undefined;
  return row ? parse(row) : null;
}

export function listRevisions(): unknown[] {
  return db.prepare('SELECT version, createdAt, actor FROM cms_revisions ORDER BY version DESC LIMIT 30').all();
}

function checkVersion(version: number): void {
  if (readPublished().version !== version) {
    throw new CmsError(409, 'Es gibt eine neuere Veröffentlichung. Bitte laden Sie die Inhalte neu.');
  }
}

export const saveDraft = db.transaction((version: number, content: unknown) => {
  checkVersion(version);
  const payload = JSON.stringify(validateCmsContent(content));
  db.prepare('INSERT INTO cms_draft VALUES (1, ?, ?) ON CONFLICT (id) DO UPDATE SET version = excluded.version, payload = excluded.payload')
    .run(version, payload);
}).immediate;

export function deleteDraft(): void {
  db.prepare('DELETE FROM cms_draft WHERE id = 1').run();
}

export const publishCms = db.transaction((version: number, content: unknown, actor: string): number => {
  checkVersion(version);
  const payload = validateCmsContent(content);
  const media = new Set<string>();
  inspect(payload, media);
  const markPublished = db.prepare('UPDATE cms_media SET published = 1 WHERE id = ?');
  for (const id of media) markPublished.run(id);
  const next = version + 1;
  db.prepare('INSERT INTO cms_revisions VALUES (?, ?, ?, ?)').run(next, JSON.stringify(payload), new Date().toISOString(), actor);
  if (actor.startsWith('Web:')) deleteDraft();
  return next;
}).immediate;

export function restoreRevision(version: number, revision: number, actor: string): number {
  const row = db.prepare('SELECT version, payload FROM cms_revisions WHERE version = ?').get(revision) as Stored | undefined;
  if (!row) throw new CmsError(404, 'Diese Version ist nicht verfügbar.');
  return publishCms(version, parse(row).content, actor);
}

export function findCmsMedia(id: string): Medium | undefined {
  if (!mediaId.test(id)) return undefined;
  return db.prepare('SELECT id, published, createdAt FROM cms_media WHERE id = ?').get(id) as Medium | undefined;
}

export function discardCmsMedia(url: string): void {
  if (!url.startsWith(mediaPath)) return;
  const id = url.slice(mediaPath.length);
  if (!mediaId.test(id)) return;
  const deleted = db.prepare('DELETE FROM cms_media WHERE id = ? AND published = 0').run(id);
  if (deleted.changes && existsSync(resolve(config.cmsMediaDir, id))) unlinkSync(resolve(config.cmsMediaDir, id));
}

export function stageCmsMedia(bytes: Buffer, extension: 'webp' | 'pdf'): { url: string; previewUrl: string } {
  const id = `${randomUUID()}.${extension}`;
  const path = resolve(config.cmsMediaDir, id);
  mkdirSync(config.cmsMediaDir, { recursive: true, mode: 0o700 });
  writeFileSync(path, bytes, { flag: 'wx', mode: 0o600 });
  try {
    db.prepare('INSERT INTO cms_media (id, createdAt) VALUES (?, ?)').run(id, Date.now());
  } catch (error) {
    unlinkSync(path);
    throw error;
  }
  return { url: mediaPath + id, previewUrl: mediaPath + id };
}

export function stageCmsImage(bytes: Buffer): { url: string; previewUrl: string } {
  if (bytes.length < 12 || bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WEBP') {
    throw new CmsError(422, 'Das Bild konnte nicht verarbeitet werden.');
  }
  return stageCmsMedia(bytes, 'webp');
}
