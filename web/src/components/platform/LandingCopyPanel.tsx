'use client';

import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, RotateCcw, Search } from 'lucide-react';
import { platformApi, type LandingCopyChange } from '@/lib/platform-api';
import { LANDING_COPY, landingFields, type LandingField, type LandingOverrides } from '@/lib/landing-i18n';
import type { Lang } from '@/lib/i18n';
import styles from './LandingCopyPanel.module.css';

const LANGS: Lang[] = ['en', 'lv'];
const LANG_NAMES: Record<Lang, string> = { en: 'English', lv: 'Latvian' };

/** The page's sections, in page order, with names a person recognises. */
const SECTIONS: { id: string; name: string }[] = [
  { id: 'nav', name: 'Top menu' },
  { id: 'store', name: 'App store buttons' },
  { id: 'hero', name: 'Top of the page' },
  { id: 'cta', name: 'Buttons' },
  { id: 'features', name: 'Feature strip' },
  { id: 'story', name: 'Our story' },
  { id: 'gallery', name: 'Gallery' },
  { id: 'memories', name: 'Photo slideshow' },
  { id: 'packages', name: 'Packages' },
  { id: 'how', name: 'How it works' },
  { id: 'faq', name: 'Questions & answers' },
  { id: 'closing', name: 'Closing section' },
  { id: 'footer', name: 'Footer' },
];
const SECTION_OF = (key: string) => (key === 'featuresLabel' ? 'features' : key.split('.')[0]);

/** "faq.items.2.a" → "Answer 3"; "story.paragraphs.3" → "Paragraph 4". */
function fieldLabel(key: string): string {
  const parts = key === 'featuresLabel' ? ['features', 'label'] : key.split('.');
  const rest = parts.slice(1);
  const words: string[] = [];
  for (let i = 0; i < rest.length; i++) {
    const part = rest[i];
    const next = rest[i + 1];
    if (/^\d+$/.test(part)) continue;
    const number = next && /^\d+$/.test(next) ? ` ${Number(next) + 1}` : '';
    const named: Record<string, string> = {
      q: 'Question', a: 'Answer', sub: 'Subtitle', items: 'Item', steps: 'Step', paragraphs: 'Paragraph',
      captions: 'Caption', note: 'Handwritten note word', title: 'Title', body: 'Text', titleEm: 'Title (italic part)',
      qa: 'Q&A link', cta: 'Button',
    };
    const base = named[part] ?? part.replace(/([a-z])([A-Z0-9])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());
    words.push(`${base}${number}`);
  }
  if (/^features\.\d+\./.test(key)) return `Feature ${Number(key.split('.')[1]) + 1} — ${words.join(' ').toLowerCase()}`;
  if (/^faq\.items\.\d+\./.test(key)) return `${key.endsWith('.q') ? 'Question' : 'Answer'} ${Number(key.split('.')[2]) + 1}`;
  if (/^how\.steps\.\d+\./.test(key)) return `Step ${Number(key.split('.')[2]) + 1} — ${key.endsWith('.title') ? 'title' : 'text'}`;
  return words.join(' — ') || key;
}

type Pending = Record<Lang, Record<string, LandingCopyChange>>;
const EMPTY_PENDING: Pending = { en: {}, lv: {} };

/**
 * Every piece of text on the landing page, in English and Latvian, editable by
 * the super admin. Only changed fields are stored; "Restore original" removes
 * the change. Changes go live within about 30 seconds.
 */
export function LandingCopyPanel() {
  const defaults = useMemo(() => ({
    en: new Map(landingFields(LANDING_COPY.en).map((f) => [f.key, f])),
    lv: new Map(landingFields(LANDING_COPY.lv).map((f) => [f.key, f])),
  }), []);
  const keys = useMemo(() => landingFields(LANDING_COPY.en).map((f) => f.key), []);

  const [saved, setSaved] = useState<LandingOverrides>({ en: {}, lv: {} });
  const [pending, setPending] = useState<Pending>(EMPTY_PENDING);
  const [section, setSection] = useState('');
  const [search, setSearch] = useState('');
  const [onlyChanged, setOnlyChanged] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    platformApi.landingCopy()
      .then((data) => { if (active) setSaved({ en: data.en ?? {}, lv: data.lv ?? {} }); })
      .catch((err) => { if (active) setError(err instanceof Error ? err.message : 'Could not load the landing page text'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const pendingCount = pending.en ? Object.keys(pending.en).length + Object.keys(pending.lv).length : 0;

  useEffect(() => {
    if (!pendingCount) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [pendingCount]);

  /** What the field shows now: unsaved edit, else saved change, else shipped text. */
  function current(lang: Lang, key: string): string {
    const edit = pending[lang][key];
    if (edit !== undefined) return edit === null ? defaults[lang].get(key)?.value ?? '' : edit;
    return saved[lang][key] ?? defaults[lang].get(key)?.value ?? '';
  }
  const isChanged = (lang: Lang, key: string) => {
    const edit = pending[lang][key];
    return edit === undefined ? key in saved[lang] : edit !== null;
  };

  function edit(lang: Lang, key: string, value: string) {
    setNotice('');
    setPending((prev) => {
      const next = { ...prev, [lang]: { ...prev[lang] } };
      const original = defaults[lang].get(key)?.value ?? '';
      const stored = saved[lang][key];
      if (value === (stored ?? original)) delete next[lang][key];
      else next[lang][key] = value === original ? null : value;
      return next;
    });
  }

  function restore(lang: Lang, key: string) {
    setNotice('');
    setPending((prev) => {
      const next = { ...prev, [lang]: { ...prev[lang] } };
      if (key in saved[lang]) next[lang][key] = null;
      else delete next[lang][key];
      return next;
    });
  }

  const problems = useMemo(() => {
    const list: string[] = [];
    for (const lang of LANGS) {
      for (const [key, value] of Object.entries(pending[lang])) {
        if (value === null) continue;
        const field = defaults[lang].get(key);
        if (!value.trim()) list.push(`${LANG_NAMES[lang]} “${fieldLabel(key)}” is empty — use “Restore original” instead.`);
        else if (field?.placeholder && !value.includes(field.placeholder)) list.push(`${LANG_NAMES[lang]} “${fieldLabel(key)}” must keep ${field.placeholder}.`);
      }
    }
    return list;
  }, [pending, defaults]);

  async function save() {
    if (problems.length) return;
    setSaving(true);
    setError('');
    try {
      let latest = saved;
      for (const lang of LANGS) {
        if (Object.keys(pending[lang]).length) latest = await platformApi.saveLandingCopy(lang, pending[lang]);
      }
      setSaved({ en: latest.en ?? {}, lv: latest.lv ?? {} });
      setPending(EMPTY_PENDING);
      setNotice('Saved. The landing page shows the new text within about 30 seconds.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save');
    } finally {
      setSaving(false);
    }
  }

  const query = search.trim().toLowerCase();
  const visible = keys.filter((key) => {
    if (section && SECTION_OF(key) !== section) return false;
    if (onlyChanged && !isChanged('en', key) && !isChanged('lv', key)) return false;
    if (query && !LANGS.some((lang) => current(lang, key).toLowerCase().includes(query)) && !fieldLabel(key).toLowerCase().includes(query)) return false;
    return true;
  });
  const changedTotal = Object.keys(saved.en).length + Object.keys(saved.lv).length;

  return (
    <div className={styles.panel}>
      <div className={styles.intro}>
        <p>Change any text on the home page in English and Latvian. Edits go live within about 30 seconds after you save. <strong>Restore original</strong> puts back the text the site came with.</p>
        <a className="pf-btn pf-btn-sm" href="/" target="_blank" rel="noreferrer"><ExternalLink size={14} aria-hidden="true" /> Open the home page</a>
      </div>

      <div className={styles.toolbar}>
        <label className={styles.search}>
          <Search size={16} aria-hidden="true" />
          <input className="pf-input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search the text" aria-label="Search the landing page text" />
        </label>
        <select className="pf-input pf-input-sm" value={section} onChange={(e) => setSection(e.target.value)} aria-label="Section">
          <option value="">All sections</option>
          {SECTIONS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <label className={styles.check}>
          <input type="checkbox" checked={onlyChanged} onChange={(e) => setOnlyChanged(e.target.checked)} /> Only changed text
        </label>
        <span className={styles.count}>{changedTotal} {changedTotal === 1 ? 'field' : 'fields'} changed from the original</span>
      </div>

      {error && <p className={styles.error} role="alert">{error}</p>}
      {notice && <p className={styles.notice} role="status">{notice}</p>}

      {loading ? <p className="pf-muted">Loading…</p> : (
        <div className={styles.sections}>
          {SECTIONS.map((s) => {
            const fields = visible.filter((key) => SECTION_OF(key) === s.id);
            if (!fields.length) return null;
            return (
              <section key={s.id} className={styles.section} aria-labelledby={`lc-${s.id}`}>
                <h2 id={`lc-${s.id}`}>{s.name}</h2>
                {fields.map((key) => (
                  <FieldRow
                    key={key}
                    label={fieldLabel(key)}
                    fieldKey={key}
                    defaults={{ en: defaults.en.get(key), lv: defaults.lv.get(key) }}
                    value={{ en: current('en', key), lv: current('lv', key) }}
                    changed={{ en: isChanged('en', key), lv: isChanged('lv', key) }}
                    unsaved={{ en: key in pending.en, lv: key in pending.lv }}
                    onEdit={edit}
                    onRestore={restore}
                  />
                ))}
              </section>
            );
          })}
          {!visible.length && <p className="pf-muted">No text matches.</p>}
        </div>
      )}

      <div className={`${styles.saveBar} ${pendingCount ? styles.saveBarOn : ''}`} aria-live="polite">
        {problems.length > 0 && <ul className={styles.problems}>{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
        <span>{pendingCount ? `${pendingCount} unsaved ${pendingCount === 1 ? 'change' : 'changes'}` : 'All changes saved'}</span>
        <button type="button" className="pf-btn pf-btn-sm" disabled={!pendingCount || saving} onClick={() => setPending(EMPTY_PENDING)}>Discard</button>
        <button type="button" className="pf-btn pf-btn-primary pf-btn-sm" disabled={!pendingCount || saving || problems.length > 0} onClick={() => void save()}>
          {saving ? 'Saving…' : 'Save changes'}
        </button>
      </div>
    </div>
  );
}

function FieldRow({ label, fieldKey, defaults, value, changed, unsaved, onEdit, onRestore }: {
  label: string;
  fieldKey: string;
  defaults: Record<Lang, LandingField | undefined>;
  value: Record<Lang, string>;
  changed: Record<Lang, boolean>;
  unsaved: Record<Lang, boolean>;
  onEdit: (lang: Lang, key: string, value: string) => void;
  onRestore: (lang: Lang, key: string) => void;
}) {
  return (
    <div className={styles.row}>
      <div className={styles.rowHead}>
        <strong>{label}</strong>
        {defaults.en?.placeholder && <span className={styles.hint}>Keep {defaults.en.placeholder} — the site fills in the number.</span>}
      </div>
      <div className={styles.pair}>
        {LANGS.map((lang) => {
          const long = (defaults[lang]?.value ?? '').length > 70 || value[lang].length > 70;
          return (
            <label key={lang} className={styles.cell}>
              <span className={styles.cellHead}>
                {LANG_NAMES[lang]}
                {unsaved[lang] ? <em className={styles.badgeUnsaved}>Unsaved</em> : changed[lang] ? <em className={styles.badgeChanged}>Changed</em> : null}
              </span>
              <textarea
                className="pf-input"
                lang={lang}
                rows={long ? Math.min(8, Math.ceil(value[lang].length / 60) + 1) : 1}
                value={value[lang]}
                onChange={(e) => onEdit(lang, fieldKey, e.target.value)}
              />
              {changed[lang] && (
                <span className={styles.original}>
                  <span data-no-translate="true" translate="no">Original: {defaults[lang]?.value}</span>
                  <button type="button" onClick={() => onRestore(lang, fieldKey)}><RotateCcw size={12} aria-hidden="true" /> Restore original</button>
                </span>
              )}
            </label>
          );
        })}
      </div>
    </div>
  );
}
