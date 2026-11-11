'use client';

import { useEffect, useState } from 'react';
import { OrganizerPackagesPanel } from './OrganizerPackagesPanel';
import { PartnerDiscountsPanel } from './PartnerDiscountsPanel';
import { parseMoney } from '@/lib/money';
import { platformApi, type Plan } from '@/lib/platform-api';

/** Prices are stored in cents; the form works in whole currency units. */
const toInput = (minorUnits: number) => (minorUnits ? (minorUnits / 100).toFixed(2) : '0.00');

function storageBytes(value:string):number|null {
  if(!value.trim())return null;
  const bytes=Number(value)*1_000_000_000;
  if(!Number.isSafeInteger(bytes)||bytes<0)throw new Error('Enter a valid storage allowance in GB, or leave it blank while undecided.');
  return bytes;
}
type Draft = {
  name: string;
  tagline: string;
  highlights: string;
  priceMonthly: string;
  priceYearly: string;
  priceLifetime: string;
  currency: string;
  featured: boolean;
  active: boolean;
  storageGb: string;
  trialStorageGb: string;
};

const draftFor = (plan: Plan): Draft => ({
  storageGb: plan.storageLimitBytes==null?'':String(plan.storageLimitBytes/1_000_000_000),
  trialStorageGb: plan.trialStorageLimitBytes==null?'':String(plan.trialStorageLimitBytes/1_000_000_000),
  name:          plan.name,
  tagline:       plan.tagline ?? '',
  highlights:    (plan.highlights ?? []).join('\n'),
  priceMonthly:  toInput(plan.priceMonthly),
  priceYearly:   toInput(plan.priceYearly),
  priceLifetime: toInput(plan.priceLifetime),
  currency:      plan.currency,
  featured:      plan.featured,
  active:        plan.active,
});

const isDirty = (draft: Draft, plan: Plan) =>
  draft.storageGb !== (plan.storageLimitBytes==null?'':String(plan.storageLimitBytes/1_000_000_000)) ||
  draft.trialStorageGb !== (plan.trialStorageLimitBytes==null?'':String(plan.trialStorageLimitBytes/1_000_000_000)) ||
  draft.name          !== plan.name ||
  draft.tagline       !== (plan.tagline ?? '') ||
  draft.highlights    !== (plan.highlights ?? []).join('\n') ||
  draft.priceMonthly  !== toInput(plan.priceMonthly) ||
  draft.priceYearly   !== toInput(plan.priceYearly) ||
  draft.priceLifetime !== toInput(plan.priceLifetime) ||
  draft.currency      !== plan.currency ||
  draft.featured      !== plan.featured ||
  draft.active        !== plan.active;

/**
 * Where the business sets what it charges. Saving here changes the public
 * pricing page immediately — but never what an existing customer already
 * agreed to, which is frozen on their subscription row at purchase time.
 */
export function PackagesPanel() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    platformApi
      .adminAllPlans()
      .then((loaded) => {
        setPlans(loaded);
        setDrafts(Object.fromEntries(loaded.map((p) => [p.id, draftFor(p)])));
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load packages'))
      .finally(() => setLoading(false));
  }, []);

  // True if ANY plan has unsaved changes.
  const anyDirty = plans.some((p) => {
    const d = drafts[p.id];
    return d && isDirty(d, p);
  });

  // Warn before navigating away with unsaved changes.
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (anyDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [anyDirty]);

  function setField(planId: string, key: keyof Draft, value: Draft[keyof Draft]) {
    setDrafts((prev) => ({ ...prev, [planId]: { ...prev[planId], [key]: value } }));
  }

  function discard() {
    setDrafts(Object.fromEntries(plans.map((p) => [p.id, draftFor(p)])));
  }

  async function saveAll() {
    const dirty = plans.filter((p) => drafts[p.id] && isDirty(drafts[p.id], p));
    if (!dirty.length) return;
    setSaving('all');
    setError('');
    try {
      const saved = await Promise.all(
        dirty.map((p) => {
          const d = drafts[p.id];
          return platformApi.adminUpdatePlan(p.id, {
            storageLimitBytes: storageBytes(d.storageGb),
            trialStorageLimitBytes: storageBytes(d.trialStorageGb),
            name:          d.name.trim(),
            tagline:       d.tagline.trim(),
            highlights:    d.highlights.split('\n').map((l) => l.trim()).filter(Boolean),
            priceMonthly:  parseMoney(d.priceMonthly),
            priceYearly:   parseMoney(d.priceYearly),
            priceLifetime: parseMoney(d.priceLifetime),
            currency:      d.currency.trim().toUpperCase(),
            featured:      d.featured,
            active:        d.active,
          });
        }),
      );
      setPlans((prev) => prev.map((p) => saved.find((s) => s.id === p.id) ?? p));
      setDrafts((prev) => {
        const next = { ...prev };
        saved.forEach((s) => { next[s.id] = draftFor(s); });
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save packages');
    } finally {
      setSaving(null);
    }
  }

  if (loading) {
    return (
      <div className="pf-grid pf-grid-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="pf-card" style={{ display: 'grid', gap: 12 }}>
            {[60, 80, 50, 50, 50, 50].map((w, j) => (
              <span key={j} className="pf-skeleton-cell" style={{ width: `${w}%` }} />
            ))}
          </div>
        ))}
      </div>
    );
  }

  if (error && !plans.length) {
    return (
      <div className="pf-error-panel">
        <div className="pf-error-panel-body">
          <p className="pf-error-panel-title">Could not load packages</p>
          <p className="pf-error-panel-msg">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <>
      <h2 className="pf-card-title" style={{ marginBottom: 20 }}>Couple packages</h2>
      <div className="pf-grid pf-grid-3">
        {plans.map((plan) => {
          const draft = drafts[plan.id];
          if (!draft) return null;
          const dirty = isDirty(draft, plan);
          return (
            <div key={plan.id} className="pf-card pf-form" style={{ gap: 14, display: 'grid' }}>
              <div className="pf-spread">
                <h3 className="pf-card-title" style={{ fontSize: 17 }}>{plan.name}</h3>
                <span className="pf-tag pf-mono">{plan.key}</span>
              </div>
              <p className="pf-card-sub" style={{ marginBottom: 0 }}>
                Unlocks: {plan.features.join(' + ')}
              </p>
              {dirty && (
                <span className="pf-tag pf-tag-warn" style={{ alignSelf: 'flex-start' }}>Unsaved changes</span>
              )}

              {/* Display name */}
              <div className="pf-field">
                <label className="pf-label">Display name</label>
                <input
                  className="pf-input"
                  value={draft.name}
                  onChange={(e) => setField(plan.id, 'name', e.target.value)}
                  required
                />
              </div>

              {/* Tagline */}
              <div className="pf-field">
                <label className="pf-label">Tagline</label>
                <input
                  className="pf-input"
                  value={draft.tagline}
                  onChange={(e) => setField(plan.id, 'tagline', e.target.value)}
                />
              </div>

              {/* Prices */}
              <div className="pf-field">
                <label className="pf-label">Monthly price</label>
                <div className="pf-money-field">
                  <span className="pf-money-prefix">{draft.currency}</span>
                  <input
                    className="pf-input"
                    inputMode="decimal"
                    value={draft.priceMonthly}
                    onChange={(e) => setField(plan.id, 'priceMonthly', e.target.value)}
                  />
                </div>
              </div>
              <div className="pf-field">
                <label className="pf-label">Yearly price</label>
                <div className="pf-money-field">
                  <span className="pf-money-prefix">{draft.currency}</span>
                  <input
                    className="pf-input"
                    inputMode="decimal"
                    value={draft.priceYearly}
                    onChange={(e) => setField(plan.id, 'priceYearly', e.target.value)}
                  />
                </div>
              </div>
              <div className="pf-field">
                <label className="pf-label">One-off price</label>
                <div className="pf-money-field">
                  <span className="pf-money-prefix">{draft.currency}</span>
                  <input
                    className="pf-input"
                    inputMode="decimal"
                    value={draft.priceLifetime}
                    onChange={(e) => setField(plan.id, 'priceLifetime', e.target.value)}
                  />
                </div>
                <span className="pf-hint">Set any price to 0.00 to stop offering that billing option.</span>
              </div>

              <div className="pf-field">
                <label className="pf-label" htmlFor={`storage-${plan.id}`}>Storage per wedding (GB)</label>
                <input id={`storage-${plan.id}`} className="pf-input" type="number" min="0" step="any" value={draft.storageGb} onChange={e=>setField(plan.id,'storageGb',e.target.value)} placeholder="Not decided" />
                <span className="pf-hint">Unlimited events share this allowance. Blank keeps storage unconfigured; 0 blocks new uploads. Existing files are preserved.</span>
              </div>
              {plan.key==='complete'&&<div className="pf-field">
                <label className="pf-label" htmlFor={`trial-storage-${plan.id}`}>Free 2-day trial storage (GB)</label>
                <input id={`trial-storage-${plan.id}`} className="pf-input" type="number" min="0" step="any" value={draft.trialStorageGb} onChange={e=>setField(plan.id,'trialStorageGb',e.target.value)} placeholder="Not decided" />
              </div>}
              {/* Currency */}
              <div className="pf-field">
                <label className="pf-label">Currency</label>
                <input
                  className="pf-input"
                  value={draft.currency}
                  onChange={(e) => setField(plan.id, 'currency', e.target.value)}
                  maxLength={3}
                  style={{ textTransform: 'uppercase' }}
                />
              </div>

              {/* Highlights */}
              <div className="pf-field">
                <label className="pf-label">Selling points (one per line)</label>
                <textarea
                  className="pf-input"
                  rows={5}
                  value={draft.highlights}
                  onChange={(e) => setField(plan.id, 'highlights', e.target.value)}
                />
              </div>

              {/* Toggles */}
              <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  type="checkbox"
                  checked={draft.featured}
                  onChange={(e) => setField(plan.id, 'featured', e.target.checked)}
                />
                <span className="pf-label" style={{ margin: 0 }}>Show &ldquo;Most popular&rdquo; ribbon</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  type="checkbox"
                  checked={draft.active}
                  onChange={(e) => setField(plan.id, 'active', e.target.checked)}
                />
                <span className="pf-label" style={{ margin: 0 }}>On sale</span>
              </label>

              {error && saving === null && <p className="pf-error" style={{ fontSize: 12 }}>{error}</p>}
            </div>
          );
        })}
      </div>

      {/* Sticky unsaved-changes bar */}
      <div className="pf-save-bar" data-dirty={anyDirty ? 'true' : 'false'} role="region" aria-label="Unsaved changes">
        <span>You have unsaved changes to package rates.</span>
        <div className="pf-save-bar-actions">
          <button
            type="button"
            className="pf-btn pf-btn-sm"
            onClick={discard}
            disabled={saving !== null}
          >
            Discard
          </button>
          <button
            type="button"
            className="pf-btn pf-btn-sm pf-btn-primary"
            onClick={saveAll}
            disabled={!anyDirty || saving !== null}
          >
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </div>
      <OrganizerPackagesPanel />
      <PartnerDiscountsPanel />
    </>
  );
}
