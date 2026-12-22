'use client';

import { useEffect, useState } from 'react';
import { platformApi, type OrganizerPackage } from '@/lib/platform-api';
import { parseMoney } from '@/lib/money';
import '@/styles/organizer-credits.css';

type Draft = { name: string; tagline: string; credits: string; price: string; yearlyPrice: string; currency: string; active: boolean; featured: boolean; unlimited: boolean; referralPercent: string };
const draftFor = (p: OrganizerPackage): Draft => ({ name: p.name, tagline: p.tagline, credits: String(p.credits), price: p.price === null ? '' : (p.price / 100).toFixed(2), yearlyPrice: p.yearlyPrice == null ? '' : (p.yearlyPrice / 100).toFixed(2), currency: p.currency, active: p.active, featured: p.featured,
  unlimited: !!p.unlimited, referralPercent: String(p.referralPercent ?? 0) });
export function OrganizerPackagesPanel() {
  const [packages, setPackages] = useState<OrganizerPackage[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const dirty = packages.some(p => JSON.stringify(drafts[p.id]) !== JSON.stringify(draftFor(p)));
  useEffect(() => {
    platformApi.adminOrganizerPackages().then(packs => { setPackages(packs); setDrafts(Object.fromEntries(packs.map(p => [p.id, draftFor(p)]))); })
      .catch(err => setError(err instanceof Error ? err.message : 'Could not load organizer packages')).finally(() => setLoading(false));
  }, []);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  function field(id: string, key: keyof Draft, value: string | boolean) { setDrafts(prev => ({ ...prev, [id]: { ...prev[id], [key]: value } })); setNotice(''); }
  async function save(id: string) {
    setError(''); setNotice(''); setBusy(id);
    try {
      const d = drafts[id]; const credits = Number(d.credits);
      if (!Number.isInteger(credits) || credits < 1 || credits > 100000) throw new Error('Enter a whole number of weddings per month between 1 and 100,000.');
      const price = d.price.trim() ? parseMoney(d.price) : null;
      if (price !== null && price < 50) throw new Error('Set a price of at least 0.50, or leave it blank while undecided.');
      const yearlyPrice = d.yearlyPrice.trim() ? parseMoney(d.yearlyPrice) : null;
      if (yearlyPrice !== null && yearlyPrice < 50) throw new Error('Set a yearly price of at least 0.50, or leave it blank for monthly only.');
      const referralPercent = Number(d.referralPercent || 0);
      if (!Number.isFinite(referralPercent) || referralPercent < 0 || referralPercent > 100) throw new Error('Referral share must be between 0 and 100%.');
      const saved = await platformApi.updateOrganizerPackage(id, { ...d, credits, price, yearlyPrice, referralPercent });
      setPackages(prev => prev.map(p => p.id === id ? saved : p));
      setDrafts(prev => ({ ...prev, [id]: draftFor(saved) })); setNotice(`${saved.name} saved.`);
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save organizer package'); }
    finally { setBusy(null); }
  }
  return <section className="oc-admin" aria-labelledby="organizer-packages-title">
    <h2 className="pf-card-title" id="organizer-packages-title">Organizer monthly plans</h2>
    <p className="pf-card-sub">Subscriptions that renew automatically, monthly or yearly. Each month adds the set number of wedding credits (one credit creates one wedding), or gives unlimited weddings. A referral share takes part of what the organizer&apos;s couples pay off the organizer&apos;s next monthly fee. Couple packages stay separate. Price changes apply to new subscriptions. Leave a price blank until it is decided.</p>
    {error && <p className="pf-error" role="alert">{error}</p>}{notice && <p className="pf-hint" role="status">{notice}</p>}
    {loading ? <p>Loading organizer packages...</p> : <div className="oc-grid">{packages.map(p => {
      const d = drafts[p.id]; if (!d) return null;
      return <form className="pf-card pf-form oc-admin-fields" key={p.id} onSubmit={e => { e.preventDefault(); void save(p.id); }}>
        <h3 className="pf-card-title">{p.name}</h3>
        <label className="pf-label">Name<input className="pf-input" value={d.name} maxLength={80} required onChange={e => field(p.id, 'name', e.target.value)} /></label>
        <label className="pf-label">Tagline<input className="pf-input" value={d.tagline} maxLength={160} onChange={e => field(p.id, 'tagline', e.target.value)} /></label>
        <label><input type="checkbox" checked={d.unlimited} onChange={e => field(p.id, 'unlimited', e.target.checked)} /> Unlimited weddings</label>
        {!d.unlimited && <label className="pf-label">Weddings per month<input className="pf-input" type="number" min="1" max="100000" step="1" required value={d.credits} onChange={e => field(p.id, 'credits', e.target.value)} /></label>}
        <label className="pf-label">Referral share (%)<input className="pf-input" type="number" min="0" max="100" step="0.5" value={d.referralPercent} onChange={e => field(p.id, 'referralPercent', e.target.value)} />
          <span className="pf-hint">This share of what the organizer&apos;s couples pay comes off the organizer&apos;s next monthly fee. 0 turns it off.</span></label>
        <label className="pf-label">Monthly price<input className="pf-input" type="number" min="0.50" step="0.01" placeholder="Not set" value={d.price} onChange={e => field(p.id, 'price', e.target.value)} /></label>
        <label className="pf-label">Yearly price<input className="pf-input" type="number" min="0.50" step="0.01" placeholder="Monthly only" value={d.yearlyPrice} onChange={e => field(p.id, 'yearlyPrice', e.target.value)} />
          <span className="pf-hint">{(() => { const m = Number(d.price), y = Number(d.yearlyPrice); return m > 0 && y > 0 ? `Saves ${Math.round((1 - y / (m * 12)) * 100)}% against 12 monthly payments.` : 'Billed once a year. Leave blank to offer this package monthly only.'; })()}</span></label>
        <label className="pf-label">Currency<input className="pf-input" value={d.currency} minLength={3} maxLength={3} required onChange={e => field(p.id, 'currency', e.target.value.toUpperCase())} /></label>
        <label><input type="checkbox" checked={d.active} onChange={e => field(p.id, 'active', e.target.checked)} /> Available on pricing page</label>
        <label><input type="checkbox" checked={d.featured} onChange={e => field(p.id, 'featured', e.target.checked)} /> Featured package</label>
        <div className="pf-row"><button className="pf-btn pf-btn-primary" disabled={busy !== null || JSON.stringify(d) === JSON.stringify(draftFor(p))}>{busy === p.id ? 'Saving...' : 'Save package'}</button><button type="button" className="pf-btn" disabled={busy !== null} onClick={() => setDrafts(prev => ({ ...prev, [p.id]: draftFor(p) }))}>Reset</button></div>
      </form>;
    })}</div>}
  </section>;
}
