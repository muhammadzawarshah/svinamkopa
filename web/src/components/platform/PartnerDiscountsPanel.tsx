'use client';

import { useEffect, useState } from 'react';
import { platformApi, type PartnerDiscountSettings } from '@/lib/platform-api';
import '@/styles/organizer-credits.css';

type TierDraft = { key: string; minPaidWeddings: string; discountPercent: string };
type Draft = { coupleDiscountPercent: string; tiers: TierDraft[] };

let nextKey = 0;
const key = () => `tier-${nextKey++}`;
const draftFor = (settings: PartnerDiscountSettings): Draft => ({
  coupleDiscountPercent: String(settings.coupleDiscountPercent),
  tiers: settings.tiers.map(tier => ({ key: key(), minPaidWeddings: String(tier.minPaidWeddings), discountPercent: String(tier.discountPercent) })),
});
const same = (a: Draft, b: Draft) => a.coupleDiscountPercent === b.coupleDiscountPercent &&
  JSON.stringify(a.tiers.map(({ minPaidWeddings, discountPercent }) => [minPaidWeddings, discountPercent])) ===
  JSON.stringify(b.tiers.map(({ minPaidWeddings, discountPercent }) => [minPaidWeddings, discountPercent]));

/**
 * Super admin: the two partner discounts.
 * 1. Organiser monthly-fee discount, unlocked by how many of their weddings'
 *    couples have bought a package.
 * 2. Default discount for couples who came through an organiser (each
 *    organiser can be given their own rate on the Organizers page).
 */
export function PartnerDiscountsPanel() {
  const [saved, setSaved] = useState<Draft | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    platformApi.adminPartnerDiscounts()
      .then(settings => { const d = draftFor(settings); setSaved(d); setDraft(d); })
      .catch(err => setError(err instanceof Error ? err.message : 'Could not load partner discounts'));
  }, []);

  function update(change: (d: Draft) => Draft) { setDraft(d => d && change(d)); setNotice(''); }
  function setTier(k: string, field: 'minPaidWeddings' | 'discountPercent', value: string) {
    update(d => ({ ...d, tiers: d.tiers.map(t => t.key === k ? { ...t, [field]: value } : t) }));
  }

  async function save() {
    if (!draft) return;
    setError(''); setNotice('');
    const couple = Number(draft.coupleDiscountPercent);
    if (!Number.isFinite(couple) || couple < 0 || couple > 100) return setError('Couple discount must be between 0 and 100%.');
    const tiers = draft.tiers.map(t => ({ minPaidWeddings: Number(t.minPaidWeddings), discountPercent: Number(t.discountPercent) }));
    if (tiers.some(t => !Number.isInteger(t.minPaidWeddings) || t.minPaidWeddings < 1)) return setError('Each tier needs a whole number of paid weddings (1 or more).');
    if (tiers.some(t => !(t.discountPercent > 0 && t.discountPercent <= 100))) return setError('Each tier discount must be more than 0 and at most 100%.');
    if (new Set(tiers.map(t => t.minPaidWeddings)).size !== tiers.length) return setError('Two tiers cannot start at the same number of weddings.');
    setBusy(true);
    try {
      const result = await platformApi.adminUpdatePartnerDiscounts({ coupleDiscountPercent: couple, tiers: tiers.sort((a, b) => a.minPaidWeddings - b.minPaidWeddings) });
      const d = draftFor(result); setSaved(d); setDraft(d); setNotice('Partner discounts saved. They apply to new checkouts and the next monthly renewals.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save partner discounts'); }
    finally { setBusy(false); }
  }

  const dirty = !!draft && !!saved && !same(draft, saved);

  return <section className="oc-admin" aria-labelledby="partner-discounts-title">
    <h2 className="pf-card-title" id="partner-discounts-title">Partner discounts</h2>
    <p className="pf-card-sub">A wedding counts for an organizer when they created it, invited the couple, and the couple bought a package. Use these discounts to reward organizers and the couples they bring.</p>
    {error && <p className="pf-error" role="alert">{error}</p>}
    {notice && <p className="pf-hint" role="status">{notice}</p>}
    {!draft ? !error && <p>Loading partner discounts...</p> : <form className="oc-discount-grid" onSubmit={e => { e.preventDefault(); void save(); }}>
      <div className="pf-card pf-form oc-admin-fields">
        <h3 className="pf-card-title">Couple discount</h3>
        <p className="pf-hint">Taken off the package price for every couple whose wedding was created by an organizer. You can set a different rate for one organizer from the Organizers page.</p>
        <label className="pf-label">Default discount (%)
          <input className="pf-input" type="number" min={0} max={100} step={0.5} required value={draft.coupleDiscountPercent} onChange={e => update(d => ({ ...d, coupleDiscountPercent: e.target.value }))} />
        </label>
        <p className="pf-hint">Example: 10% means a €20.00 package costs €18.00 for a couple who came through an organizer.</p>
      </div>
      <div className="pf-card pf-form oc-admin-fields">
        <h3 className="pf-card-title">Organizer discount tiers</h3>
        <p className="pf-hint">The organizer gets this discount on their own monthly plan once enough of their couples have subscribed. The highest tier reached applies, and it is recalculated before every renewal.</p>
        <div className="oc-tiers">
          {draft.tiers.length === 0 && <p className="pf-muted">No tiers yet — organizers pay the full monthly price.</p>}
          {draft.tiers.map((tier, index) => <div className="oc-tier" key={tier.key}>
            <label className="pf-label">From paid weddings
              <input className="pf-input" type="number" min={1} step={1} required aria-label={`Tier ${index + 1} paid weddings`} value={tier.minPaidWeddings} onChange={e => setTier(tier.key, 'minPaidWeddings', e.target.value)} />
            </label>
            <label className="pf-label">Discount (%)
              <input className="pf-input" type="number" min={0.5} max={100} step={0.5} required aria-label={`Tier ${index + 1} discount`} value={tier.discountPercent} onChange={e => setTier(tier.key, 'discountPercent', e.target.value)} />
            </label>
            <button type="button" className="pf-btn pf-btn-sm" aria-label={`Remove tier ${index + 1}`} onClick={() => update(d => ({ ...d, tiers: d.tiers.filter(t => t.key !== tier.key) }))}>Remove</button>
          </div>)}
        </div>
        <div className="pf-row">
          <button type="button" className="pf-btn pf-btn-sm" disabled={draft.tiers.length >= 20} onClick={() => update(d => {
            const last = d.tiers.at(-1);
            return { ...d, tiers: [...d.tiers, { key: key(), minPaidWeddings: String(last ? Number(last.minPaidWeddings) + 5 : 5), discountPercent: String(last ? Math.min(100, Number(last.discountPercent) + 5) : 10) }] };
          })}>+ Add tier</button>
        </div>
        <p className="pf-hint">Example: “5 → 10%” and “10 → 20%” gives 10% off from 5 paid weddings and 20% off from 10.</p>
      </div>
      <div className="pf-row" style={{ gridColumn: '1 / -1' }}>
        <button className="pf-btn pf-btn-primary" disabled={busy || !dirty}>{busy ? 'Saving...' : 'Save discounts'}</button>
        <button type="button" className="pf-btn" disabled={busy || !dirty} onClick={() => saved && setDraft(saved)}>Reset</button>
      </div>
    </form>}
  </section>;
}
