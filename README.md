# Musikschule CMS Bielefeld (Rudolf Music Site)

Современный SPA‑сайт музыкальной школы на React + Vite с бережной миграцией контента из старого HTML.

## Быстрый старт

### Требования
- Node.js 20.19+ или 22.12+
- Docker (для production сборки через `run.sh`)

### Локальная разработка
```bash
cd site
npm install
npm run dev
```
Сайт будет доступен на `http://localhost:5173`.

## Production (Docker + HTTPS)
Запуск из корня:
```bash
./run.sh
```
Скрипт:
- собирает фронтенд,
- генерирует `Dockerfile` и `nginx.conf`,
- поднимает контейнер,
- при наличии домена автоматически получает/обновляет сертификат (Let’s Encrypt),
- включает HTTPS + HTTP/2.

### Переменные окружения (HTTPS)
Можно задать в `/etc/music_school.env` или `.env` рядом с `run.sh`:
```bash
DOMAIN=musikschule-cms-bielefeld.de
CERTBOT_EMAIL=admin@musikschule-cms-bielefeld.de
CERT_CHECK_DAYS=30
```
Сертификаты находятся в:
```
/etc/letsencrypt/live/<domain>/
```
Автопродление настроено через cron (`/etc/cron.d/music_school_ssl_renew`).

## Веб-панель и Telegram

`/admin` открывает редактор страниц, меню, тарифов, фотографий и документов. Редактор сохраняет черновик и открывает тот же сайт в режиме предпросмотра. Веб-панель и Telegram публикуют в общее хранилище SQLite. Одна публикация создаёт версию всего контента. Изменения вступают в силу без сборки Docker. Старую версию можно восстановить через историю публикаций.

Для первого включения сохраните действующий серверный Git HEAD, активный образ сайта, конфигурацию службы, базу `DB_PATH` и каталог `CMS_MEDIA_DIR`. Начальный контент читается из `SITE_CONTENT_FILE` именно на сервере. Права, история и база авторизации Telegram продолжают использоваться. Выключенный режим CMS сохраняет прежний цикл Git → Docker.

На сервере задайте в защищённом файле `/etc/music_school.env` переменные `CMS_ORIGIN=https://musikschule-cms-bielefeld.de`, `CMS_ADMIN_USERNAME`, `CMS_ADMIN_PASSWORD_HASH` и постоянные пути к SQLite и медиа. Хеш создаётся из случайной соли командой из Bash:

```bash
read -rsp 'Пароль редактора: ' cms_password
printf '\n' >&2
printf %s "$cms_password" | node -e 'const {randomBytes,scryptSync}=require("node:crypto");const salt=randomBytes(16);const input=require("node:fs").readFileSync(0);console.log(salt.toString("hex")+":"+scryptSync(input,salt,64).toString("hex"))'
unset cms_password
```

Проверьте готовность службы после настройки и соберите nginx через `./run.sh`. `/api/cms/status` должен возвращать `{ "enabled": true, "authenticated": false }` для посетителя без сессии. Черновики и новые вложения доступны только авторизованному редактору. Резервируйте SQLite вместе с `CMS_MEDIA_DIR`, чтобы при восстановлении сайта сохранились файлы из опубликованных версий.

`AGY_MODEL` задаёт явный выбор модели. При пустом значении AGY использует модель своего серверного профиля. Если wrapper запускает AGY от пользователя, отличного от владельца репозитория, задайте его `AGY_UID` и `AGY_GID`. Для Telegram AGY редактирует временную копию контента в песочнице без интерактивных вопросов. Кнопка публикации подтверждает весь пакет правок. Голосовые сообщения расшифровываются через AssemblyAI.

Локальный Vite может проксировать `/api/cms/` на тестовую службу через `CMS_DEV_TARGET=https://127.0.0.1:8443` при `CMS_ORIGIN=http://localhost:5173` у тестовой службы. Контракт API проверяется `npm --prefix services/telegram-bot test`.

## Формы (Web3Forms)
Переменные для формы:
```bash
VITE_WEB3FORMS_KEY=ваш_ключ
VITE_WEB3FORMS_TO_EMAIL=info@musikschule-cms-bielefeld.de
```
Если `VITE_WEB3FORMS_TO_EMAIL` не задана — используется `content.contact.email`.

## Изображения и производительность
- Все изображения — в `site/public/images/`.
- Форматы: **WebP + AVIF** (AVIF предпочтителен, WebP — fallback).
- `SmartImage` автоматически отдаёт AVIF/WebP с `srcSet`.
- В `site/src/utils/imageVariants.js` описаны ширины вариантов.

## SEO
- `site/public/robots.txt`
- `site/public/sitemap.xml`
- `meta description` в `site/index.html`

## Документация (глубокие гайды)
- `AGENTS.md` — правила работы и протокол индексирования проекта для новых агентов.
- `AGENT_LOG.md` — журнал входов агентов (модель/аккаунт/время).
- `COMMIT_MESSAGE.md` — шаблон текста коммита от агента.
- `INDEX_REPORT.md` — отчёт полного индексирования (полный список файлов).
- `SSL_GUIDE.md` — базовая криптография и TLS.
- `SSL_OS_DEEP_DIVE.md` — TLS/HTTPS на уровне ОС и ядра.
- `TLS_CERT_UNDER_THE_HOOD.md` — структура сертификатов и математика.
- `DNS_TLS_CERTS_DEEP_DIVE.md` — DNS, ACME и выпуск сертификатов.
- `BROWSER_UNDER_THE_HOOD.md` — работа браузера от URL до пикселя.
- `NGINX_UNDER_THE_HOOD.md` — архитектура nginx и обработка запросов.

## Cloudflare (рекомендованный сценарий)
Cloudflare даёт HTTP/3, Brotli и edge‑кеш, что заметно ускоряет первый заход.

### Шаги подключения
1) Создать сайт в Cloudflare и выбрать план Free.
2) В Cloudflare добавить DNS:
   - `A` запись `@` → `3.79.24.73` (Proxied = ON)
   - `A` запись `www` → `3.79.24.73` (Proxied = ON)
   - Если есть почта — перенести MX/SPF/DMARC.
3) В 1blu заменить **Nameserver** на NS от Cloudflare.
4) Cloudflare → SSL/TLS:
   - режим **Full (strict)**
   - TLS 1.2/1.3 включены
5) Cloudflare → Speed:
   - HTTP/3 = ON
   - Brotli = ON
6) Cloudflare → Cache Rules:
   - `/images/*` → Cache Everything, Edge TTL 1 year
   - `/assets/*` → Cache Everything, Edge TTL 1 year
   - `/fonts/*` → Cache Everything, Edge TTL 1 year

### Проверка
- В ответах должен быть `alt-svc: h3="..."` (HTTP/3).
- Запросы к изображениям получают `cf-cache-status: HIT`.

## Структура проекта
```
site/
  public/
    images/
    fonts/
    robots.txt
    sitemap.xml
  src/
    components/
    data/content.js
    pages/
    App.jsx
    index.css
```

## Где править контент
- **Тексты/цены/ссылки:** `site/src/data/content.js`
- **Маршруты:** `site/src/App.jsx`

## Источник истины
Папка `music_site_copy/` содержит оригинальные HTML‑страницы. Любые изменения контента должны соответствовать этому источнику.
