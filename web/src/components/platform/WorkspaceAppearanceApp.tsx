'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Palette, RotateCcw, Save } from 'lucide-react';
import { platformApi } from '@/lib/platform-api';
import { readPlatformToken } from '@/lib/platform-session';
import { DEFAULT_WORKSPACE_COLORS, publishWorkspaceColors, sameColors, type WorkspaceColors } from '@/lib/workspace-theme';
import { PlatformShell } from './PlatformShell';
import '@/styles/workspace-appearance.css';
import {PlanningModal} from './PlanningModal';

const FIELDS: Array<{ key: keyof WorkspaceColors; label: string; description: string }> = [
  { key: 'background', label: 'Page background', description: 'The space behind your dashboard content.' },
  { key: 'surface', label: 'Cards and panels', description: 'Wedding cards, panels and form fields.' },
  { key: 'sidebar', label: 'Sidebar', description: 'Your workspace navigation.' },
  { key: 'header', label: 'Header', description: 'The bar with your logo and profile.' },
  { key: 'accent', label: 'Buttons and accents', description: 'Primary actions and selected items.' },
];
const PRESETS: Array<{ name: string; colors: WorkspaceColors }> = [
  { name: 'Sage & ivory', colors: DEFAULT_WORKSPACE_COLORS },
  { name: 'Rose garden', colors: { background: '#fbf3f2', surface: '#fffafa', sidebar: '#f5e5e4', header: '#fffafa', accent: '#96586b' } },
  { name: 'Ocean blue', colors: { background: '#f0f5f8', surface: '#ffffff', sidebar: '#213e53', header: '#ffffff', accent: '#316b8c' } },
  { name: 'Evening olive', colors: { background: '#20271f', surface: '#303a2e', sidebar: '#192017', header: '#283124', accent: '#c5d4ad' } },
];
export function WorkspaceAppearanceApp() {
  const router = useRouter();
  const [account, setAccount] = useState<{ userId: string; colors: WorkspaceColors | null } | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const token = readPlatformToken();
    if (!token) { router.replace('/login?next=%2Forganizer%2Fappearance'); return; }
    let active = true;
    (async () => {
      const account = await platformApi.me();
      if (!active || readPlatformToken() !== token) return;
      if (account.user.role !== 'organizer_owner') { router.replace('/organizer'); return; }
      const result = await platformApi.workspaceTheme();
      if (active && readPlatformToken() === token) setAccount({ userId: account.user.id, colors: result.colors });
    })().catch(e => { if (active) setError(e instanceof Error ? e.message : 'Could not load dashboard colors'); });
    return () => { active = false; };
  }, [router]);
  return <PlatformShell><div className="wa-page"><header className="wa-heading"><p className="pf-eyebrow">YOUR WORKSPACE</p><h1>Dashboard appearance</h1><p>Make your workspace feel like yours.</p></header>
    {error && <p className="pf-error" role="alert">{error}</p>}
    {!account && !error && <p role="status">Loading dashboard colors...</p>}
    {account && <AppearanceEditor key={account.userId} userId={account.userId} initial={account.colors} />}
  </div></PlatformShell>;
}
function AppearanceEditor({ userId, initial }: { userId: string; initial: WorkspaceColors | null }) {
  const [open,setOpen]=useState(false);
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial ?? DEFAULT_WORKSPACE_COLORS);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const savedRef = useRef(initial);
  useEffect(() => () => publishWorkspaceColors(userId, savedRef.current), [userId]);
  const dirty = !sameColors(draft, saved ?? DEFAULT_WORKSPACE_COLORS);
  function preview(colors: WorkspaceColors) { setDraft(colors); setMessage(''); setError(''); publishWorkspaceColors(userId, sameColors(colors, saved ?? DEFAULT_WORKSPACE_COLORS) ? saved : colors); }
  function cancel() { setDraft(saved ?? DEFAULT_WORKSPACE_COLORS); publishWorkspaceColors(userId, saved); setError(''); setMessage('Changes cancelled.');setOpen(false); }
  async function save(reset = false) {
    if (busy) return;
    setBusy(true); setError(''); setMessage('');
    try {
      const result = reset ? await platformApi.resetWorkspaceTheme() : await platformApi.saveWorkspaceTheme(draft);
      savedRef.current = result.colors; setSaved(result.colors); setDraft(result.colors ?? DEFAULT_WORKSPACE_COLORS);
      publishWorkspaceColors(userId, result.colors, true);
      setMessage(reset ? 'Original dashboard colors restored.' : 'Dashboard colors saved.');setOpen(false);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save dashboard colors'); }
    finally { setBusy(false); }
  }
  return <><div className="wa-private-note"><Palette size={20}/><div><strong>Only your organizer dashboard</strong><p>These colors are private to your account. Your team and wedding guests keep their existing colors.</p></div></div>
    <button type="button" className="pf-btn pf-btn-primary" onClick={()=>setOpen(true)}>Edit appearance</button>{!open&&message&&<p role="status">{message}</p>}
    {open&&<PlanningModal title="Edit dashboard appearance" onClose={cancel} busy={busy}><div className="wa-page planning-form"><h3>Edit dashboard appearance</h3><section className="pf-card wa-card" aria-labelledby="wa-presets"><h2 id="wa-presets">Choose a starting palette</h2><p>Preview a palette, then fine-tune any color below.</p><div className="wa-presets">{PRESETS.map(preset => <button type="button" key={preset.name} disabled={busy} aria-pressed={sameColors(draft, preset.colors)} onClick={() => preview(preset.colors)}><span className="wa-swatches" aria-hidden="true">{Object.values(preset.colors).map((color, index) => <i key={index} style={{ background: color }}/>)}</span><span>{preset.name}</span>{sameColors(draft, preset.colors) && <Check size={15}/>}</button>)}</div></section>
    <section className="pf-card wa-card" aria-labelledby="wa-custom"><h2 id="wa-custom">Your colors</h2><p>Changes preview here immediately. Text colors adjust automatically for readability.</p><div className="wa-fields">{FIELDS.map(field => <label key={field.key} className="wa-field"><span>{field.label}</span><span className="wa-color-control"><input type="color" aria-label={field.label} value={draft[field.key]} disabled={busy} onChange={event => preview({ ...draft, [field.key]: event.target.value })}/><output>{draft[field.key].toUpperCase()}</output></span><small>{field.description}</small></label>)}</div>
    {error && <p className="pf-error" role="alert">{error}</p>}{message && <p className="wa-feedback" role="status">{message}</p>}
    <div className="wa-actions"><button type="button" className="pf-btn pf-btn-primary" disabled={busy || !dirty} onClick={() => void save()}><Save size={16}/>{busy ? 'Saving...' : 'Save colors'}</button><button type="button" className="pf-btn" disabled={busy || !dirty} onClick={cancel}>Cancel changes</button><button type="button" className="pf-btn wa-reset" disabled={busy || (!saved && !dirty)} onClick={() => void save(true)}><RotateCcw size={16}/>Restore original colors</button></div></section>
  </div></PlanningModal>}
  </>;
}
