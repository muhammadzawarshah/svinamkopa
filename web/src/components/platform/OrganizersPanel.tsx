'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { formatMoney } from '@/lib/money';
import { platformApi, type OrganizerAccount, type OrganizerDetail } from '@/lib/platform-api';
import { RowMenu, type MenuItem } from './RowMenu';
import { ConfirmDialog } from './ConfirmDialog';
import { OrganizerCreditControl } from './OrganizerCreditControl';

const PAGE_SIZE = 25;
type FilterKey = 'all' | 'active' | 'suspended';

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'all',       label: 'All' },
  { key: 'active',    label: 'Active' },
  { key: 'suspended', label: 'Suspended' },
];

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

  function menuFor(organizer: OrganizerAccount): MenuItem[] {
    const isSuspended = organizer.status === 'suspended';
    return [
      { kind: 'item', label: 'Manage credits', onClick: () => setCreditTarget(organizer) },
      {
        kind: 'item',
        label: 'See their weddings',
        onClick: async () => {
          setError('');
          try {
            setOpen(await platformApi.adminOrganization(organizer.id));
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not load organiser detail');
          }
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
                    {[90, 110, 40, 40, 80, 70, 70, 60, 30].map((w, j) => (
                      <td key={j}><span className="pf-skeleton-cell" style={{ width: `${w}%` }} /></td>
                    ))}
                  </tr>
                ))}
              </>
            ) : rows.length === 0 ? (
              <tr><td colSpan={9} className="pf-empty">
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
                  <td className="pf-muted">{new Date(organizer.createdAt).toLocaleDateString()}</td>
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
            {' · '}commission {open.commission.percent}%
            {' · '}{revenueLabel(open.commission.earnedByCurrency)} earned
          </p>
          <div className="pf-table-wrap">
            <table className="pf-table">
              <thead>
                <tr>
                  <th>Wedding</th><th>Date</th><th>Package</th><th>Status</th>
                </tr>
              </thead>
              <tbody>
                {open.weddings.map((wedding) => (
                  <tr key={wedding.id}>
                    <td>
                      <strong>{wedding.name}</strong>
                      <div className="pf-mono pf-muted">/{wedding.slug}</div>
                    </td>
                    <td className="pf-muted">
                      {wedding.weddingDate ? new Date(wedding.weddingDate).toLocaleDateString() : '—'}
                    </td>
                    <td>
                      {wedding.plan
                        ? `${wedding.plan.key}${wedding.plan.isTrial ? ' (trial)' : ''}`
                        : '—'}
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
