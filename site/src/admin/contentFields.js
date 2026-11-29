const pages = [
    ['/', 'Startseite', [['hero'], ['pages', 'start']]],
    ['/about', 'Über uns', [['pages', 'about']]],
    ['/standorte', 'Standorte', [['pages', 'standorte']]],
    ['/offer', 'Angebot', [['offer'], ['categories']]],
    ['/musikunterricht', 'Musikunterricht', [['pages', 'musikunterricht']]],
    ['/fees', 'Gebühren & Anmeldung', [['fees']]],
    ['/aktuelles', 'Aktuelles', [['pages', 'aktuelles']]],
    ['/jekits', 'JeKits', [['pages', 'jekits']]],
    ['/kunst', 'Kunstunterricht', [['pages', 'kunst']]],
    ['/contact', 'Kontakt', [['contact']]],
    ['/jobs', 'Stellenangebote', [['pages', 'jobs']]],
    ['/agb', 'AGB', [['legal', 'agb']]],
    ['/impressum', 'Impressum', [['legal', 'impressum']]],
    ['/datenschutz', 'Datenschutz', [['legal', 'datenschutz']]],
];

export function getSections(content) {
    return [
        { title: 'Seiten', items: pages.map(([route, label, paths]) => ({ id: route, route, label, paths })) },
        {
            title: 'Instrumente', items: Object.entries(content.instruments ?? {}).map(([slug, item]) => ({
                id: `instrument-${slug}`,
                route: `/offer/${slug}`,
                label: item.title || slug,
                paths: [['instruments', slug]],
            })),
        },
        {
            title: 'Websiteweit', items: [
                { id: 'header', route: '/', label: 'Kopfzeile & Navigation', paths: [['header']] },
                { id: 'footer', route: '/', label: 'Fußzeile', paths: [['footer']] },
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
};

export function fieldLabel(key) {
    return labels[key] ?? key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (letter) => letter.toUpperCase());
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
    { type: 'p', label: 'Textabsatz', create: () => ({ type: 'p', text: '' }) },
    { type: 'h2', label: 'Überschrift', create: () => ({ type: 'h2', text: '' }) },
    { type: 'h3', label: 'Unterüberschrift', create: () => ({ type: 'h3', text: '' }) },
    { type: 'h4', label: 'Kleine Überschrift', create: () => ({ type: 'h4', text: '' }) },
    { type: 'ul', label: 'Liste', create: () => ({ type: 'ul', items: [''] }) },
    { type: 'image', label: 'Foto', create: () => ({ type: 'image', src: '', alt: '', caption: '' }) },
    { type: 'document', label: 'PDF-Dokument', create: () => ({ type: 'document', name: '', url: '' }) },
];

export const blockLabels = {
    ...Object.fromEntries(blockTypes.map(({ type, label }) => [type, label])),
    h1: 'Hauptüberschrift',
    li: 'Listenpunkt',
};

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

export function normalizedContent(content) {
    if (!Array.isArray(content.fees?.table)) return content;
    const table = content.fees.table.map((row) => {
        const price = priceValue(row.price);
        if (!price) return { ...row, price: '' };
        if (!/^[0-9]{1,6}(?:[,.][0-9]{1,2})?$/.test(price)) {
            throw new Error(`Bitte geben Sie für „${row.label || 'Gebühr'}“ einen gültigen Eurobetrag ein.`);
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
