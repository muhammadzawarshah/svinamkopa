'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Archive, ArrowLeft, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Download, FileText, Folder as FolderGlyph, FolderInput, Forward, Inbox, KeyRound, Mail, MailOpen, Paperclip, PenSquare, PlugZap, Plus, RefreshCw, Reply, Save, Search, Send, Settings, ShieldAlert, Star, Trash2, X } from 'lucide-react';
import { API_URL } from '@/lib/config';
import { readPlatformToken } from '@/lib/platform-session';
import { chooseMailbox } from '@/lib/mailbox-selection';
import styles from './EmailPanel.module.css';

type Box = { id: string; email: string; name: string; imapHost: string; imapPort: number; smtpHost: string; smtpPort: number; username: string; configured: boolean };
type Folder = { path: string; name: string; specialUse?: string; unread?: number; total?: number };
type Item = { uid: number; subject: string; from: string; date: string; read: boolean; starred: boolean };
type Detail = { subject: string; from: string; to: string; replyTo?: string; date?: string; text: string; messageId?: string; references?: string | string[]; attachments: { index: number; filename: string; size: number }[] };
type Listing = { total: number; validity: string; items: Item[] };
type ForwardSource = { uid: number; folder: string; validity: string; attachments: Detail['attachments'] };
const emptyForm = { email: '', name: '', imapHost: 'imap.mymangomail.com', imapPort: 993, smtpHost: 'smtp.mymangomail.com', smtpPort: 465, username: '', password: '' };
const emptyCompose = { to: '', cc: '', bcc: '', subject: '', text: '', inReplyTo: '', references: '' };
const emptyListing: Listing = { total: 0, validity: '', items: [] };
const folderLabels: Record<string, string> = { '\\Inbox': 'Inbox', '\\Sent': 'Sent', '\\Drafts': 'Drafts', '\\Trash': 'Trash', '\\Junk': 'Spam', '\\Archive': 'Archive' };
function folderLabel(folder: Folder) { return folderLabels[folder.specialUse || ''] || folder.name; }
function errorMessage(error: unknown) { return error instanceof Error ? error.message : 'Email operation failed'; }
function formatDate(value?: string) { return value ? new Date(value).toLocaleString() : ''; }
function senderName(from = '') { const match = from.match(/^\s*"?([^"<]*?)"?\s*<[^>]+>/); return (match?.[1] || from.replace(/<.*>/, '')).trim() || from || 'Unknown sender'; }
function senderEmail(from = '') { const match = from.match(/<([^>]+)>/); return match ? match[1] : ''; }
function initials(value = '') { const parts = value.replace(/@.*/, '').split(/[\s._-]+/).filter(Boolean); return ((parts[0]?.[0] || '?') + (parts[1]?.[0] || '')).toUpperCase(); }
function shortDate(value?: string) {
  if (!value) return '';
  const date = new Date(value); const now = new Date();
  if (date.toDateString() === now.toDateString()) return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return date.toLocaleDateString([], date.getFullYear() === now.getFullYear() ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' });
}
function isTrash(folder?: Folder) { return folder?.specialUse === '\\Trash' || /(^|[/.])(trash|deleted items|deleted messages|bin)$/i.test(folder?.path || ''); }

async function request<T>(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
  const token = readPlatformToken();
  if (!token) throw new Error('Sign in again to manage email');
  const response = await fetch(`${API_URL}/platform/admin/mailboxes${path}`, {
    method, signal, cache: 'no-store',
    headers: { Authorization: `Bearer ${token}`, ...(body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}) },
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(Array.isArray(data?.message) ? data.message.join('. ') : data?.message || 'Email request failed');
  }
  return response.json();
}

export function EmailPanel() {
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [boxesLoading, setBoxesLoading] = useState(true);
  const [selected, setSelected] = useState('');
  const [folders, setFolders] = useState<Folder[]>([]);
  const [folder, setFolder] = useState('INBOX');
  const [listing, setListing] = useState<Listing>(emptyListing);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [opened, setOpened] = useState<{ uid: number; detail: Detail } | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [compose, setCompose] = useState<typeof emptyCompose | null>(null);
  const [forwardSource, setForwardSource] = useState<ForwardSource | null>(null);
  const [attachments, setAttachments] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const currentValidity = useRef('');
  const viewGeneration = useRef(0);
  const detailGeneration = useRef(0);
  const box = boxes.find(mailbox => mailbox.id === selected);
  const connected = boxes.filter(mailbox => mailbox.configured);
  const currentFolder = folders.find(item => item.path === folder);
  const base = `/${selected}`;
  const params = new URLSearchParams({ folder, validity: listing.validity });

  async function loadBoxes() {
    const rows = await request<Box[]>('');
    setBoxes(rows);
    setSelected(current => chooseMailbox(rows, current));
  }

  useEffect(() => {
    const controller = new AbortController();
    void request<Box[]>('', 'GET', undefined, controller.signal).then(rows => {
      if (controller.signal.aborted) return;
      setBoxes(rows);
      setSelected(chooseMailbox(rows));
    }).catch(e => { if (!controller.signal.aborted) setError(errorMessage(e)); })
      .finally(() => { if (!controller.signal.aborted) setBoxesLoading(false); });
    return () => controller.abort();
  }, []);

  // Refresh incoming mail without closing the open message or clearing a draft.
  useEffect(() => {
    const controller = new AbortController();
    const generation = ++viewGeneration.current;
    detailGeneration.current++;
    setOpened(null);
    setListing(emptyListing);
    currentValidity.current = '';
    setLastSync(null);
    setError('');
    if (!selected || !box?.configured) { setFolders([]); setLoading(false); return () => controller.abort(); }
    let fetching = false;
    async function sync(initial = false) {
      if (fetching || controller.signal.aborted || (!initial && (document.visibilityState === 'hidden' || busyRef.current))) return;
      fetching = true;
      if (initial) setLoading(true);
      const q = new URLSearchParams({ folder, page: String(page), search: query });
      const results = await Promise.allSettled([
        request<Listing>(`/${selected}/messages?${q}`, 'GET', undefined, controller.signal),
        request<Folder[]>(`/${selected}/folders`, 'GET', undefined, controller.signal),
      ]);
      if (!controller.signal.aborted && generation === viewGeneration.current) {
        const [messages, availableFolders] = results;
        if (messages.status === 'fulfilled') {
          const validityChanged = !!currentValidity.current && currentValidity.current !== messages.value.validity;
          currentValidity.current = messages.value.validity;
          setListing(messages.value);
          setLastSync(new Date().toLocaleTimeString());
          // A mailbox UID reset must never let a stale reader operate on a new message.
          setOpened(current => validityChanged || !messages.value.items.some(item => item.uid === current?.uid) ? null : current);
          if (validityChanged) detailGeneration.current++;
        } else setError(errorMessage(messages.reason));
        if (availableFolders.status === 'fulfilled') setFolders(availableFolders.value);
        else if (initial) setError(errorMessage(availableFolders.reason));
        setLoading(false);
      }
      fetching = false;
    }
    void sync(true);
    const interval = window.setInterval(() => { void sync(); }, 20000);
    const onFocus = () => { void sync(); };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => { controller.abort(); window.clearInterval(interval); window.removeEventListener('focus', onFocus); document.removeEventListener('visibilitychange', onFocus); };
  }, [selected, box?.configured, folder, page, query, refresh]);

  async function run(fn: () => Promise<void>) {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setError(''); setNotice('');
    try { await fn(); } catch (e) { setError(errorMessage(e)); }
    finally { busyRef.current = false; setBusy(false); }
  }

  function selectMailbox(id: string) {
    setSelected(id); setFolder('INBOX'); setPage(1); setSearch(''); setQuery(''); setFolders([]);
  }
  function selectFolder(path: string) { setFolder(path); setPage(1); setQuery(''); setSearch(''); }
  function edit(existing?: Box) { setEditing(existing?.id || 'new'); setForm(existing ? { ...emptyForm, ...existing, password: '' } : { ...emptyForm }); setError(''); }
  function newEmail() { setAttachments([]); setForwardSource(null); setCompose({ ...emptyCompose }); }
  function composeBody() {
    const body = new FormData();
    for (const [key, value] of Object.entries(compose || {})) if (value) body.append(key, value);
    if (forwardSource && forwardSource.attachments.length) {
      body.append('forwardUid', String(forwardSource.uid)); body.append('forwardFolder', forwardSource.folder); body.append('forwardValidity', forwardSource.validity);
    }
    for (const file of attachments) body.append('attachments', file);
    return body;
  }
  async function open(item: Item) {
    const version = ++detailGeneration.current;
    const view = viewGeneration.current;
    await run(async () => {
      const detail = await request<Detail>(`${base}/messages/${item.uid}?${params}`);
      if (detailGeneration.current !== version || viewGeneration.current !== view) return;
      setOpened({ uid: item.uid, detail });
      setListing(current => ({ ...current, items: current.items.map(message => message.uid === item.uid ? { ...message, read: true } : message) }));
    });
  }
  async function action(uid: number, operation: string, destination?: string) {
    await run(async () => {
      await request(`${base}/messages/${uid}?${params}`, 'PATCH', { action: operation, destination });
      setNotice(operation === 'trash' ? 'Email moved to Trash.' : operation === 'delete' ? 'Email permanently deleted.' : operation === 'move' ? 'Email moved.' : 'Email updated.');
      if (['trash', 'delete', 'move'].includes(operation) && listing.items.length === 1 && page > 1) setPage(value => value - 1);
      else setRefresh(value => value + 1);
    });
  }
  function deleteEmail(uid: number) {
    const permanent = isTrash(currentFolder);
    if (window.confirm(permanent ? 'Permanently delete this email? This cannot be undone.' : 'Move this email to Trash? You can restore it from Trash.')) void action(uid, permanent ? 'delete' : 'trash');
  }
  function respond(forward = false) {
    if (!opened) return;
    const message = opened.detail;
    setAttachments([]);
    setForwardSource(forward ? { uid: opened.uid, folder, validity: listing.validity, attachments: message.attachments } : null);
    setCompose({ ...emptyCompose, to: forward ? '' : message.replyTo || '',
      subject: `${forward ? 'Fwd' : 'Re'}: ${message.subject || ''}`,
      text: `\n\n---------- ${forward ? 'Forwarded message' : 'Original message'} ----------\nFrom: ${message.from}\nDate: ${message.date || ''}\nTo: ${message.to || ''}\nSubject: ${message.subject || ''}\n\n${message.text}`,
      inReplyTo: forward ? '' : message.messageId || '',
      references: forward ? '' : [...(Array.isArray(message.references) ? message.references : message.references ? [message.references] : []), message.messageId || ''].filter(Boolean).join(' '),
    });
  }
  async function download(index: number, filename: string) {
    await run(async () => {
      const response = await fetch(`${API_URL}/platform/admin/mailboxes${base}/messages/${opened!.uid}/attachments/${index}?${params}`, { headers: { Authorization: `Bearer ${readPlatformToken()}` }, cache: 'no-store' });
      if (!response.ok) { const data = await response.json().catch(() => null); throw new Error(data?.message || 'Attachment download failed'); }
      const url = URL.createObjectURL(await response.blob()); const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }
  function closeCompose() {
    if (window.confirm('Discard this unsaved email?')) { setCompose(null); setAttachments([]); setForwardSource(null); }
  }

  const openedItem = opened ? listing.items.find(item => item.uid === opened.uid) : undefined;
  const locked = busy || !!compose || !!editing;
  const sortedBoxes = [...boxes].sort((a, b) => Number(b.configured) - Number(a.configured));
  const unreadTotal = folders.find(item => item.specialUse === '\\Inbox')?.unread || 0;

  return <div className={styles.panel}>
    {/* Top bar: account, sync state, quick actions */}
    <header className={styles.topbar}>
      <div className={styles.account}>
        <span className={styles.avatar} data-size="lg">{box ? initials(box.name || box.email) : <Mail size={18} />}</span>
        <div className={styles.accountText}>
          <label className={styles.accountSelect}>
            <span className={styles.srOnly}>Mailbox</span>
            <select aria-label="Mailbox" value={selected} disabled={locked || boxesLoading} onChange={event => selectMailbox(event.target.value)}>
              {!boxes.length && <option value="">{boxesLoading ? 'Loading mailboxes…' : 'No mailboxes connected'}</option>}
              {sortedBoxes.map(mailbox => <option key={mailbox.id} value={mailbox.id}>{mailbox.email}{mailbox.configured ? '' : ' — needs password'}</option>)}
            </select>
            <ChevronDown size={16} aria-hidden="true" />
          </label>
          <span className={styles.syncStatus} data-state={!box?.configured ? 'off' : loading ? 'loading' : 'live'}>
            <span className={styles.dot} />
            {!box ? 'No mailbox selected' : !box.configured ? 'Needs mailbox password' : loading ? 'Syncing…' : lastSync ? `Live · checked ${lastSync}` : 'Connecting…'}
          </span>
        </div>
      </div>
      <div className={styles.topActions}>
        <button className={styles.iconButton} title="Refresh inbox" aria-label="Refresh inbox" disabled={busy || loading || boxesLoading} onClick={() => void run(async () => { await loadBoxes(); setRefresh(value => value + 1); })}><RefreshCw size={17} className={loading ? styles.spin : undefined} /></button>
        <button className={styles.iconButton} title="Mailbox settings" aria-label="Mailbox settings" onClick={() => edit(box)} disabled={!box || locked}><Settings size={17} /></button>
        <button className={styles.ghost} onClick={() => edit()} disabled={locked}><Plus size={16} />Connect mailbox</button>
      </div>
    </header>

    {error && <p role="alert" className={styles.error}><AlertCircle size={17} /><span>{error}</span><button className={styles.dismiss} aria-label="Dismiss error" onClick={() => setError('')}><X size={15} /></button></p>}
    {notice && <p role="status" className={styles.notice}><CheckCircle2 size={17} /><span>{notice}</span><button className={styles.dismiss} aria-label="Dismiss message" onClick={() => setNotice('')}><X size={15} /></button></p>}

    {!boxesLoading && !boxes.length && <div className={styles.setup}>
      <span className={styles.setupIcon}><Mail size={28} /></span>
      <h3>Connect your company email</h3>
      <p>Connect an existing mailbox to send, receive, forward and delete email right here in the dashboard.</p>
      <button className={styles.primary} onClick={() => edit()}><Plus size={16} />Connect mailbox</button>
    </div>}
    {box && !box.configured && <div className={styles.setup}>
      <span className={styles.setupIcon}><KeyRound size={26} /></span>
      <h3>{box.email} needs its mailbox password</h3>
      <p>This address cannot send or receive in this panel until its existing mailbox password is saved.</p>
      <div className={styles.actions}><button className={styles.primary} onClick={() => edit(box)}>Enter mailbox password</button>{!!connected.length && <button onClick={() => selectMailbox(connected[0].id)}>Open {connected[0].email}</button>}</div>
    </div>}

    {box?.configured && <div className={styles.workspace} data-reading={opened ? 'true' : undefined}>
      {/* Sidebar */}
      <aside className={styles.sidebar}>
        <button className={`${styles.primary} ${styles.compose}`} disabled={locked} onClick={newEmail}><PenSquare size={17} />Compose</button>
        <nav className={styles.folders} aria-label="Email folders">
          {folders.map(item => <button aria-pressed={folder === item.path} key={item.path} disabled={busy} onClick={() => selectFolder(item.path)}>
            <FolderIcon folder={item} /><span>{folderLabel(item)}</span>{!!item.unread && <small>{item.unread}</small>}
          </button>)}
        </nav>
        {connected.length > 1 && <div className={styles.accounts}>
          <p className={styles.sideHeading}>Accounts</p>
          {connected.map(mailbox => <button key={mailbox.id} aria-pressed={selected === mailbox.id} disabled={locked} onClick={() => selectMailbox(mailbox.id)} title={mailbox.email}>
            <span className={styles.avatar} data-size="sm">{initials(mailbox.name || mailbox.email)}</span><span>{mailbox.email}</span>
          </button>)}
        </div>}
      </aside>

      {/* Message list */}
      <section className={styles.list} aria-label="Emails">
        <div className={styles.listHeading}>
          <h3>{currentFolder ? folderLabel(currentFolder) : folder}</h3>
          <span>{listing.total} {listing.total === 1 ? 'email' : 'emails'}{currentFolder?.specialUse === '\\Inbox' && unreadTotal ? ` · ${unreadTotal} unread` : ''}</span>
        </div>
        <form className={styles.search} role="search" onSubmit={event => { event.preventDefault(); setQuery(search); setPage(1); }}>
          <Search size={16} aria-hidden="true" />
          <input aria-label="Search emails" placeholder="Search mail" value={search} maxLength={200} onChange={event => setSearch(event.target.value)} />
          {query && <button type="button" className={styles.clearSearch} aria-label="Clear search" onClick={() => { setSearch(''); setQuery(''); setPage(1); }}><X size={14} /></button>}
        </form>
        <div className={styles.rows}>
          {loading && !listing.items.length && Array.from({ length: 6 }, (_, index) => <div key={index} className={styles.skeleton} aria-hidden="true"><span /><span /><span /></div>)}
          {loading && <span role="status" className={styles.srOnly}>Loading emails…</span>}
          {!loading && listing.items.length === 0 && <div className={styles.empty}><span className={styles.emptyIcon}><Inbox size={26} /></span><h4>{query ? 'No matches' : 'All clear'}</h4><p>{query ? 'No emails match your search.' : `New emails to ${box.email} appear here automatically.`}</p></div>}
          {listing.items.map(item => <div className={styles.messageRow} data-unread={!item.read || undefined} data-active={opened?.uid === item.uid || undefined} key={`${listing.validity}:${item.uid}`}>
            <button className={styles.message} disabled={busy} onClick={() => void open(item)} aria-pressed={opened?.uid === item.uid}>
              <span className={styles.avatar}>{initials(senderName(item.from))}</span>
              <span className={styles.messageText}>
                <span className={styles.messageTop}><span className={styles.sender}>{senderName(item.from)}</span><time>{shortDate(item.date)}</time></span>
                <span className={styles.subject}>{item.starred && <Star size={13} className={styles.starIcon} />}{item.subject || '(No subject)'}</span>
              </span>
            </button>
            <button className={styles.rowDelete} aria-label={`Delete ${item.subject}`} title={isTrash(currentFolder) ? 'Delete permanently' : 'Delete email'} disabled={busy} onClick={() => deleteEmail(item.uid)}><Trash2 size={15} /></button>
          </div>)}
        </div>
        {listing.total > 30 && <div className={styles.pagination}>
          <span>{(page - 1) * 30 + 1}–{Math.min(page * 30, listing.total)} of {listing.total}</span>
          <div>
            <button className={styles.iconButton} aria-label="Previous page" disabled={busy || loading || page === 1} onClick={() => setPage(value => value - 1)}><ChevronLeft size={17} /></button>
            <button className={styles.iconButton} aria-label="Next page" disabled={busy || loading || page * 30 >= listing.total} onClick={() => setPage(value => value + 1)}><ChevronRight size={17} /></button>
          </div>
        </div>}
      </section>

      {/* Reader */}
      <article className={styles.reader} aria-label="Open email">{opened ? <>
        <div className={styles.readerToolbar}>
          <button className={`${styles.iconButton} ${styles.back}`} aria-label="Back to emails" onClick={() => { detailGeneration.current++; setOpened(null); }}><ArrowLeft size={18} /></button>
          <div className={styles.toolGroup}>
            <button className={styles.iconButton} title={openedItem?.starred ? 'Unstar' : 'Star'} aria-label={openedItem?.starred ? 'Unstar' : 'Star'} aria-pressed={!!openedItem?.starred} disabled={busy} onClick={() => void action(opened.uid, openedItem?.starred ? 'unstar' : 'star')}><Star size={17} className={openedItem?.starred ? styles.starIcon : undefined} /></button>
            <button className={styles.iconButton} title="Mark unread" aria-label="Mark unread" disabled={busy} onClick={() => void action(opened.uid, 'unread')}><MailOpen size={17} /></button>
            <label className={styles.moveSelect} title="Move to folder">
              <FolderInput size={17} aria-hidden="true" />
              <select aria-label="Move message" value="" disabled={busy} onChange={event => { if (event.target.value) void action(opened.uid, 'move', event.target.value); }}><option value="">Move to…</option>{folders.filter(item => item.path !== folder).map(item => <option key={item.path} value={item.path}>{folderLabel(item)}</option>)}</select>
            </label>
            <button className={`${styles.iconButton} ${styles.dangerIcon}`} title={isTrash(currentFolder) ? 'Delete permanently' : 'Delete'} aria-label={isTrash(currentFolder) ? 'Delete permanently' : 'Delete'} disabled={busy} onClick={() => deleteEmail(opened.uid)}><Trash2 size={17} /></button>
          </div>
        </div>
        <h3 className={styles.readerSubject}>{opened.detail.subject || '(No subject)'}</h3>
        <div className={styles.readerMeta}>
          <span className={styles.avatar} data-size="lg">{initials(senderName(opened.detail.from))}</span>
          <div>
            <p className={styles.readerFrom}><strong>{senderName(opened.detail.from)}</strong> <span>{senderEmail(opened.detail.from)}</span></p>
            <p className={styles.readerTo}>to {opened.detail.to || '—'}</p>
          </div>
          <time>{formatDate(opened.detail.date)}</time>
        </div>
        <pre className={styles.body}>{opened.detail.text}</pre>
        {!!opened.detail.attachments.length && <div className={styles.attachments}>
          <p className={styles.sideHeading}>{opened.detail.attachments.length} attachment{opened.detail.attachments.length > 1 ? 's' : ''}</p>
          <div>{opened.detail.attachments.map(file => <button disabled={busy} key={file.index} onClick={() => void download(file.index, file.filename)}><Paperclip size={15} /><span>{file.filename}</span><small>{Math.ceil(file.size / 1024)} KB</small><Download size={14} /></button>)}</div>
        </div>}
        <div className={styles.replyBar}>
          <button disabled={locked} onClick={() => respond()}><Reply size={16} />Reply</button>
          <button disabled={locked} onClick={() => respond(true)}><Forward size={16} />Forward</button>
          {currentFolder?.specialUse === '\\Drafts' && <button disabled={locked} onClick={() => {
            setAttachments([]); setForwardSource({ uid: opened.uid, folder, validity: listing.validity, attachments: opened.detail.attachments });
            setCompose({ ...emptyCompose, to: opened.detail.to?.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] || '', subject: opened.detail.subject || '', text: opened.detail.text });
          }}><PenSquare size={16} />Edit as new draft</button>}
        </div>
      </> : <div className={styles.empty}><span className={styles.emptyIcon}><Mail size={28} /></span><h4>No email selected</h4><p>Pick an email from the list to read, reply, forward or delete it.</p><button className={styles.primary} disabled={locked} onClick={newEmail}><PenSquare size={16} />Write an email</button></div>}</article>
    </div>}

    {/* Mailbox settings dialog */}
    {editing && <div className={styles.overlay}>
      <form className={styles.dialog} role="dialog" aria-modal="true" aria-label={editing === 'new' ? 'Connect existing mailbox' : 'Mailbox settings'} onSubmit={event => { event.preventDefault(); void run(async () => {
        const { password, ...settings } = form;
        const data = await request<{ id: string }>(editing === 'new' ? '' : `/${editing}`, editing === 'new' ? 'POST' : 'PATCH', { ...settings, ...(password ? { password } : {}) });
        setEditing(null); setForm({ ...emptyForm }); await loadBoxes(); selectMailbox(data.id); setRefresh(value => value + 1);
        setNotice('Mailbox settings saved. Test the saved connection to verify sending and receiving.');
      }); }}>
        <div className={styles.dialogHeading}><div><h3>{editing === 'new' ? 'Connect existing mailbox' : 'Mailbox settings'}</h3><p>Create new addresses with your provider first, then connect them here using the mailbox password or an app password.</p></div><button type="button" className={styles.iconButton} disabled={busy} aria-label="Close mailbox settings" onClick={() => { setEditing(null); setForm({ ...emptyForm }); }}><X size={18} /></button></div>
        <div className={styles.dialogBody}>
          {([['Account', ['email', 'name', 'username', 'password']], ['Incoming (IMAP)', ['imapHost', 'imapPort']], ['Outgoing (SMTP)', ['smtpHost', 'smtpPort']]] as const).map(([title, keys]) => <fieldset key={title} className={styles.fieldset}>
            <legend>{title}</legend>
            <div className={styles.fields}>{keys.map(key => <label key={key}>{({ email: 'Email address', name: 'Display name', username: 'Login username (blank = email)', imapHost: 'IMAP host', imapPort: 'IMAP port (993)', smtpHost: 'SMTP host', smtpPort: 'SMTP port (465 or 587)', password: editing === 'new' ? 'Mailbox password' : 'Mailbox password (blank keeps saved)' })[key]}
              <input type={key === 'password' ? 'password' : key === 'email' ? 'email' : key.endsWith('Port') ? 'number' : 'text'} autoComplete={key === 'password' ? 'new-password' : 'off'} value={form[key]} disabled={busy || (key === 'email' && editing !== 'new')} required={!['password', 'username'].includes(key) || (key === 'password' && editing === 'new')} onChange={event => setForm(current => ({ ...current, [key]: key.endsWith('Port') ? Number(event.target.value) : event.target.value }))} />
            </label>)}</div>
          </fieldset>)}
        </div>
        <div className={styles.dialogFooter}>
          {editing !== 'new' && <div className={styles.actions}>
            <button type="button" disabled={busy} onClick={() => void run(async () => { await request(`/${editing}/test`, 'POST'); setNotice('Sending and receiving connections verified.'); })}><PlugZap size={16} />Test connection</button>
            <button type="button" className={styles.danger} disabled={busy} onClick={() => { if (window.confirm('Disconnect this mailbox from the dashboard? Emails and the provider account will remain intact.')) void run(async () => { await request(`/${editing}`, 'DELETE'); setEditing(null); setForm({ ...emptyForm }); await loadBoxes(); setNotice('Mailbox disconnected.'); }); }}>Disconnect</button>
          </div>}
          <button className={styles.primary} disabled={busy} type="submit">{busy ? 'Saving…' : 'Save settings'}</button>
        </div>
      </form>
    </div>}

    {/* Compose dialog */}
    {compose && <div className={styles.overlay}>
      <form className={`${styles.dialog} ${styles.composeDialog}`} role="dialog" aria-modal="true" aria-label={forwardSource ? 'Forward email' : compose.inReplyTo ? 'Reply' : 'New email'} onSubmit={event => { event.preventDefault(); void run(async () => {
        const data = await request<{ warning?: string }>(`${base}/send`, 'POST', composeBody());
        setCompose(null); setAttachments([]); setForwardSource(null); setRefresh(value => value + 1); setNotice(data.warning || `Email sent from ${box?.email}. You can find it in Sent.`);
      }); }}>
        <div className={styles.dialogHeading}><div><h3>{forwardSource ? 'Forward email' : compose.inReplyTo ? 'Reply' : 'New message'}</h3><p>From <strong>{box?.email}</strong></p></div><button type="button" className={styles.iconButton} disabled={busy} aria-label="Discard email" onClick={closeCompose}><X size={18} /></button></div>
        <div className={styles.dialogBody}>
          <div className={styles.composeFields}>{(['to', 'cc', 'bcc', 'subject'] as const).map(key => <label key={key} className={styles.composeLine}><span>{key === 'subject' ? 'Subject' : key.charAt(0).toUpperCase() + key.slice(1)}</span><input autoFocus={key === 'to'} type={key === 'subject' ? 'text' : 'email'} disabled={busy} required={key === 'to' || key === 'subject'} maxLength={key === 'subject' ? 300 : 320} value={compose[key]} onChange={event => setCompose(current => current ? { ...current, [key]: event.target.value } : current)} /></label>)}</div>
          <label className={styles.srOnlyLabel}><span className={styles.srOnly}>Message</span><textarea required disabled={busy} maxLength={200000} rows={12} placeholder="Write your message…" value={compose.text} onChange={event => setCompose(current => current ? { ...current, text: event.target.value } : current)} /></label>
          {!!forwardSource?.attachments.length && <div className={styles.forwardAttachments}><Paperclip size={16} /><span>Original attachments included: {forwardSource.attachments.map(file => file.filename).join(', ')}</span><button type="button" disabled={busy} onClick={() => setForwardSource(current => current ? { ...current, attachments: [] } : null)}>Remove</button></div>}
          {!!attachments.length && <div className={styles.fileChips}>{attachments.map(file => <span key={file.name + file.size}><Paperclip size={13} />{file.name}</span>)}</div>}
        </div>
        <div className={styles.dialogFooter}>
          <div className={styles.actions}>
            <label className={styles.attachButton} title="Attach files (up to 5 files, 5 MB each, 10 MB total)"><Paperclip size={16} /><span>Attach</span><input type="file" multiple disabled={busy} aria-label="Attach files (up to 5 files, 5 MB each, 10 MB total)" onChange={event => {
              const files = Array.from(event.target.files || []);
              const original = forwardSource?.attachments || [];
              if (files.length + original.length > 5 || files.some(file => file.size > 5 * 1024 * 1024) || files.reduce((n, file) => n + file.size, 0) + original.reduce((n, file) => n + file.size, 0) > 10 * 1024 * 1024) {
                setError('Choose up to 5 attachments, 5 MB each and 10 MB total, including forwarded files.'); event.target.value = ''; setAttachments([]); return;
              }
              setAttachments(files);
            }} /></label>
            <button disabled={busy || !compose.to || !compose.subject || !compose.text} type="button" onClick={() => void run(async () => {
              await request(`${base}/drafts`, 'POST', composeBody()); setCompose(null); setAttachments([]); setForwardSource(null); setRefresh(value => value + 1); setNotice('Draft saved.');
            })}><Save size={16} />Save draft</button>
            <button disabled={busy} type="button" className={styles.danger} onClick={closeCompose}>Discard</button>
          </div>
          <button className={styles.primary} disabled={busy} type="submit"><Send size={16} />{busy ? 'Sending…' : 'Send'}</button>
        </div>
      </form>
    </div>}
  </div>;
}

function FolderIcon({ folder }: { folder: Folder }) {
  switch (folder.specialUse) {
    case '\\Inbox': return <Inbox size={17} />;
    case '\\Sent': return <Send size={17} />;
    case '\\Drafts': return <FileText size={17} />;
    case '\\Trash': return <Trash2 size={17} />;
    case '\\Junk': return <ShieldAlert size={17} />;
    case '\\Archive': return <Archive size={17} />;
    default: return <FolderGlyph size={17} />;
  }
}
