const pages = [
    ['/', 'Startseite', 'Главная', [['hero'], ['pages', 'start']]],
    ['/about', 'Über uns', 'О школе', [['pages', 'about']]],
    ['/standorte', 'Standorte', 'Филиалы', [['pages', 'standorte']]],
    ['/offer', 'Angebot', 'Программы обучения', [['offer'], ['categories']]],
    ['/musikunterricht', 'Musikunterricht', 'Уроки музыки', [['pages', 'musikunterricht']]],
    ['/fees', 'Gebühren & Anmeldung', 'Тарифы и запись', [['fees']]],
    ['/aktuelles', 'Aktuelles', 'Новости', [['pages', 'aktuelles']]],
    ['/jekits', 'JeKits', 'JeKits', [['pages', 'jekits']]],
    ['/kunst', 'Kunstunterricht', 'Уроки рисования', [['pages', 'kunst']]],
    ['/contact', 'Kontakt', 'Контакты', [['contact']]],
    ['/jobs', 'Stellenangebote', 'Вакансии', [['pages', 'jobs']]],
    ['/agb', 'AGB', 'Условия обучения', [['legal', 'agb']]],
    ['/impressum', 'Impressum', 'Юридические сведения', [['legal', 'impressum']]],
    ['/datenschutz', 'Datenschutz', 'Политика конфиденциальности', [['legal', 'datenschutz']]],
];

export function fieldText(language, german, russian) {
    return language === 'ru' ? russian : german;
}

export function getSections(content, language = 'de') {
    return [
        { title: fieldText(language, 'Seiten', 'Страницы'), items: pages.map(([route, german, russian, paths]) => ({ id: route, route, label: fieldText(language, german, russian), paths })) },
        {
            title: fieldText(language, 'Instrumente', 'Инструменты'), items: Object.entries(content.instruments ?? {}).map(([slug, item]) => ({
                id: `instrument-${slug}`,
                route: `/offer/${slug}`,
                label: item.title || slug,
                paths: [['instruments', slug]],
            })),
        },
        {
            title: fieldText(language, 'Websiteweit', 'Настройки сайта'), items: [
                { id: 'header', route: '/', label: fieldText(language, 'Kopfzeile & Navigation', 'Шапка и навигация'), paths: [['header']] },
                { id: 'footer', route: '/', label: fieldText(language, 'Fußzeile', 'Подвал сайта'), paths: [['footer']] },
            ],
        },
    ];
}

const labels = {
    acronym: 'Kurzname', address: 'Adresse', alt: 'Alternativtext', archive: 'Archiv',
    blocks: 'Inhaltsblöcke', brandLines: 'Namenszeilen', cards: 'Karten', caption: 'Bildunterschrift', categories: 'Instrumentengruppen',
    contact: 'Kontaktangaben', cta: 'Schaltfläche', description: 'Beschreibung',
    documents: 'Dokumente', documentsTitle: 'Titel der Dokumente', effectiveDate: 'Gültig ab',
    email: 'E-Mail-Adresse', emailLabel: 'Feld für E-Mail-Adresse', extras: 'Weitere Angebote',
    footer: 'Fußzeile', form: 'Kontaktformular', gallery: 'Galerie', header: 'Kopfzeile',
    headerAlt: 'Alternativtext der Titelfotografie', headerImage: 'Titelfotografie',
    hero: 'Einleitung und Titelbild', href: 'Linkziel', id: 'Kennung', image: 'Bild', images: 'Fotos',
    info: 'Anmeldehinweise', infoTitle: 'Titel der Anmeldehinweise',
    instrumentHeading: 'Überschrift der Instrumentenauswahl', intro: 'Einleitung', items: 'Einträge',
    label: 'Bezeichnung', links: 'Links',
    locations: 'Standorte', logo: 'Logo', logoAlt: 'Alternativtext des Logos', logos: 'Logos',
    messageLabel: 'Feld für Nachricht', name: 'Name', nameLabel: 'Feld für Namen', navigation: 'Navigation',
    notes: 'Fußnoten', offer: 'Angebot', offerBtn: 'Schaltfläche zum Angebot',
    aboutBtn: 'Schaltfläche „Über uns“', phone: 'Telefonnummer', price: 'Betrag in Euro', psalm: 'Psalm',
    slug: 'Seitenkennung', src: 'Datei', start: 'Text und Video', subjectLabel: 'Feld für Betreff',
    submit: 'Absenden-Schaltfläche', subtitle: 'Untertitel', table: 'Preistabelle',
    tableFooter: 'Fußzeile der Preistabelle', tableHeader: 'Spaltenüberschriften', tableTitle: 'Titel der Preistabelle',
    text: 'Text', title: 'Titel', to: 'Linkziel', type: 'Blocktyp', url: 'Link oder Datei',
    videoEmbedId: 'YouTube-Video-ID', videoLink: 'Videolink', videoTitle: 'Videotitel',
    imageAlt: 'Alternativtext', logoImage: 'Logo', psalmReference: 'Bibelstelle',
    instrumentToggle: 'Schaltfläche für Instrumente', instrumentSignup: 'Schaltfläche zur Anmeldung',
    instrumentSubject: 'Betreff bei Instrumentenanfragen', discoverLabel: 'Schaltfläche zum Angebot',
    signupLabel: 'Schaltfläche zur Bewerbung', signupSubject: 'Betreff der Bewerbung',
    showInstruments: 'Text zum Anzeigen der Instrumente', hideInstruments: 'Text zum Ausblenden der Instrumente',
    addressTitle: 'Überschrift der Adresse', contactTitle: 'Überschrift der Kontaktdaten',
    fees: 'Gebühren & Anmeldung', contactText: 'Kontakttext',
    successTitle: 'Titel nach erfolgreichem Versand', successMessage: 'Text nach erfolgreichem Versand',
    successButton: 'Schaltfläche nach erfolgreichem Versand', errorMessage: 'Hinweis bei Versandfehlern',
    sendingMessage: 'Hinweis beim Versand', sending: 'Hinweis beim Versand', error: 'Hinweis bei Versandfehlern',
    backToForm: 'Schaltfläche zurück zum Formular',
};

const russianLabels = {
    acronym: 'Сокращённое название', address: 'Адрес', alt: 'Альтернативный текст', archive: 'Архив',
    blocks: 'Блоки страницы', brandLines: 'Строки названия школы', cards: 'Карточки',
    caption: 'Подпись к фото', categories: 'Группы инструментов', contact: 'Контакты',
    cta: 'Текст кнопки', description: 'Описание', documents: 'Документы',
    documentsTitle: 'Заголовок раздела документов', effectiveDate: 'Дата начала действия',
    email: 'Электронная почта', emailLabel: 'Подпись поля электронной почты', extras: 'Другие программы',
    footer: 'Подвал сайта', form: 'Форма обратной связи', gallery: 'Галерея', header: 'Шапка сайта',
    headerAlt: 'Альтернативный текст обложки', headerImage: 'Обложка', hero: 'Вступление и обложка',
    href: 'Адрес ссылки', id: 'Идентификатор', image: 'Изображение', images: 'Фотографии',
    info: 'Информация о записи', infoTitle: 'Заголовок раздела записи',
    instrumentHeading: 'Заголовок списка инструментов', intro: 'Вступление', items: 'Пункты',
    label: 'Название', links: 'Ссылки', locations: 'Филиалы', logo: 'Логотип',
    logoAlt: 'Альтернативный текст логотипа', logos: 'Логотипы',
    messageLabel: 'Подпись поля сообщения', name: 'Название', nameLabel: 'Подпись поля имени',
    navigation: 'Навигация', notes: 'Примечания', offer: 'Программы обучения',
    offerBtn: 'Кнопка перехода к программам', aboutBtn: 'Кнопка «О школе»', phone: 'Телефон',
    price: 'Сумма в евро', psalm: 'Псалом', slug: 'Идентификатор страницы', src: 'Файл',
    start: 'Текст и видео', subjectLabel: 'Подпись поля темы', submit: 'Кнопка отправки',
    subtitle: 'Подзаголовок', table: 'Таблица тарифов', tableFooter: 'Примечание под таблицей',
    tableHeader: 'Заголовки столбцов', tableTitle: 'Название таблицы', text: 'Текст', title: 'Заголовок',
    to: 'Адрес ссылки', type: 'Тип блока', url: 'Ссылка или файл', videoEmbedId: 'ID видео YouTube',
    videoLink: 'Ссылка на видео', videoTitle: 'Название видео', imageAlt: 'Альтернативный текст',
    logoImage: 'Логотип', psalmReference: 'Номер псалма', instrumentToggle: 'Кнопка списка инструментов',
    instrumentSignup: 'Кнопка записи на урок', instrumentSubject: 'Тема заявки на урок',
    discoverLabel: 'Кнопка перехода к программам', signupLabel: 'Кнопка отклика на вакансию',
    signupSubject: 'Тема отклика на вакансию', showInstruments: 'Текст кнопки показа инструментов',
    hideInstruments: 'Текст кнопки скрытия инструментов', addressTitle: 'Заголовок адреса',
    contactTitle: 'Заголовок контактов', fees: 'Тарифы и запись', contactText: 'Текст раздела контактов',
    successTitle: 'Заголовок после отправки', successMessage: 'Сообщение об успешной отправке',
    successButton: 'Кнопка после отправки', errorMessage: 'Сообщение об ошибке отправки',
    sendingMessage: 'Сообщение во время отправки', sending: 'Сообщение во время отправки',
    error: 'Сообщение об ошибке отправки', backToForm: 'Кнопка возврата к форме',
};

export function fieldLabel(key, language = 'de') {
    return (language === 'ru' ? russianLabels[key] : labels[key]) ?? key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (letter) => letter.toUpperCase());
}

export function atPath(value, path) {
    return path.reduce((entry, key) => entry?.[key], value);
}

export function replaceAtPath(value, [key, ...rest], next) {
    if (key === undefined) return next;
    const copy = Array.isArray(value) ? value.slice() : { ...value };
    copy[key] = replaceAtPath(value?.[key], rest, next);
    return copy;
}

export const blockTypes = [
    { type: 'p', labels: ['Textabsatz', 'Абзац'], create: () => ({ type: 'p', text: '' }) },
    { type: 'h2', labels: ['Überschrift', 'Заголовок'], create: () => ({ type: 'h2', text: '' }) },
    { type: 'h3', labels: ['Unterüberschrift', 'Подзаголовок'], create: () => ({ type: 'h3', text: '' }) },
    { type: 'h4', labels: ['Kleine Überschrift', 'Малый заголовок'], create: () => ({ type: 'h4', text: '' }) },
    { type: 'ul', labels: ['Liste', 'Список'], create: () => ({ type: 'ul', items: [''] }) },
    { type: 'image', labels: ['Foto', 'Фото'], create: () => ({ type: 'image', src: '', alt: '', caption: '' }) },
    { type: 'document', labels: ['PDF-Dokument', 'Документ PDF'], create: () => ({ type: 'document', name: '', url: '' }) },
];

const blockLabels = {
    ...Object.fromEntries(blockTypes.map(({ type, labels }) => [type, labels])),
    h1: ['Hauptüberschrift', 'Главный заголовок'],
    li: ['Listenpunkt', 'Пункт списка'],
};

export function blockLabel(type, language) {
    return fieldText(language, ...(blockLabels[type] ?? ['Inhalt', 'Содержимое']));
}

const listFactories = {
    address: () => '',
    brandLines: () => '',
    cards: (sample) => ({ label: '', to: '', image: '', ...emptyFields(sample) }),
    documents: () => ({ name: '', url: '' }),
    extras: () => ({ label: '', to: '', image: '' }),
    gallery: () => ({ title: '', src: '' }),
    images: () => ({ src: '', alt: '' }),
    info: () => '',
    items: (sample) => sample && typeof sample === 'object' ? emptyFields(sample) : '',
    links: (sample) => typeof sample === 'string' ? '' : ({ label: '', to: '' }),
    locations: () => ({ name: '', address: [''] }),
    logos: () => ({ src: '', alt: '' }),
    navigation: () => ({ label: '', to: '' }),
    notes: () => '',
    table: () => ({ label: '', price: '' }),
};

function emptyFields(sample) {
    return Object.fromEntries(Object.entries(sample ?? {}).map(([key, value]) => [
        key,
        Array.isArray(value) ? [] : typeof value === 'boolean' ? false : typeof value === 'number' ? 0 : '',
    ]));
}

export function listFactory(key) {
    return listFactories[key];
}

export function priceValue(value) {
    return String(value ?? '').trim().replace(/\s*€$/, '');
}

export function normalizedContent(content, language = 'de') {
    if (!Array.isArray(content.fees?.table)) return content;
    const table = content.fees.table.map((row) => {
        const price = priceValue(row.price);
        if (!price) return { ...row, price: '' };
        if (!/^[0-9]{1,6}(?:[,.][0-9]{1,2})?$/.test(price)) {
            throw new Error(fieldText(language, `Bitte geben Sie für „${row.label || 'Gebühr'}“ einen gültigen Eurobetrag ein.`, `Укажите корректную сумму в евро для строки «${row.label || 'Тариф'}».`));
        }
        const number = Number(price.replace(',', '.'));
        const formatted = new Intl.NumberFormat('de-DE', {
            maximumFractionDigits: 2,
            minimumFractionDigits: Number.isInteger(number) ? 0 : 2,
            useGrouping: false,
        }).format(number);
        return { ...row, price: `${formatted} €` };
    });
    return { ...content, fees: { ...content.fees, table } };
}

export function fileKind(path, parent) {
    const key = path.at(-1);
    if (key === 'url' && (parent?.type === 'document' || path.includes('documents'))) return 'pdf';
    if (['image', 'headerImage', 'backgroundImage', 'logo', 'logoImage'].includes(key) || key === 'src') return 'image';
    return null;
}

export function safeAssetUrl(value) {
    if (/^\/(?!\/)|^https?:\/\//i.test(value ?? '')) return value;
    return null;
}
