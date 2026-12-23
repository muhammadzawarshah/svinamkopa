'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { formatMoney } from '@/lib/money';
import { platformApi, type OrganizerAccount, type OrganizerDetail } from '@/lib/platform-api';
import { RowMenu, type MenuItem } from './RowMenu';
import { ConfirmDialog } from './ConfirmDialog';
import { OrganizerCreditControl } from './OrganizerCreditControl';
import '@/styles/organizer-credits.css';
import { formatDate } from '@/lib/format-date';

const PAGE_SIZE = 25;
type FilterKey = 'all' | 'active' | 'suspended';

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'all',       label: 'All' },
  { key: 'active',    label: 'Active' },
  { key: 'suspended', label: 'Suspended' },
];

function planStatus(plan: { status: string; cancelAtPeriodEnd: boolean; currentPeriodEnd: string | null }): string {
  const end = plan.currentPeriodEnd ? formatDate(plan.currentPeriodEnd) : '';
  if (plan.status === 'past_due') return 'payment failed';
  if (plan.status === 'cancelled') return 'cancelled';
  if (plan.cancelAtPeriodEnd) return end ? `ends ${end}` : 'ending';
  return end ? `renews ${end}` : 'active';
}

/** Revenue is kept per currency: adding EUR to USD would be a made-up number. */
function revenueLabel(byCurrency: Record<string, number>): string {
  const entries = Object.entries(byCurrency);
  if (!entries.length) return '—';
  return entries.map(([currency, amount]) => formatMoney(amount, currency)).join(' · ');
}

/**
 * The platform owner's view of the agencies on the product: how many clients
 * each one runs, and the one switch that takes an organiser offline.
 */
export function OrganizersPanel() {
  const [all, setAll] = useState<OrganizerAccount[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterKey>('all');
  const [open, setOpen] = useState<OrganizerDetail | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [suspendTarget, setSuspendTarget] = useState<OrganizerAccount | null>(null);
  const [creditTarget, setCreditTarget] = useState<OrganizerAccount | null>(null);
  const [commissionTarget, setCommissionTarget] = useState<OrganizerAccount | null>(null);
  /** Kept as typed text so "12." mid-edit does not become 12 under the cursor. */
  const [commissionInput, setCommissionInput] = useState('');
  const [discountTarget, setDiscountTarget] = useState<OrganizerAccount | null>(null);
  const [discountInput, setDiscountInput] = useState('');
  const [discountDefault, setDiscountDefault] = useState(true);
  const [cancelPlanTarget, setCancelPlanTarget] = useState<OrganizerDetail | null>(null);

  const load = useCallback(async (term?: string, append = false) => {
    if (!append) setLoading(true);
    else setLoadingMore(true);
    try {
      const page = await platformApi.adminOrganizations({
        search: term,
        limit: PAGE_SIZE,
        offset: append ? all.length : 0,
      });
      setAll((prev) => append ? [...prev, ...page.rows] : page.rows);
      setTotal(page.total);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load organisers');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [all.length]);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const rows = useMemo(() => {
    if (filter === 'active')    return all.filter((o) => o.status === 'active');
    if (filter === 'suspended') return all.filter((o) => o.status === 'suspended');
    return all;
  }, [all, filter]);

  const counts = useMemo(() => ({
    all:       all.length,
    active:    all.filter((o) => o.status === 'active').length,
    suspended: all.filter((o) => o.status === 'suspended').length,
  }), [all]);

  async function toggleStatus(organizer: OrganizerAccount) {
    setSuspendTarget(null);
    setBusyId(organizer.id);
    try {
      const next = organizer.status === 'active' ? 'suspended' : 'active';
      await platformApi.adminSetOrganizationStatus(organizer.id, next);
      await load(search || undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change their status');
    } finally {
      setBusyId(null);
    }
  }

  async function saveCommission(organizer: OrganizerAccount) {
    const percent = Number(commissionInput);
    if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
      setError('Commission must be a percentage between 0 and 100.');
      return;
    }
    setBusyId(organizer.id);
    try {
      await platformApi.adminSetOrganizationCommission(organizer.id, percent);
      setCommissionTarget(null);
      await load(search || undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the commission');
    } finally {
      setBusyId(null);
    }
  }

  async function openDetail(id: string) {
    setError('');
    try {
      setOpen(await platformApi.adminOrganization(id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load organiser detail');
    }
  }

  async function saveCoupleDiscount(organizer: OrganizerAccount) {
    const percent = discountDefault ? null : Number(discountInput);
    if (percent !== null && (!Number.isFinite(percent) || percent < 0 || percent > 100)) {
      setError('Couple discount must be a percentage between 0 and 100.');
      return;
    }
    setBusyId(organizer.id);
    try {
      await platformApi.adminSetCoupleDiscount(organizer.id, percent);
      setDiscountTarget(null);
      await load(search || undefined);
      if (open?.organization.id === organizer.id) await openDetail(organizer.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the couple discount');
    } finally {
      setBusyId(null);
    }
  }

  async function cancelPlan(detail: OrganizerDetail) {
    setBusyId(detail.organization.id);
    try {
      await platformApi.adminCancelOrganizerSubscription(detail.organization.id);
      setCancelPlanTarget(null);
      await Promise.all([load(search || undefined), openDetail(detail.organization.id)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not cancel the plan');
    } finally {
      setBusyId(null);
    }
  }

  function menuFor(organizer: OrganizerAccount): MenuItem[] {
    const isSuspended = organizer.status === 'suspended';
    return [
      { kind: 'item', label: 'Manage credits', onClick: () => setCreditTarget(organizer) },
      {
        kind: 'item',
        label: 'Weddings, plan & discounts',
        onClick: () => openDetail(organizer.id),
      },
      {
        kind: 'item',
        label: 'Couple discount…',
        onClick: () => {
          setError('');
          setDiscountDefault(organizer.coupleDiscountPercent === null);
          setDiscountInput(String(organizer.coupleDiscountPercent ?? ''));
          setDiscountTarget(organizer);
        },
      },
      {
        kind: 'item',
        label: 'Set commission…',
        onClick: () => {
          setError('');
          setCommissionInput(String(organizer.commissionPercent));
          setCommissionTarget(organizer);
        },
      },
      { kind: 'divider' },
      {
        kind: 'item',
        label: isSuspended ? 'Restore account' : 'Suspend account…',
        danger: !isSuspended,
        onClick: () => setSuspendTarget(organizer),
      },
    ];
  }

  return (
    <>
      {/* Search */}
      <form
        style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}
        onSubmit={(e) => { e.preventDefault(); void load(search || undefined); }}
      >
        <input
          className="pf-input"
          style={{ maxWidth: 300 }}
          placeholder="Search by business, slug or billing email"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button className="pf-btn pf-btn-sm">Search</button>
        {search && (
          <button type="button" className="pf-btn pf-btn-sm" onClick={() => { setSearch(''); void load(); }}>
            Clear
          </button>
        )}
      </form>

      {/* Filter chips */}
      <div className="pf-chips">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            className="pf-chip"
            aria-pressed={filter === f.key}
            onClick={() => setFilter(f.key)}
          >
            {f.label}
            <span className="pf-chip-count">{counts[f.key]}</span>
          </button>
        ))}
      </div>

      {/* Error */}
      {error && (
        <div className="pf-error-panel" style={{ marginBottom: 14 }}>
          <div className="pf-error-panel-body">
            <p className="pf-error-panel-title">Something went wrong</p>
            <p className="pf-error-panel-msg">{error}</p>
            <button type="button" className="pf-btn pf-btn-sm" onClick={() => { setError(''); void load(search || undefined); }}>
              Retry
            </button>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="pf-table-wrap">
        <table className="pf-table">
          <thead>
            <tr>
              <th>Business</th>
              <th>Owner</th>
              <th className="sa-num">Team</th>
              <th className="sa-num">Weddings</th>
              <th>Monthly plan</th>
              <th>Revenue</th>
              <th>Commission</th>
              <th>Joined</th>
              <th>Status</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <>
                {[...Array(5)].map((_, i) => (
                  <tr key={i} className="pf-skeleton-row">
                    {[90, 110, 40, 40, 80, 80, 70, 70, 60, 30].map((w, j) => (
                      <td key={j}><span className="pf-skeleton-cell" style={{ width: `${w}%` }} /></td>
                    ))}
                  </tr>
                ))}
              </>
            ) : rows.length === 0 ? (
              <tr><td colSpan={10} className="pf-empty">
                {filter === 'all' ? 'No organiser accounts yet.' : `No ${filter} organisers.`}
              </td></tr>
            ) : (
              rows.map((organizer) => (
                <tr key={organizer.id}>
                  <td>
                    <strong>{organizer.name}</strong>
                    <div className="pf-mono pf-muted">/{organizer.slug}</div>
                  </td>
                  <td>
                    {organizer.owner ? (
                      <>
                        <div>{organizer.owner.fullName}</div>
                        <div className="pf-mono pf-muted" style={{ fontSize: 11 }}>{organizer.owner.email}</div>
                      </>
                    ) : <span className="pf-muted">—</span>}
                  </td>
                  <td className="sa-num">{organizer.teamSize}</td>
                  <td className="sa-num">
                    {organizer.weddings}
                    {organizer.weddings > organizer.activeWeddings && (
                      <span className="pf-muted" style={{ fontSize: 11, marginLeft: 4 }}>
                        ({organizer.activeWeddings} live)
                      </span>
                    )}
                    <div className="pf-muted" style={{ fontSize: 11 }} title="Couples who bought a package">
                      {organizer.paidWeddings} paid
                    </div>
                  </td>
                  <td>
                    {organizer.plan ? (
                      <>
                        <div>{organizer.plan.packageName}</div>
                        <div className="pf-muted" style={{ fontSize: 11 }}>
                          {formatMoney(organizer.plan.amount, organizer.plan.currency)}/{organizer.plan.cycle === 'yearly' ? 'yr' : 'mo'}{organizer.plan.unlimited ? ' · Unlimited' : ''} · {planStatus(organizer.plan)}
                        </div>
                      </>
                    ) : <span className="pf-muted">None</span>}
                    {organizer.coupleDiscountPercent !== null && (
                      <div className="pf-muted" style={{ fontSize: 11 }}>Couples −{organizer.coupleDiscountPercent}%</div>
                    )}
                  </td>
                  <td>{revenueLabel(organizer.revenueByCurrency)}</td>
                  <td>
                    {organizer.commissionPercent > 0 ? (
                      <>
                        <strong>{organizer.commissionPercent}%</strong>
                        <div className="pf-muted" style={{ fontSize: 11 }}>
                          {revenueLabel(organizer.commissionByCurrency)} earned
                        </div>
                      </>
                    ) : (
                      <span className="pf-muted">None</span>
                    )}
                  </td>
                  <td className="pf-muted"><time dateTime={organizer.createdAt}>{formatDate(organizer.createdAt)}</time></td>
                  <td>
                    <span className={`pf-tag ${organizer.status === 'active' ? 'pf-tag-good' : 'pf-tag-bad'}`}>
                      {organizer.status === 'active' ? 'Active' : 'Suspended'}
                    </span>
                  </td>
                  <td>
                    <RowMenu
                      label={`Actions for ${organizer.name}`}
                      items={menuFor(organizer)}
                    />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        {!loading && rows.length > 0 && (
          <div className="pf-pager">
            <span className="pf-pager-count">Showing {rows.length} of {total}</span>
            {all.length < total && (
              <button
                type="button"
                className="pf-btn pf-btn-sm"
                onClick={() => void load(search || undefined, true)}
                disabled={loadingMore}
              >
                {loadingMore ? 'Loading…' : 'Load more'}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Organiser detail panel */}
      {open && (
        <div className="pf-card" style={{ marginTop: 18 }}>
          <div className="pf-spread" style={{ marginBottom: 10 }}>
            <h3 className="pf-card-title" style={{ fontSize: 16 }}>{open.organization.name}</h3>
            <button type="button" className="pf-btn pf-btn-sm" onClick={() => setOpen(null)}>Close</button>
          </div>
          <p className="pf-card-sub">
            {open.team.length} {open.team.length === 1 ? 'person' : 'people'}
            {' · '}{open.weddings.length} {open.weddings.length === 1 ? 'wedding' : 'weddings'}
            {' · '}<strong>{open.paidWeddings} paid by couples</strong>
            {' · '}commission {open.commission.percent}%
            {' · '}{revenueLabel(open.commission.earnedByCurrency)} earned
          </p>

          <div className="oc-overview" style={{ margin: '14px 0 18px' }}>
            <div className="pf-card oc-stat">
              <span className="oc-stat-label">Monthly plan</span>
              {open.subscription.current ? <>
                <strong style={{ fontSize: 18 }}>{open.subscription.current.packageName}</strong>
                <span className="pf-hint">
                  {formatMoney(open.subscription.current.amount, open.subscription.current.currency)}/{open.subscription.current.cycle === 'yearly' ? 'year' : 'month'} · {open.subscription.current.unlimited ? 'Unlimited weddings' : `${open.subscription.current.credits} weddings/month`}
                </span>
                <span className="pf-hint">{planStatus(open.subscription.current)}</span>
                {open.subscription.current.status !== 'cancelled' && (
                  <button type="button" className="pf-btn pf-btn-sm" onClick={() => setCancelPlanTarget(open)}>End plan now…</button>
                )}
              </> : <span className="pf-muted">No monthly plan</span>}
            </div>
            <div className="pf-card oc-stat">
              <span className="oc-stat-label">Organizer discount</span>
              <strong style={{ fontSize: 18 }}>
                {open.discounts.organizerDiscount.percent > 0 ? `${open.discounts.organizerDiscount.percent}% off monthly fee` : 'No tier reached'}
              </strong>
              <span className="pf-hint">{open.discounts.organizerDiscount.paidWeddings} paid weddings</span>
              {open.discounts.organizerDiscount.next && (
                <span className="pf-hint">
                  {open.discounts.organizerDiscount.next.remaining} more for {open.discounts.organizerDiscount.next.discountPercent}%
                </span>
              )}
            </div>
            <div className="pf-card oc-stat">
              <span className="oc-stat-label">Couple discount</span>
              <strong style={{ fontSize: 18 }}>{open.discounts.coupleDiscount.percent}% off</strong>
              <span className="pf-hint">
                {open.discounts.coupleDiscount.override === null
                  ? 'Platform default'
                  : `Custom for this organizer (default ${open.discounts.coupleDiscount.defaultPercent}%)`}
              </span>
              <button
                type="button"
                className="pf-btn pf-btn-sm"
                onClick={() => {
                  const row = all.find((o) => o.id === open.organization.id) ?? { ...open.organization, coupleDiscountPercent: open.discounts.coupleDiscount.override } as OrganizerAccount;
                  setDiscountDefault(open.discounts.coupleDiscount.override === null);
                  setDiscountInput(String(open.discounts.coupleDiscount.override ?? ''));
                  setDiscountTarget(row);
                }}
              >
                Change…
              </button>
            </div>
          </div>

          <div className="pf-table-wrap">
            <table className="pf-table">
              <thead>
                <tr>
                  <th>Wedding</th><th>Couple</th><th>Date</th><th>Package</th><th>Couple paid</th><th>Status</th>
                </tr>
              </thead>
              <tbody>
                {open.weddings.length === 0 && (
                  <tr><td colSpan={6} className="pf-empty">This organizer has not created any weddings yet.</td></tr>
                )}
                {open.weddings.map((wedding) => (
                  <tr key={wedding.id}>
                    <td>
                      <strong>{wedding.name}</strong>
                      <div className="pf-mono pf-muted">/{wedding.slug}</div>
                    </td>
                    <td className="pf-muted" style={{ fontSize: 12 }}>{wedding.clientEmail ?? '—'}</td>
                    <td className="pf-muted">
                      {wedding.weddingDate ? formatDate(wedding.weddingDate) : '—'}
                    </td>
                    <td>
                      {wedding.plan
                        ? `${wedding.plan.key}${wedding.plan.isTrial ? ' (trial)' : ''}`
                        : '—'}
                    </td>
                    <td>
                      {wedding.payments ? (
                        <>
                          <span className="pf-tag pf-tag-good">Subscribed</span>
                          <div style={{ fontSize: 12, marginTop: 4 }}>{revenueLabel(wedding.payments.byCurrency)}</div>
                          {Object.keys(wedding.payments.discountByCurrency).length > 0 && (
                            <div className="pf-muted" style={{ fontSize: 11 }}>
                              {revenueLabel(wedding.payments.discountByCurrency)} discount given
                            </div>
                          )}
                        </>
                      ) : <span className="pf-muted">Not yet</span>}
                    </td>
                    <td>
                      <span className={`pf-tag ${wedding.status === 'active' ? 'pf-tag-good' : 'pf-tag-bad'}`}>
                        {wedding.status === 'active' ? 'Active' : 'Suspended'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {creditTarget && <OrganizerCreditControl key={creditTarget.id} organizer={creditTarget} onClose={() => setCreditTarget(null)} />}

      {/* Commission dialog */}
      {commissionTarget && (
        <ConfirmDialog
          title={`Commission for "${commissionTarget.name}"`}
          body={
            <>
              <p>
                What this organiser earns on every package they buy for a client. They still pay
                the full price — this records what you owe them.
              </p>
              <label className="pf-label" htmlFor="commission-percent">Percentage of each sale</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  id="commission-percent"
                  className="pf-input"
                  style={{ maxWidth: 120 }}
                  type="number"
                  min={0}
                  max={100}
                  step={0.5}
                  autoFocus
                  value={commissionInput}
                  onChange={(e) => setCommissionInput(e.target.value)}
                />
                <span className="pf-muted">%</span>
              </div>
              <p className="pf-muted" style={{ fontSize: 12, marginTop: 10 }}>
                Applies to sales made from now on. Anything already earned keeps the rate it was
                bought under. Set 0 to stop paying commission.
              </p>
            </>
          }
          confirmLabel="Save"
          onConfirm={() => saveCommission(commissionTarget)}
          onCancel={() => setCommissionTarget(null)}
          busy={busyId === commissionTarget.id}
        />
      )}

      {/* Couple discount dialog */}
      {discountTarget && (
        <ConfirmDialog
          title={`Couple discount for "${discountTarget.name}"`}
          body={
            <>
              <p>
                Couples whose wedding this organizer created get this discount when they buy a package.
              </p>
              <label style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '8px 0 12px' }}>
                <input type="checkbox" checked={discountDefault} onChange={(e) => setDiscountDefault(e.target.checked)} />
                Use the platform default (set under Packages → Partner discounts)
              </label>
              {!discountDefault && (
                <>
                  <label className="pf-label" htmlFor="couple-discount-percent">Discount for their couples</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <input
                      id="couple-discount-percent"
                      className="pf-input"
                      style={{ maxWidth: 120 }}
                      type="number"
                      min={0}
                      max={100}
                      step={0.5}
                      autoFocus
                      value={discountInput}
                      onChange={(e) => setDiscountInput(e.target.value)}
                    />
                    <span className="pf-muted">%</span>
                  </div>
                </>
              )}
              <p className="pf-muted" style={{ fontSize: 12, marginTop: 10 }}>
                Applies to checkouts from now on. Earlier payments keep the price they were paid at.
              </p>
            </>
          }
          confirmLabel="Save"
          onConfirm={() => saveCoupleDiscount(discountTarget)}
          onCancel={() => setDiscountTarget(null)}
          busy={busyId === discountTarget.id}
        />
      )}

      {/* End plan dialog */}
      {cancelPlanTarget && (
        <ConfirmDialog
          title={`End the monthly plan for "${cancelPlanTarget.organization.name}"?`}
          body={<p>Their Stripe subscription is cancelled immediately and will not renew. Credits they already received stay on their account. No refund is issued automatically.</p>}
          confirmLabel="End plan"
          danger
          onConfirm={() => cancelPlan(cancelPlanTarget)}
          onCancel={() => setCancelPlanTarget(null)}
          busy={busyId === cancelPlanTarget.organization.id}
        />
      )}

      {/* Suspend / restore dialog */}
      {suspendTarget && (
        <ConfirmDialog
          title={suspendTarget.status === 'active'
            ? `Suspend "${suspendTarget.name}"?`
            : `Restore "${suspendTarget.name}"?`}
          body={suspendTarget.status === 'active' ? (
            <p>
              Every wedding this organiser runs goes offline immediately. Guests will see a
              &ldquo;temporarily unavailable&rdquo; message. Nothing is deleted — you can restore
              them at any time.
            </p>
          ) : (
            <p>All weddings run by {suspendTarget.name} will come back online.</p>
          )}
          confirmLabel={suspendTarget.status === 'active' ? 'Suspend' : 'Restore'}
          danger={suspendTarget.status === 'active'}
          onConfirm={() => toggleStatus(suspendTarget)}
          onCancel={() => setSuspendTarget(null)}
          busy={busyId === suspendTarget.id}
        />
      )}
    </>
  );
}
