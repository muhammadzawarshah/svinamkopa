'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Check, ImagePlus, LayoutPanelTop, Paintbrush, Pencil, RotateCcw, Save, X } from 'lucide-react';
import { API_URL, resolveMedia, tenantHeaders } from '@/lib/config';
import { PLATFORM_SESSION_EVENT, readPlatformToken, readPlatformUser } from '@/lib/platform-session';
import {
  PageDesignSurface,
  cacheOrganizerDesign,
  emptyPage,
  pageDesignCss,
  readCachedOrganizerDesign,
  type PageDesign,
  type SiteDesign,
} from '@/lib/page-design';
import { PageLayoutEditor } from './PageLayoutEditor';
import { moveLayoutItem, type LayoutGroup } from '@/lib/page-layout';
import '@/styles/on-page-editor.css';

const subscribeToMount = () => () => {};
const clientMounted = () => true;
const serverMounted = () => false;

type Selection = { textKey?: string; value: string; imageKey?: string; regionKey: string };
const labels = { background: 'Background', text: 'Text color', button: 'Button color', buttonText: 'Button text' };
const WEDDING_EDITOR_ROLES: string[] = ['owner', 'client', 'platform_super_admin'];

export function OnPageEditor({ page, tenant, userId }: { page: 'website' | 'memories' | 'organizer'; tenant?: string; userId?: string }) {
  const mounted = useSyncExternalStore(subscribeToMount, clientMounted, serverMounted);
  const [document, setDocument] = useState<SiteDesign | null>(() => {
    if (page === 'organizer' && userId) {
      const cached = readCachedOrganizerDesign(userId);
      return cached ? { userId, version: 0, pages: { organizer: cached } } : null;
    }
    return null;
  });
  const [canEdit, setCanEdit] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<PageDesign>(emptyPage);
  const [layoutOpen, setLayoutOpen] = useState(false);
  const [layoutGroups, setLayoutGroups] = useState<LayoutGroup[]>([]);
  const [selected, setSelected] = useState<Selection | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const surface = useRef<PageDesignSurface | null>(null);
  const editingRef = useRef(false);
  const file = useRef<HTMLInputElement>(null);
  const current = editing ? draft : document?.pages[page] ?? emptyPage();
  const dirty = editing && JSON.stringify(draft) !== JSON.stringify(document?.pages[page] ?? emptyPage());
  useEffect(() => {
    const root = window.document.querySelector<HTMLElement>(`[data-wedding-edit-page="${page}"]`);
    if (!root) return;
    const controller = new AbortController();
    const model = new PageDesignSurface(root, page); surface.current = model;
    const refresh = async () => {
      if (editingRef.current || window.document.visibilityState === 'hidden') return;
      if (page === 'organizer') {
        const token = readPlatformToken();
        const user = readPlatformUser();
        if (!token || !userId || user?.role !== 'organizer_owner' || user.id !== userId) {
          setCanEdit(false); setEditing(false); editingRef.current = false; setDocument(null);
          return;
        }
        try {
          const response = await fetch(`${API_URL}/platform/workspace-theme/design`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', signal: controller.signal });
          if (response.ok) {
            const value = await response.json() as { userId: string; canEdit: boolean; design: PageDesign };
            if (!controller.signal.aborted && !editingRef.current && readPlatformToken() === token && value.userId === userId) {
              setDocument({ userId, version: 0, pages: { organizer: value.design } });
              cacheOrganizerDesign(userId, value.design);
              setCanEdit(value.canEdit === true);
            }
          } else if (!controller.signal.aborted) {
            setCanEdit(false); setEditing(false); editingRef.current = false;
          }
        } catch { /* Keep the saved organizer dashboard design available while offline. */ }
        return;
      }
      try { const response = await fetch(`${API_URL}/site/customization`, { headers: tenantHeaders(tenant), cache: 'no-store', signal: controller.signal }); if (response.ok) { const value = await response.json() as SiteDesign; if (!controller.signal.aborted && !editingRef.current) setDocument(value); } } catch { /* Keep the saved page available while offline. */ }
    };
    void refresh();
    const timer = window.setInterval(refresh, 10000);
    window.addEventListener('focus', refresh);
    return () => { controller.abort(); window.clearInterval(timer); window.removeEventListener('focus', refresh); model.destroy(); surface.current = null; };
  }, [page, tenant, userId]);
  useEffect(() => {
    if (page === 'organizer' || !document?.tenantId) return;
    let active = true;
    const check = async () => {
      const token = readPlatformToken();
      // Only the couple, their invited clients and the super admin may edit a wedding's pages
      // (the API refuses everyone else), so other roles do not ask.
      const role = readPlatformUser()?.role;
      if (!token || !role || !WEDDING_EDITOR_ROLES.includes(role)) { setCanEdit(false); setEditing(false); editingRef.current = false; return; }
      try {
        const response = await fetch(`${API_URL}/platform/weddings/${document.tenantId}/customization`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
        const value = response.ok ? await response.json() as { canEdit: boolean } : null;
        if (active && readPlatformToken() === token) { setCanEdit(value?.canEdit === true); if (!value?.canEdit) { setEditing(false); editingRef.current = false; } }
      } catch { if (active) { setCanEdit(false); setEditing(false); setLayoutOpen(false); setSelected(null); editingRef.current = false; } }
    };
    void check(); window.addEventListener(PLATFORM_SESSION_EVENT, check); window.addEventListener('storage', check);
    return () => { active = false; window.removeEventListener(PLATFORM_SESSION_EVENT, check); window.removeEventListener('storage', check); };
  }, [page, document?.tenantId]);
  useEffect(() => {
    editingRef.current = editing;
    const model = surface.current;
    if (!model) return;
    model.root.toggleAttribute('data-wedding-editing', editing);
    model.apply(current);
  }, [current, editing]);
  useEffect(() => {
    if (!editing) return;
    const root = surface.current?.root;
    if (!root) return;
    const click = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest('[data-editor-ui]')) return;
      event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation();
      const model = surface.current!;
      const image = target.closest<HTMLImageElement>('img[data-wedding-image]');
      const placeholder = target.closest<HTMLInputElement | HTMLTextAreaElement>('[data-wedding-placeholder]');
      const text = image || placeholder ? null : model.textAt(event);
      setLayoutOpen(false);
      setSelected({ regionKey: model.regionKey(target), imageKey: image?.dataset.weddingImage, textKey: placeholder?.dataset.weddingPlaceholder ?? (text ? model.textKey(text) : undefined), value: placeholder?.placeholder ?? text?.data ?? '' });
      setError('');
    };
    root.addEventListener('click', click, true);
    return () => root.removeEventListener('click', click, true);
  }, [editing]);
  useEffect(() => {
    if (!dirty) return;
    const leave = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener('beforeunload', leave); return () => window.removeEventListener('beforeunload', leave);
  }, [dirty]);
  function start() { editingRef.current = true; setDraft(structuredClone(document?.pages[page] ?? emptyPage())); setEditing(true); setLayoutOpen(false); setSelected(null); setNotice(''); setError(''); }
  function cancel() { editingRef.current = false; setEditing(false); setLayoutOpen(false); setSelected(null); setError(''); setNotice(''); }
  async function save() {
    if (!document || busy) return;
    setBusy(true); setError('');
    try {
      const token = readPlatformToken();
      if (page === 'organizer') {
        const response = await fetch(`${API_URL}/platform/workspace-theme/design`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ content: draft }) });
        const result = await response.json() as { userId?: string; design?: PageDesign; message?: string };
        if (!response.ok || !result.design) throw new Error(result.message ?? 'Could not save changes');
        if (readPlatformToken() !== token || !userId || result.userId !== userId) return;
        setDocument({ userId, version: 0, pages: { organizer: result.design } });
        cacheOrganizerDesign(userId, result.design);
        setEditing(false); editingRef.current = false; setSelected(null); setNotice('Saved for your dashboard');
        return;
      }
      const response = await fetch(`${API_URL}/platform/weddings/${document.tenantId}/customization`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ page, expectedVersion: document.version, content: draft }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message ?? 'Could not save changes');
      if (readPlatformToken() !== token) return;
      setDocument(result as SiteDesign); setEditing(false); editingRef.current = false; setSelected(null); setNotice('Saved for your wedding');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save changes'); }
    finally { setBusy(false); }
  }
  async function upload(image: File | undefined) {
    if (!image || !selected?.imageKey || !document) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif'].includes(image.type) || image.size > 10 * 1024 * 1024) { setError('Choose a JPG, PNG, WebP, AVIF or GIF image under 10 MB.'); return; }
    const imageKey = selected.imageKey; const token = readPlatformToken();
    setBusy(true); setError('');
    try {
      if (page === 'organizer') {
        const data = new FormData(); data.append('file', image);
        const response = await fetch(`${API_URL}/platform/workspace-theme/media`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: data });
        const result = await response.json() as { url?: string; message?: string };
        if (!response.ok || !result.url) throw new Error(result.message ?? 'Could not upload image');
        if (editingRef.current && readPlatformToken() === token) setDraft(previous => ({ ...previous, images: { ...previous.images, [imageKey]: resolveMedia(result.url!) } }));
        return;
      }
      const sessionResponse = await fetch('/api/access/session', { method: 'POST', headers: { Authorization: `Bearer ${token}`, ...tenantHeaders(tenant) } });
      const session = await sessionResponse.json() as { accessToken?: string };
      if (!sessionResponse.ok || !session.accessToken) throw new Error('Your wedding editing session could not be opened');
      const data = new FormData(); data.append('file', image);
      const response = await fetch(`${API_URL}/admin/media`, { method: 'POST', headers: { Authorization: `Bearer ${session.accessToken}`, ...tenantHeaders(tenant) }, body: data });
      const result = await response.json() as { url?: string; message?: string };
      if (!response.ok || !result.url) throw new Error(result.message ?? 'Could not upload image');
      if (editingRef.current && readPlatformToken() === token) setDraft(previous => ({ ...previous, images: { ...previous.images, [imageKey]: result.url! } }));
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not upload image'); }
    finally { setBusy(false); if (file.current) file.current.value = ''; }
  }
  if (!mounted) return null;
  const saveHint = page === 'organizer'
    ? 'Preview changes here, then Save changes. Only you will see these edits on your organizer dashboard.'
    : 'Preview changes here, then Save changes to share them with your wedding.';
  const toolbarTarget = page === 'organizer' && !editing
    ? window.document.getElementById('organizer-editor-launcher')
    : null;
  const toolbar = canEdit ? <div data-editor-ui="true" className={`we-ui we-toolbar${editing ? ' is-editing' : ''}`} data-page={page}>
      {editing ? <><span className="we-toolbar-note">Click to edit. Use Layout to move blocks.</span><button type="button" aria-pressed={layoutOpen} onClick={() => { setLayoutGroups(surface.current?.layout.groups() ?? []); setLayoutOpen(!layoutOpen); setSelected(null); }} disabled={busy}><LayoutPanelTop size={15}/>Layout</button><button type="button" onClick={() => { setLayoutOpen(false); setSelected({ regionKey: 'page', value: '' }); }} disabled={busy}><Paintbrush size={15}/>Colors</button><button type="button" onClick={() => { setDraft(emptyPage()); setLayoutOpen(false); setSelected(null); }} disabled={busy}><RotateCcw size={15}/>Reset</button><button type="button" onClick={cancel} disabled={busy}><X size={15}/>Cancel</button><button type="button" className="we-save" disabled={busy || !dirty} onClick={() => void save()}><Save size={15}/>{busy ? 'Saving...' : 'Save changes'}</button></> : <button type="button" className="we-edit" title={page === 'organizer' ? 'Edit dashboard' : 'Edit this page'} onClick={start}><Pencil size={15}/>{page === 'organizer' ? 'Edit dashboard' : 'Edit this page'}</button>}
    </div> : null;
  return createPortal(<div data-editor-ui="true" className="we-ui">
    <style>{pageDesignCss(page, current.styles)}</style>
    {toolbarTarget ? createPortal(toolbar, toolbarTarget) : toolbar}
    {canEdit && editing && layoutOpen && <PageLayoutEditor groups={layoutGroups} layout={draft.layout} busy={busy} onClose={() => setLayoutOpen(false)} onMove={(group, source, target) => setDraft(previous => ({ ...previous, layout: moveLayoutItem(previous.layout, group, source, target) }))} onReset={group => setDraft(previous => { const layout = { ...previous.layout }; delete layout[group.key]; return { ...previous, layout }; })}/>}
    {canEdit && editing && selected && <section className="we-panel" aria-label="Edit page element"><header><strong>{selected.imageKey ? 'Change image' : selected.textKey ? 'Edit text' : 'Page colors'}</strong><button type="button" aria-label="Close editor" onClick={() => setSelected(null)}><X size={17}/></button></header>
      {selected.textKey && <><label htmlFor="we-text">Text</label><textarea id="we-text" rows={4} disabled={busy} maxLength={3000} value={selected.value} onChange={event => setSelected({ ...selected, value: event.target.value })}/><button type="button" className="we-apply" disabled={busy} onClick={() => { setDraft(previous => ({ ...previous, texts: { ...previous.texts, [selected.textKey!]: selected.value } })); setSelected(null); }}><Check size={14}/>Apply text</button></>}
      {selected.imageKey && <><input ref={file} type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif" hidden onChange={event => void upload(event.target.files?.[0])}/><button type="button" className="we-apply" disabled={busy} onClick={() => file.current?.click()}><ImagePlus size={16}/>{busy ? 'Uploading...' : 'Upload image'}</button><button type="button" className="we-reset" disabled={busy} onClick={() => setDraft(previous => { const images = { ...previous.images }; delete images[selected.imageKey!]; return { ...previous, images }; })}><RotateCcw size={13}/>Use original image</button></>}
      <fieldset disabled={busy}><legend>{selected.regionKey === 'page' ? 'Page colors' : 'Section colors'}</legend>{(Object.keys(labels) as Array<keyof typeof labels>).map(property => <label className="we-color" key={property}><span>{labels[property]}</span><input type="color" aria-label={labels[property]} value={draft.styles[selected.regionKey]?.[property] ?? (property === 'background' || property === 'buttonText' ? '#ffffff' : property === 'button' ? '#7c8069' : '#555c4c')} onChange={event => setDraft(previous => ({ ...previous, styles: { ...previous.styles, [selected.regionKey]: { ...previous.styles[selected.regionKey], [property]: event.target.value } } }))}/></label>)}</fieldset><button type="button" className="we-reset" disabled={busy} onClick={() => setDraft(previous => { const styles = { ...previous.styles }; delete styles[selected.regionKey]; return { ...previous, styles }; })}><RotateCcw size={13}/>Reset colors</button>
      <p className="we-hint">{saveHint}</p>
    </section>}
    {(error || notice) && <div className={`we-notice${error ? ' is-error' : ''}`} role={error ? 'alert' : 'status'}>{error || notice}<button type="button" onClick={() => { setError(''); setNotice(''); }} aria-label="Dismiss"><X size={14}/></button></div>}
  </div>, window.document.body);
}
