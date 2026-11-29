import { useEffect, useRef, useState } from 'react';
import { FiArrowUpRight, FiCheckCircle, FiClock, FiEye, FiGlobe, FiLogOut, FiMonitor, FiSave, FiSmartphone, FiX } from 'react-icons/fi';
import FieldTree, { BlocksEditor } from './Fields';
import { atPath, fieldLabel, getSections, normalizedContent, replaceAtPath } from './contentFields';
import './admin.css';

async function api(path, { method = 'GET', json, file, signal } = {}) {
    const headers = json ? { 'Content-Type': 'application/json' } : file ? { 'Content-Type': file.type } : undefined;
    const response = await fetch(`/api/cms/${path}`, {
        method,
        headers,
        body: json ? JSON.stringify(json) : file,
        credentials: 'same-origin',
        cache: 'no-store',
        signal,
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new Error(data?.error || `Die Anfrage ist fehlgeschlagen (HTTP ${response.status}).`);
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Die Verwaltung ist derzeit nicht verfügbar.');
    return data;
}

function Login({ busy, onLogin }) {
    function submit(event) {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        form.elements.password.value = '';
        onLogin({ username: String(data.get('username')), password: String(data.get('password')) });
    }

    return (
        <div className="cms-login">
            <div className="cms-login-heading">
                <img src="/images/logo.svg" alt="" width="52" height="52" />
                <p>Christliche Musikschule Bielefeld</p>
                <h1>Website verwalten</h1>
            </div>
            <form className="cms-login-form" onSubmit={submit}>
                <label>Benutzername<input name="username" autoComplete="username" required /></label>
                <label>Passwort<input name="password" type="password" autoComplete="current-password" required /></label>
                <button className="cms-button cms-button-primary" type="submit" disabled={busy}>{busy ? 'Anmeldung läuft …' : 'Anmelden'}</button>
            </form>
            <a className="cms-inline-link" href="/">Zur Website <FiArrowUpRight aria-hidden="true" /></a>
        </div>
    );
}

function Sidebar({ groups, current, onSelect, disabled }) {
    return (
        <>
            <label className="cms-mobile-navigation">
                <span>Seite auswählen</span>
                <select value={current} onChange={(event) => onSelect(event.target.value)} disabled={disabled}>
                    {groups.map((group) => <optgroup key={group.title} label={group.title}>{group.items.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</optgroup>)}
                </select>
            </label>
            <nav className="cms-sidebar" aria-label="Websitebereiche">
                {groups.map((group) => (
                    <section key={group.title} className="cms-sidebar-group">
                        <h2>{group.title}</h2>
                        {group.items.map((item) => (
                            <button key={item.id} type="button" className="cms-section-button" aria-current={item.id === current ? 'page' : undefined} onClick={() => onSelect(item.id)} disabled={disabled}>{item.label}</button>
                        ))}
                    </section>
                ))}
            </nav>
        </>
    );
}

function Preview({ route, onClose }) {
    const frame = useRef(null);
    const [device, setDevice] = useState('desktop');
    const url = `${route}?cms-preview=1`;

    useEffect(() => {
        if (frame.current && !frame.current.open) frame.current.showModal();
    }, []);

    return (
        <dialog className="cms-preview-dialog" ref={frame} onClose={onClose} aria-labelledby="cms-preview-title">
            <div className="cms-preview-bar">
                <div><h2 id="cms-preview-title">Vorschau des Entwurfs</h2><span>{route}</span></div>
                <div className="cms-preview-actions" aria-label="Vorschaugröße">
                    <button className="cms-icon-button" type="button" onClick={() => setDevice('desktop')} aria-label="Desktop-Vorschau" aria-pressed={device === 'desktop'}><FiMonitor /></button>
                    <button className="cms-icon-button" type="button" onClick={() => setDevice('mobile')} aria-label="Mobil-Vorschau" aria-pressed={device === 'mobile'}><FiSmartphone /></button>
                    <a className="cms-icon-button" href={url} target="_blank" rel="noreferrer" aria-label="Vorschau in neuem Tab öffnen"><FiArrowUpRight /></a>
                    <button className="cms-icon-button" type="button" onClick={() => frame.current.close()} aria-label="Vorschau schließen"><FiX /></button>
                </div>
            </div>
            <div className="cms-preview-body"><iframe className={device === 'mobile' ? 'cms-preview-mobile' : ''} title="Website im Entwurfszustand" src={url} /></div>
        </dialog>
    );
}

function History({ revisions, version, busy, onRestore }) {
    return (
        <details className="cms-history">
            <summary><FiClock aria-hidden="true" /> Veröffentlichungsverlauf</summary>
            {revisions.length === 0 && <p>Noch keine Veröffentlichungen vorhanden.</p>}
            {revisions.map((revision) => (
                <div className="cms-history-row" key={revision.version}>
                    <div>
                        <strong>Version {revision.version}</strong>
                        <span>{new Date(revision.createdAt).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })} · {revision.actor}</span>
                    </div>
                    {revision.version === version ? <span className="cms-status">Aktuell</span> : <button className="cms-button cms-button-light" type="button" disabled={busy} onClick={() => onRestore(revision.version)}>Wiederherstellen</button>}
                </div>
            ))}
        </details>
    );
}

export default function Admin() {
    const [status, setStatus] = useState(null);
    const [editor, setEditor] = useState(null);
    const [content, setContent] = useState(null);
    const [active, setActive] = useState('/');
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [preview, setPreview] = useState(false);

    function setDocument(document) {
        setEditor(document);
        setContent(document.draft?.content ?? document.content);
    }

    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;

        async function start() {
            try {
                const current = await api('status', { signal });
                if (current.enabled && current.authenticated) setDocument(await api('editor', { signal }));
                setStatus(current);
            } catch (problem) {
                if (problem.name !== 'AbortError') setError(problem.message);
            }
        }

        start();
        return () => controller.abort();
    }, []);

    async function action(message, perform) {
        if (busy) return;
        setBusy(message);
        setError('');
        setNotice('');
        try {
            return await perform();
        } catch (problem) {
            setError(problem.message);
        } finally {
            setBusy('');
        }
    }

    const dirty = Boolean(editor && content !== (editor.draft?.content ?? editor.content));
    const baseVersion = editor?.draft?.version ?? editor?.version;

    useEffect(() => {
        if (!dirty) return;
        function preventLoss(event) {
            event.preventDefault();
            event.returnValue = true;
        }
        window.addEventListener('beforeunload', preventLoss);
        return () => window.removeEventListener('beforeunload', preventLoss);
    }, [dirty]);

    function change(path, value) {
        setContent((previous) => replaceAtPath(previous, path, value));
        setNotice('');
    }

    function select(id) {
        setActive(id);
        window.scrollTo(0, 0);
    }

    const login = (credentials) => action('Anmeldung läuft …', async () => {
        await api('login', { method: 'POST', json: credentials });
        setDocument(await api('editor'));
        setStatus({ enabled: true, authenticated: true });
    });

    function logout() {
        if (dirty && !window.confirm('Nicht gespeicherte Änderungen verwerfen und abmelden?')) return;
        action('Abmeldung läuft …', async () => {
            await api('logout', { method: 'POST', json: {} });
            setStatus({ enabled: true, authenticated: false });
            setEditor(null);
            setContent(null);
        });
    }

    const saveDraft = (openPreview = false) => action('Entwurf wird gespeichert …', async () => {
        if (!editor.draft || dirty) {
            await api('draft', { method: 'PUT', json: { version: baseVersion, content: normalizedContent(content) } });
            setDocument(await api('editor'));
            setNotice('Entwurf gespeichert.');
        }
        if (openPreview) setPreview(true);
    });

    function publish() {
        if (!window.confirm('Alle Änderungen gemeinsam auf der Website veröffentlichen?')) return;
        action('Website wird veröffentlicht …', async () => {
            await api('publish', { method: 'POST', json: { version: baseVersion, content: normalizedContent(content) } });
            setDocument(await api('editor'));
            setNotice('Die Änderungen sind veröffentlicht.');
        });
    }

    function discard() {
        if (!window.confirm('Den Entwurf und alle ungespeicherten Änderungen verwerfen?')) return;
        action('Entwurf wird verworfen …', async () => {
            if (editor.draft) await api('draft', { method: 'DELETE' });
            setDocument(await api('editor'));
            setNotice('Entwurf verworfen.');
        });
    }

    function reload() {
        if (dirty && !window.confirm('Nicht gespeicherte Änderungen verwerfen und Inhalte neu laden?')) return;
        action('Inhalte werden geladen …', async () => setDocument(await api('editor')));
    }

    function restore(revision) {
        if (!window.confirm(`Version ${revision} veröffentlichen? Der aktuelle Entwurf wird dabei verworfen.`)) return;
        action('Version wird wiederhergestellt …', async () => {
            await api('restore', { method: 'POST', json: { version: editor.version, revision } });
            setDocument(await api('editor'));
            setNotice(`Version ${revision} wurde wiederhergestellt.`);
        });
    }

    const upload = (file) => action('Datei wird hochgeladen …', async () => {
        if (file.size > 15 * 1024 * 1024) throw new Error('Die Datei darf höchstens 15 MB groß sein.');
        const media = await api('upload', { method: 'POST', file });
        return media.url;
    });

    if (!status || !status.enabled || !status.authenticated || !editor || !content) {
        return (
            <main className="cms-admin cms-entry" lang="de">
                {status?.enabled ? <Login busy={Boolean(busy)} onLogin={login} /> : (
                    <div className="cms-entry-message">
                        <h1>Website verwalten</h1>
                        {!error && <p>{status ? 'Die Verwaltung ist derzeit nicht verfügbar.' : 'Die Verwaltung wird geladen …'}</p>}
                        <a className="cms-inline-link" href="/">Zur Website <FiArrowUpRight aria-hidden="true" /></a>
                    </div>
                )}
                {error && <p className="cms-alert cms-alert-error" role="alert">{error}</p>}
            </main>
        );
    }

    const groups = getSections(editor.content);
    const sections = groups.flatMap((group) => group.items);
    const selected = sections.find((section) => section.id === active) ?? sections[0];
    const pageBlocks = ['cmsPages', selected.route];
    const pageSelected = selected.id !== 'header' && selected.id !== 'footer';
    const staleDraft = editor.draft && editor.draft.version !== editor.version;

    return (
        <div className="cms-admin" lang="de">
            <header className="cms-topbar">
                <div className="cms-brand">
                    <img src="/images/logo.svg" alt="" width="37" height="37" />
                    <div><strong>Website-Redaktion</strong><span>Christliche Musikschule Bielefeld</span></div>
                </div>
                <div className="cms-topbar-actions">
                    <a className="cms-nav-action" href="/" target="_blank" rel="noreferrer"><FiGlobe aria-hidden="true" /> <span>Zur Website</span></a>
                    <button className="cms-nav-action" type="button" onClick={logout} disabled={Boolean(busy)}><FiLogOut aria-hidden="true" /> <span>Abmelden</span></button>
                </div>
            </header>
            <div className="cms-shell">
                <Sidebar groups={groups} current={selected.id} onSelect={select} disabled={Boolean(busy)} />
                <main className="cms-workspace">
                    <div className="cms-workspace-heading">
                        <div><h1>{selected.label}</h1>{pageSelected && <span className="cms-route">{selected.route}</span>}</div>
                        <span className="cms-status" data-draft={Boolean(editor.draft || dirty)}>{dirty ? 'Ungespeichert' : editor.draft ? 'Entwurf gespeichert' : `Online · Version ${editor.version}`}</span>
                    </div>
                    <div className="cms-toolbar">
                        <button className="cms-button cms-button-light" type="button" onClick={() => saveDraft()} disabled={Boolean(busy || staleDraft || !dirty)}><FiSave aria-hidden="true" /> Entwurf speichern</button>
                        <button className="cms-button cms-button-light" type="button" onClick={() => saveDraft(true)} disabled={Boolean(busy || staleDraft)}><FiEye aria-hidden="true" /> Vorschau</button>
                        <button className="cms-button cms-button-primary" type="button" onClick={publish} disabled={Boolean(busy || staleDraft || (!editor.draft && !dirty))}><FiCheckCircle aria-hidden="true" /> Veröffentlichen</button>
                        {(dirty || editor.draft) && <button className="cms-button cms-button-link" type="button" onClick={discard} disabled={Boolean(busy)}>Entwurf verwerfen</button>}
                    </div>
                    <div className="cms-feedback" aria-live="polite">
                        {error && <p className="cms-alert cms-alert-error" role="alert">{error}</p>}
                        {error && <button className="cms-button cms-button-light cms-reload" type="button" onClick={reload} disabled={Boolean(busy)}>Inhalte neu laden</button>}
                        {staleDraft && <p className="cms-alert cms-alert-error" role="alert">Der Entwurf basiert auf einer älteren Veröffentlichung. Verwerfen Sie ihn, damit Sie die aktuelle Version bearbeiten können.</p>}
                        {(busy || notice) && <p className="cms-alert">{busy || notice}</p>}
                    </div>
                    <fieldset className="cms-editor" disabled={Boolean(busy || staleDraft)} key={selected.id}>
                        {selected.paths.map((path) => {
                            const value = atPath(content, path);
                            if (value === undefined) return null;
                            const label = ['pages', 'legal', 'instruments'].includes(path[0]) && path.at(-1) !== 'start' ? 'Seiteneinstellungen und Inhalte' : fieldLabel(path.at(-1));
                            return <FieldTree key={path.join('.')} value={value} path={path} label={label} onChange={(next) => change(path, next)} upload={upload} />;
                        })}
                        {pageSelected && (
                            <BlocksEditor value={atPath(content, pageBlocks) ?? []} path={pageBlocks} label="Zusätzliche Seitenblöcke" onChange={(next) => change(pageBlocks, next)} upload={upload} />
                        )}
                    </fieldset>
                    <History revisions={editor.revisions ?? []} version={editor.version} busy={Boolean(busy)} onRestore={restore} />
                </main>
            </div>
            {preview && <Preview route={selected.route} onClose={() => setPreview(false)} />}
        </div>
    );
}
