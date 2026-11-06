'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { RefreshCw, Search, Sparkles, Trash2, UserCheck } from 'lucide-react';
import { platformApi, type TranslationEntry, type TranslationPage } from '@/lib/platform-api';
import { ConfirmDialog } from './ConfirmDialog';
import styles from './TranslationsPanel.module.css';

type Origin = '' | 'ai' | 'admin';

/**
 * Every translation the site has stored, for the super admin to review.
 *
 * A saved correction is used everywhere at once and is never replaced by the
 * AI. Text that never went through the AI (the built-in dictionary) can still
 * be fixed with "Add a correction": enter the English text, or the wrong
 * Latvian text exactly as the page shows it, and the right Latvian.
 *
 * The stored texts are marked data-no-translate so the page translator does
 * not translate the very text being reviewed.
 */
export function TranslationsPanel() {
  const [lang, setLang] = useState<'lv' | 'en'>('lv');
  const [origin, setOrigin] = useState<Origin>('');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<TranslationPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError('');
    try {
      setData(await platformApi.translations({ lang, search: query, origin, page }, signal));
    } catch (err) {
      if ((err as Error).name !== 'AbortError') setError(err instanceof Error ? err.message : 'Could not load translations');
    } finally {
      setLoading(false);
    }
  }, [lang, query, origin, page]);

  useEffect(() => {
    const controller = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetching the list is the effect's job
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  function submitSearch(event: FormEvent) {
    event.preventDefault();
    setPage(1);
    setQuery(search.trim());
  }

  function replaceRow(next: TranslationEntry) {
    setData((current) => current && { ...current, rows: current.rows.map((row) => (row.hash === next.hash ? next : row)) });
  }

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className={styles.panel}>
      <AddCorrection lang={lang} onSaved={(entry) => { setNotice(`Saved. “${entry.source}” now shows as “${entry.translated}”.`); void load(); }} />

      <div className={styles.toolbar}>
        <form className={styles.search} onSubmit={submitSearch} role="search">
          <Search size={16} aria-hidden="true" />
          <input className="pf-input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search English or Latvian text" aria-label="Search translations" />
          <button type="submit" className="pf-btn pf-btn-sm">Search</button>
        </form>
        <div className={styles.filters}>
          <label>
            <span>Language</span>
            <select className="pf-input pf-input-sm" value={lang} onChange={(e) => { setLang(e.target.value as 'lv' | 'en'); setPage(1); }}>
              <option value="lv">English → Latvian</option>
              <option value="en">Latvian → English</option>
            </select>
          </label>
          <label>
            <span>Show</span>
            <select className="pf-input pf-input-sm" value={origin} onChange={(e) => { setOrigin(e.target.value as Origin); setPage(1); }}>
              <option value="">All</option>
              <option value="ai">Made by AI</option>
              <option value="admin">Corrected by admin</option>
            </select>
          </label>
        </div>
      </div>

      {data && (
        <p className={styles.summary}>
          {data.total.toLocaleString()} {data.total === 1 ? 'translation' : 'translations'}
          {query ? ` matching “${query}”` : ''} · {data.corrected.toLocaleString()} corrected by admin
        </p>
      )}
      {notice && <p className={styles.notice} role="status">{notice} <button type="button" onClick={() => setNotice('')}>Dismiss</button></p>}
      {error && <p className={styles.error} role="alert">{error}</p>}

      {loading && !data ? (
        <p className="pf-muted">Loading translations…</p>
      ) : data && data.rows.length === 0 ? (
        <div className={styles.empty}>
          <p><strong>No translations yet.</strong></p>
          <p className="pf-muted">They appear here as soon as someone views the site in this language.</p>
        </div>
      ) : (
        <ul className={styles.list} aria-busy={loading}>
          {data?.rows.map((row) => (
            <TranslationRow key={`${row.hash}:${row.updatedAt}`} row={row} onChange={replaceRow} onDeleted={() => void load()} onError={setError} />
          ))}
        </ul>
      )}

      {data && pages > 1 && (
        <nav className={styles.pager} aria-label="Pages">
          <button type="button" className="pf-btn pf-btn-sm" disabled={page <= 1 || loading} onClick={() => setPage(page - 1)}>Previous</button>
          <span>Page {page} of {pages}</span>
          <button type="button" className="pf-btn pf-btn-sm" disabled={page >= pages || loading} onClick={() => setPage(page + 1)}>Next</button>
        </nav>
      )}
    </div>
  );
}

function TranslationRow({ row, onChange, onDeleted, onError }: {
  row: TranslationEntry;
  onChange: (row: TranslationEntry) => void;
  onDeleted: () => void;
  onError: (message: string) => void;
}) {
  const [value, setValue] = useState(row.translated);
  const [busy, setBusy] = useState<'' | 'save' | 'ai' | 'delete'>('');
  const [confirm, setConfirm] = useState<'' | 'ai' | 'delete'>('');
  const [saved, setSaved] = useState(false);

  const dirty = value.trim() !== row.translated.trim() && value.trim().length > 0;

  async function run(kind: 'save' | 'ai' | 'delete') {
    setBusy(kind);
    onError('');
    try {
      if (kind === 'save') {
        onChange(await platformApi.updateTranslation(row.hash, value.trim()));
        setSaved(true);
        window.setTimeout(() => setSaved(false), 2500);
      } else if (kind === 'ai') {
        onChange(await platformApi.retranslate(row.hash));
      } else {
        await platformApi.deleteTranslation(row.hash);
        onDeleted();
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not save the translation');
    } finally {
      setBusy('');
      setConfirm('');
    }
  }

  return (
    <li className={styles.row}>
      <div className={styles.source}>
        <span className={styles.label}>{row.lang === 'lv' ? 'English' : 'Latvian'}</span>
        <p data-no-translate="true" translate="no">{row.source}</p>
      </div>
      <div className={styles.target}>
        <span className={styles.label}>
          {row.lang === 'lv' ? 'Latvian' : 'English'}
          {row.origin === 'admin'
            ? <em className={styles.badgeAdmin}><UserCheck size={12} aria-hidden="true" /> Corrected{row.updatedBy ? ` by ${row.updatedBy}` : ''}</em>
            : <em className={styles.badgeAi}><Sparkles size={12} aria-hidden="true" /> AI</em>}
        </span>
        <textarea
          className="pf-input"
          value={value}
          rows={Math.min(6, Math.max(1, Math.ceil(value.length / 70)))}
          onChange={(e) => setValue(e.target.value)}
          aria-label={`Translation of: ${row.source}`}
          lang={row.lang}
        />
        <div className={styles.actions}>
          <button type="button" className="pf-btn pf-btn-primary pf-btn-sm" disabled={!dirty || !!busy} onClick={() => void run('save')}>
            {busy === 'save' ? 'Saving…' : saved ? 'Saved' : 'Save correction'}
          </button>
          {dirty && <button type="button" className="pf-btn pf-btn-sm" disabled={!!busy} onClick={() => setValue(row.translated)}>Undo</button>}
          <button type="button" className="pf-btn pf-btn-sm" disabled={!!busy} onClick={() => setConfirm('ai')} title="Throw this away and let the AI translate it again">
            <RefreshCw size={13} aria-hidden="true" /> {busy === 'ai' ? 'Translating…' : 'Ask AI again'}
          </button>
          <button type="button" className={`pf-btn pf-btn-sm ${styles.iconOnly}`} disabled={!!busy} onClick={() => setConfirm('delete')} aria-label="Delete this translation">
            <Trash2 size={14} aria-hidden="true" />
          </button>
        </div>
      </div>
      {confirm && (
        <ConfirmDialog
          title={confirm === 'ai' ? 'Translate again with AI?' : 'Delete this translation?'}
          body={confirm === 'ai'
            ? (row.origin === 'admin' ? 'Your correction will be replaced by a new AI translation.' : 'The current translation will be replaced by a new AI translation.')
            : 'The site will ask the AI again the next time this text is shown.'}
          confirmLabel={confirm === 'ai' ? 'Translate again' : 'Delete'}
          danger={confirm === 'delete' || row.origin === 'admin'}
          busy={!!busy}
          onConfirm={() => void run(confirm)}
          onCancel={() => setConfirm('')}
        />
      )}
    </li>
  );
}

function AddCorrection({ lang, onSaved }: { lang: 'lv' | 'en'; onSaved: (entry: TranslationEntry) => void }) {
  const [open, setOpen] = useState(false);
  const [source, setSource] = useState('');
  const [translated, setTranslated] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!source.trim() || !translated.trim()) {
      setError('Fill in both boxes.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const entry = await platformApi.correctTranslation(lang, source.trim(), translated.trim());
      setSource('');
      setTranslated('');
      setOpen(false);
      onSaved(entry);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the correction');
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <div className={styles.addBar}>
        <p className="pf-muted">Found wrong text on the site that is not in this list? You can fix it directly.</p>
        <button type="button" className="pf-btn pf-btn-sm" onClick={() => setOpen(true)}>Add a correction</button>
      </div>
    );
  }

  return (
    <form className={styles.addForm} onSubmit={submit}>
      <label className="pf-field">
        <span>Text as it appears now</span>
        <textarea className="pf-input" rows={2} value={source} onChange={(e) => setSource(e.target.value)} placeholder="The English text, or the wrong Latvian text exactly as the page shows it" data-no-translate="true" />
      </label>
      <label className="pf-field">
        <span>{lang === 'lv' ? 'Correct Latvian' : 'Correct English'}</span>
        <textarea className="pf-input" rows={2} value={translated} onChange={(e) => setTranslated(e.target.value)} lang={lang} />
      </label>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <div className={styles.actions}>
        <button type="submit" className="pf-btn pf-btn-primary pf-btn-sm" disabled={busy}>{busy ? 'Saving…' : 'Save correction'}</button>
        <button type="button" className="pf-btn pf-btn-sm" disabled={busy} onClick={() => { setOpen(false); setError(''); }}>Cancel</button>
      </div>
    </form>
  );
}
