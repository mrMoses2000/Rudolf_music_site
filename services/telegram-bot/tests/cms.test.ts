import assert from 'node:assert/strict';
import { scryptSync } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

test('CMS keeps drafts private, rejects stale publications, and restores revisions', async () => {
  const path = mkdtempSync(join(tmpdir(), 'schule-cms-test-'));
  const salt = Buffer.alloc(16, 7);
  const password = 'local-integration-test-password';
  const origin = 'http://127.0.0.1';
  Object.assign(process.env, {
    SITE_REPO_PATH: fileURLToPath(new URL('../../../', import.meta.url)),
    TELEGRAM_BOT_TOKEN: 'unused-test-token',
    TELEGRAM_WEBHOOK_SECRET: 'unused-test-secret',
    DB_PATH: join(path, 'test.db'),
    CMS_ORIGIN: origin,
    CMS_ADMIN_USERNAME: 'admin',
    CMS_ADMIN_PASSWORD_HASH: `${salt.toString('hex')}:${scryptSync(password, salt, 64).toString('hex')}`,
    CMS_MEDIA_DIR: join(path, 'media'),
  });
  const { initializeCms, publishCms } = await import('../src/cms-store.ts');
  const { handleCmsHttp, validateCmsConfig } = await import('../src/cms-http.ts');
  const { default: db } = await import('../src/db.ts');
  validateCmsConfig();
  await initializeCms();
  const server = createServer((req, res) => {
    if (!handleCmsHttp(req, res)) res.writeHead(404).end();
  });
  try {
    await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const base = `http://127.0.0.1:${addr.port}`;
    const get = (route: string, cookie = '') => fetch(`${base}${route}`, { headers: { Cookie: cookie } });
    const write = (route: string, method: string, body: unknown, cookie = '', requestOrigin = origin) => fetch(
      `${base}/api/cms/${route}`,
      { method, body: JSON.stringify(body), headers: { Origin: requestOrigin, 'Content-Type': 'application/json', Cookie: cookie } },
    );
    assert.equal((await get('/api/cms/editor')).status, 401);
    assert.equal((await get('/api/cms/preview')).status, 401);
    assert.equal((await write('login', 'POST', { username: 'admin', password }, '', 'https://another-site.example')).status, 403);
    const login = await write('login', 'POST', { username: 'admin', password });
    assert.equal(login.status, 200);
    const cookie = login.headers.get('set-cookie')?.split(';')[0];
    assert.ok(cookie);
    const first = await (await get('/api/cms/content')).json();
    assert.equal(first.version, 1);
    const upload = await fetch(`${base}/api/cms/upload`, {
      method: 'POST',
      body: '%PDF-1.4\n%%EOF\n',
      headers: { Origin: origin, 'Content-Type': 'application/pdf', Cookie: cookie },
    });
    assert.equal(upload.status, 201);
    const { url } = await upload.json();
    assert.equal((await get(url)).status, 404);
    assert.equal((await get(url, cookie)).status, 200);
    const edited = structuredClone(first.content);
    edited.fees.table[1].price = '91 €';
    edited.fees.documents.push({ name: 'Neue Anmeldung', url });
    edited.cmsPages = { '/': [{ type: 'p', text: 'Hallo Musikschule' }] };
    const draft = await write('draft', 'PUT', { version: 1, content: edited }, cookie);
    assert.equal(draft.status, 200, await draft.text());
    assert.deepEqual((await (await get('/api/cms/preview', cookie)).json()).content, edited);
    assert.deepEqual((await (await get('/api/cms/content')).json()).content, first.content);
    assert.equal((await write('publish', 'POST', { version: 1, content: edited }, cookie)).status, 200);
    assert.equal((await get(url)).status, 200);
    assert.equal((await (await get('/api/cms/content')).json()).content.fees.table[1].price, '91 €');
    assert.equal((await write('publish', 'POST', { version: 1, content: edited }, cookie)).status, 409);
    assert.throws(() => publishCms(1, first.content, 'Telegram:test'), /neuere Veröffentlichung/);
    assert.equal(publishCms(2, first.content, 'Telegram:test'), 3);
    assert.equal((await write('restore', 'POST', { version: 3, revision: 2 }, cookie)).status, 200);
    assert.deepEqual(await (await get('/api/cms/content')).json(), { version: 4, content: edited });
    assert.equal((await write('logout', 'POST', {}, cookie)).status, 200);
    assert.equal((await get('/api/cms/editor', cookie)).status, 401);
  } finally {
    await new Promise<void>(done => server.close(() => done()));
    db.close();
    rmSync(path, { force: true, recursive: true });
  }
});
