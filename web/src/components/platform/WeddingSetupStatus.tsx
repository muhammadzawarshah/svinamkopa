import { ArrowUpRight, Check, CheckCircle2, CircleDashed, ClipboardList } from 'lucide-react';
import type { WeddingSetup } from '@/lib/platform-api';
import { isWeddingSetupComplete, setupEditorSections } from '@/lib/wedding-setup';

export function WeddingSetupStatus({ setup, slug, features, permissions }: { setup: WeddingSetup; slug: string; features: string[]; permissions: string[] | null }) {
  const complete = isWeddingSetupComplete(setup);
  const canEdit = (key: string) => permissions === null || permissions.includes(setupEditorSections[key] ?? 'settings');
  const pending = setup.sections.filter(section => !section.ready);
  const firstEditable = pending.find(section => canEdit(section.key));
  const editor = (key?: string) => `/admin?tenant=${encodeURIComponent(slug)}${key ? `#${setupEditorSections[key] ?? 'settings'}` : ''}`;
  const home = features.includes('website') ? `/website?tenant=${encodeURIComponent(slug)}` : features.includes('memories') ? `/memories?tenant=${encodeURIComponent(slug)}` : null;
  const hasEditor = permissions === null || permissions.length > 0;
  return <section className={`wedding-setup-status${complete ? ' is-complete' : ''}`} aria-label="Wedding website setup status">
    <div className="wedding-setup-status-head"><span className="wedding-setup-mark">{complete ? <CheckCircle2 size={25}/> : <ClipboardList size={25}/>}</span><div className="wedding-setup-status-copy"><p className="wedding-setup-label">{complete ? 'Website setup complete' : 'Website setup pending'}</p><h2>{complete ? 'Your wedding website setup is complete' : 'A few details still need your attention'}</h2><p>{complete ? `All ${setup.total} website setup sections are complete. You can review the wedding or update it whenever you need.` : `${setup.ready} of ${setup.total} sections ready. ${pending.length} ${pending.length === 1 ? 'section is' : 'sections are'} still pending.`}</p></div><div className="wedding-setup-actions">{!complete && firstEditable ? <a className="pf-btn pf-btn-primary" href={editor(firstEditable.key)}>Finish setup <ArrowUpRight size={15}/></a> : home ? <a className="pf-btn pf-btn-primary" href={home}>View wedding <ArrowUpRight size={15}/></a> : null}{complete && hasEditor && <a className="wedding-setup-edit" href={editor()}>Edit setup</a>}</div></div>
    <div className="wedding-setup-meter" role="progressbar" aria-label="Wedding setup completion" aria-valuemin={0} aria-valuemax={setup.total} aria-valuenow={setup.ready}><span style={{ width: `${setup.total ? Math.min(100, setup.ready / setup.total * 100) : 0}%` }}/></div>
    {complete ? <div className="wedding-setup-completed-sections">{setup.sections.map(section => <span key={section.key}><Check size={12}/>{section.label}</span>)}</div> : <div className="wedding-setup-checklist">{setup.sections.map(section => <div className={section.ready ? 'is-ready' : ''} key={section.key}><span>{section.ready ? <CheckCircle2 size={16}/> : <CircleDashed size={16}/>}<strong>{section.label}</strong></span>{section.ready ? <small>Complete</small> : canEdit(section.key) ? <a href={editor(section.key)}>Add details <ArrowUpRight size={12}/></a> : <small>Pending</small>}</div>)}</div>}
  </section>;
}
