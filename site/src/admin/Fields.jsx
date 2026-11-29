import { useId, useState } from 'react';
import { FiArrowDown, FiArrowUp, FiFileText, FiPlus, FiTrash2, FiUpload } from 'react-icons/fi';
import { blockLabel, blockTypes, fieldLabel, fieldText, fileKind, listFactory, priceValue, safeAssetUrl } from './contentFields';

const multilineFields = new Set(['caption', 'description', 'intro', 'psalm', 'subtitle', 'text']);
const schemaFields = new Set(['id', 'slug', 'type']);

function ListControls({ index, count, onMove, onRemove, label, language }) {
    return (
        <div className="cms-item-actions">
            <button type="button" className="cms-icon-button" onClick={() => onMove(index - 1)} disabled={index === 0} aria-label={fieldText(language, `${label} nach oben`, `${label} — переместить выше`)}><FiArrowUp /></button>
            <button type="button" className="cms-icon-button" onClick={() => onMove(index + 1)} disabled={index === count - 1} aria-label={fieldText(language, `${label} nach unten`, `${label} — переместить ниже`)}><FiArrowDown /></button>
            <button type="button" className="cms-icon-button cms-danger" onClick={onRemove} aria-label={fieldText(language, `${label} entfernen`, `${label} — удалить`)}><FiTrash2 /></button>
        </div>
    );
}

function moveItem(items, previous, next) {
    const moved = [...items];
    const [item] = moved.splice(previous, 1);
    moved.splice(next, 0, item);
    return moved;
}

function replaceItem(items, index, newItem) {
    return items.map((item, position) => position === index ? newItem : item);
}

function FileField({ value, label, kind, onChange, upload, language }) {
    const id = useId();
    const url = safeAssetUrl(value);
    const image = kind === 'image';
    const chooseLabel = image ? fieldText(language, 'Foto hochladen', 'Загрузить фото') : fieldText(language, 'PDF hochladen', 'Загрузить PDF');

    async function chooseFile(event) {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        if (!file) return;
        const saved = await upload(file);
        if (saved) onChange(saved);
    }

    return (
        <div className="cms-file-field">
            {image && url && <img key={url} className="cms-thumbnail" src={url} alt="" loading="lazy" onError={(event) => { event.currentTarget.hidden = true; }} />}
            <div className="cms-file-fields">
                <label className="cms-control-label" htmlFor={id}>{label}</label>
                <input id={id} type="text" value={value ?? ''} onChange={(event) => onChange(event.target.value)} placeholder={image ? '/images/…' : '/dokument.pdf'} />
                <div className="cms-file-actions">
                    <label className="cms-upload-action">
                        <FiUpload aria-hidden="true" /> {chooseLabel}
                        <input type="file" aria-label={fieldText(language, `${label} hochladen`, `${chooseLabel} (${label})`)} accept={image ? 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp' : 'application/pdf,.pdf'} onChange={chooseFile} />
                    </label>
                    {!image && url && <a className="cms-inline-link" href={url} target="_blank" rel="noreferrer"><FiFileText aria-hidden="true" /> {fieldText(language, 'PDF herunterladen', 'Скачать PDF')}</a>}
                </div>
            </div>
        </div>
    );
}

function ScalarField({ value, path, label, parent, onChange, upload, language }) {
    const id = useId();
    const key = path.at(-1);
    const kind = fileKind(path, parent);

    if (kind) return <FileField value={value} label={label} kind={kind} onChange={onChange} upload={upload} language={language} />;

    if (typeof value === 'boolean') {
        return <label className="cms-checkbox"><input type="checkbox" checked={value} onChange={(event) => onChange(event.target.checked)} /> {label}</label>;
    }

    if (key === 'price' && path.includes('table')) {
        return (
            <div className="cms-field">
                <label className="cms-control-label" htmlFor={id}>{label}</label>
                <div className="cms-money-input">
                    <input id={id} value={priceValue(value)} inputMode="decimal" placeholder={fieldText(language, 'z. B. 85,50', 'Например, 85,50')} onChange={(event) => onChange(event.target.value)} />
                    <span aria-hidden="true">€</span>
                </div>
            </div>
        );
    }

    const long = multilineFields.has(key) || ['info', 'notes', 'tableHeader'].includes(path.at(-2));
    const hasDate = key === 'effectiveDate';
    return (
        <div className="cms-field">
            <label className="cms-control-label" htmlFor={id}>{label}</label>
            {long ? (
                <textarea id={id} value={value ?? ''} rows={String(value ?? '').length > 240 ? 5 : 3} onChange={(event) => onChange(event.target.value)} />
            ) : (
                <input id={id} type={hasDate ? 'date' : typeof value === 'number' ? 'number' : 'text'} value={value ?? ''} onChange={(event) => onChange(typeof value === 'number' ? Number(event.target.value) : event.target.value)} />
            )}
        </div>
    );
}

function ObjectFields({ value, path, onChange, upload, language }) {
    return Object.entries(value).filter(([key]) => !schemaFields.has(key)).map(([key, entry]) => (
        <FieldTree key={key} value={entry} path={[...path, key]} parent={value} onChange={(next) => onChange({ ...value, [key]: next })} upload={upload} language={language} />
    ));
}

function ArrayFields({ value, path, label, onChange, upload, language }) {
    const key = path.at(-1);
    const legacyLinks = key === 'links' && value.some((item) => typeof item === 'string');
    const newItem = legacyLinks ? undefined : listFactory(key);
    const simple = value.every((item) => typeof item !== 'object');
    const orderable = key !== 'tableHeader' && !legacyLinks;
    const prices = key === 'table';
    const itemLabel = fieldText(language, 'Eintrag', 'Строка');
    const addLabel = prices ? fieldText(language, 'Tarifzeile hinzufügen', 'Добавить строку тарифа') : key === 'documents' ? fieldText(language, 'Dokument hinzufügen', 'Добавить документ') : fieldText(language, 'Eintrag hinzufügen', 'Добавить строку');
    return (
        <section className="cms-list">
            <div className="cms-list-heading">
                <h3>{label}</h3>
                {prices && <p>{fieldText(language, 'Für Zwischenüberschriften bleibt der Betrag leer. Dezimalstellen können Sie mit Komma eingeben.', 'В строке-заголовке оставьте сумму пустой. Центы можно указать после запятой.')}</p>}
            </div>
            {value.map((item, index) => (
                <div key={index} className={simple ? 'cms-list-row cms-list-row-compact' : 'cms-list-row'}>
                    {!simple && (
                        <div className="cms-item-heading">
                            <span>{item?.title || item?.name || item?.label || `${label} ${index + 1}`}</span>
                            {orderable && <ListControls index={index} count={value.length} label={`${itemLabel} ${index + 1}`} onMove={(next) => onChange(moveItem(value, index, next))} onRemove={() => onChange(value.filter((_, position) => position !== index))} language={language} />}
                        </div>
                    )}
                    <div className={prices ? 'cms-item-fields cms-price-row' : 'cms-item-fields'}>
                        {typeof item === 'object' && item !== null ? (
                            <ObjectFields value={item} path={[...path, index]} onChange={(next) => onChange(replaceItem(value, index, next))} upload={upload} language={language} />
                        ) : (
                            <ScalarField value={item} path={[...path, index]} label={`${label} ${index + 1}`} onChange={(next) => onChange(replaceItem(value, index, next))} upload={upload} language={language} />
                        )}
                    </div>
                    {simple && orderable && <ListControls index={index} count={value.length} label={`${itemLabel} ${index + 1}`} onMove={(next) => onChange(moveItem(value, index, next))} onRemove={() => onChange(value.filter((_, position) => position !== index))} language={language} />}
                </div>
            ))}
            {newItem && <button type="button" className="cms-button cms-button-light cms-list-add" onClick={() => onChange([...value, newItem(value[0])])}><FiPlus aria-hidden="true" /> {addLabel}</button>}
        </section>
    );
}

export function BlocksEditor({ value = [], path, language = 'de', label = fieldLabel('blocks', language), onChange, upload }) {
    const selectId = useId();
    const [type, setType] = useState(blockTypes[0].type);

    return (
        <section className="cms-list cms-block-list">
            <div className="cms-list-heading"><h3>{label}</h3></div>
            {value.map((block, index) => (
                <div className="cms-list-row" key={index}>
                    <div className="cms-item-heading">
                        <span>{blockLabel(block.type, language)}</span>
                        <ListControls index={index} count={value.length} label={`${fieldText(language, 'Block', 'Блок')} ${index + 1}`} onMove={(next) => onChange(moveItem(value, index, next))} onRemove={() => onChange(value.filter((_, position) => index !== position))} language={language} />
                    </div>
                    <div className="cms-item-fields"><ObjectFields value={block} path={[...path, index]} onChange={(next) => onChange(replaceItem(value, index, next))} upload={upload} language={language} /></div>
                </div>
            ))}
            <div className="cms-add-block">
                <label className="cms-control-label" htmlFor={selectId}>{fieldLabel('type', language)}</label>
                <select id={selectId} value={type} onChange={(event) => setType(event.target.value)}>
                    {blockTypes.map((block) => <option key={block.type} value={block.type}>{blockLabel(block.type, language)}</option>)}
                </select>
                <button type="button" className="cms-button cms-button-light" onClick={() => onChange([...value, blockTypes.find((block) => block.type === type).create()])}><FiPlus aria-hidden="true" /> {fieldText(language, 'Block hinzufügen', 'Добавить блок')}</button>
            </div>
        </section>
    );
}

export default function FieldTree({ value, path, language = 'de', label = fieldLabel(path.at(-1), language), parent, onChange, upload }) {
    if (Array.isArray(value)) {
        return path.at(-1) === 'blocks' ? (
            <BlocksEditor value={value} path={path} label={label} onChange={onChange} upload={upload} language={language} />
        ) : (
            <ArrayFields value={value} path={path} label={label} onChange={onChange} upload={upload} language={language} />
        );
    }
    if (value && typeof value === 'object') {
        return <div className="cms-field-group"><h3>{label}</h3><ObjectFields value={value} path={path} onChange={onChange} upload={upload} language={language} /></div>;
    }
    return <ScalarField value={value} path={path} label={label} parent={parent} onChange={onChange} upload={upload} language={language} />;
}
