'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { platformApi, type Account, type BillingCycle, type PlanKey } from '@/lib/platform-api';
import { RowMenu, type MenuItem } from './RowMenu';
import { DeleteDialog } from './DeleteDialog';
import { ConfirmDialog } from './ConfirmDialog';

const PLAN_LABELS: Record<PlanKey, string> = {
  memories: 'Memories',
  website:  'Website',
  complete: 'Complete',
};

const PAGE_SIZE = 25;

type FilterKey = 'all' | 'trial' | 'paying' | 'suspended';

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'all',       label: 'All' },
  { key: 'trial',     label: 'Trial' },
  { key: 'paying',    label: 'Paying' },
  { key: 'suspended', label: 'Suspended' },
];

type DeleteTarget = { id: string; name: string; slug: string };
type SuspendTarget = { account: Account; suspending: boolean };

/** Customer accounts: who signed up, what they are on, and what we can do about it. */
export function AccountsPanel() {
  const [allAccounts, setAllAccounts] = useState<Account[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterKey>('all');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [suspendTarget, setSuspendTarget] = useState<SuspendTarget | null>(null);
  const [grantTarget, setGrantTarget] = useState<Account | null>(null);

  const load = useCallback(async (term?: string, append = false) => {
    if (!append) setLoading(true);
    else setLoadingMore(true);
    try {
      const page = await platformApi.adminAccounts({
        search: term,
        limit: PAGE_SIZE,
        offset: append ? allAccounts.length : 0,
      });
      setAllAccounts((prev) => append ? [...prev, ...page.rows] : page.rows);
      setTotal(page.total);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load accounts');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [allAccounts.length]);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Client-side filter on the loaded set.
  const rows = useMemo(() => {
    if (filter === 'all') return allAccounts;
    if (filter === 'suspended') return allAccounts.filter((a) => a.status === 'suspended');
    if (filter === 'trial') return allAccounts.filter((a) => a.plan?.isTrial);
    if (filter === 'paying') return allAccounts.filter((a) => a.plan && !a.plan.isTrial && a.status === 'active');
    return allAccounts;
  }, [allAccounts, filter]);

  // Counts per chip.
  const counts = useMemo(() => ({
    all:       allAccounts.length,
    trial:     allAccounts.filter((a) => a.plan?.isTrial).length,
    paying:    allAccounts.filter((a) => a.plan && !a.plan.isTrial && a.status === 'active').length,
    suspended: allAccounts.filter((a) => a.status === 'suspended').length,
  }), [allAccounts]);

  async function run(id: string, action: () => Promise<unknown>) {
    setBusyId(id);
    try {
      await action();
      await load(search || undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That action failed');
    } finally {
      setBusyId(null);
    }
  }

  function confirmSuspend() {
    if (!suspendTarget) return;
    const { account, suspending } = suspendTarget;
    setSuspendTarget(null);
    void run(account.id, () =>
      platformApi.adminSetAccountStatus(account.id, suspending ? 'suspended' : 'active'),
    );
  }

  function confirmDelete() {
    if (!deleteTarget) return;
    const { id } = deleteTarget;
    setDeleteTarget(null);
    void run(id, () => platformApi.adminDeleteAccount(id));
  }

  function menuFor(account: Account): MenuItem[] {
    const isSuspended = account.status === 'suspended';
    return [
      {
        kind: 'item',
        label: 'Open workspace',
        href: `/${account.slug}`,
      },
      {
        kind: 'item',
        label: 'Grant a package…',
        onClick: () => setGrantTarget(account),
      },
      { kind: 'divider' },
      {
        kind: 'item',
        label: isSuspended ? 'Reactivate account' : 'Suspend account…',
        danger: !isSuspended,
        onClick: () => setSuspendTarget({ account, suspending: !isSuspended }),
      },
      {
        kind: 'item',
        label: 'Delete account…',
        danger: true,
        onClick: () => setDeleteTarget({ id: account.id, name: account.name, slug: account.slug }),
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
          placeholder="Search by name, slug or email"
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
              <th>Workspace</th>
              <th>Organiser</th>
              <th>Owner</th>
              <th>Package</th>
              <th className="sa-num">Photos</th>
              <th>Joined</th>
              <th>Status</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <>
                {[...Array(6)].map((_, i) => (
                  <tr key={i} className="pf-skeleton-row">
                    {[80, 100, 120, 90, 40, 70, 60, 30].map((w, j) => (
                      <td key={j}><span className="pf-skeleton-cell" style={{ width: `${w}%` }} /></td>
                    ))}
                  </tr>
                ))}
              </>
            ) : rows.length === 0 ? (
              <tr><td colSpan={8} className="pf-empty">
                {filter === 'all' ? 'No accounts yet.' : `No ${filter} accounts.`}
              </td></tr>
            ) : (
              rows.map((account) => (
                <tr key={account.id}>
                  <td>
                    <strong>{account.name}</strong>
                    <div className="pf-mono pf-muted">/{account.slug}</div>
                  </td>
                  <td>
                    {account.organization
                      ? account.organization.name
                      : <span className="pf-muted">Direct signup</span>}
                  </td>
                  <td>
                    {account.owner ? (
                      <>
                        <div>{account.owner.fullName}</div>
                        <div className="pf-mono pf-muted" style={{ fontSize: 11 }}>{account.owner.email}</div>
                        <div className="pf-muted" style={{ fontSize: 11 }}>
                          {account.owner.lastLoginAt
                            ? `Last in ${new Date(account.owner.lastLoginAt).toLocaleDateString()}`
                            : 'Never signed in'}
                        </div>
                      </>
                    ) : <span className="pf-muted">—</span>}
                  </td>
                  <td>
                    {account.plan ? (
                      <>
                        <span className={`pf-tag ${account.plan.isTrial ? 'pf-tag-warn' : 'pf-tag-good'}`}>
                          {PLAN_LABELS[account.plan.key]}
                        </span>
                        <div className="pf-muted" style={{ fontSize: 11, marginTop: 4 }}>
                          {account.plan.isTrial
                            ? `Trial${account.plan.expiresAt ? ` · ends ${new Date(account.plan.expiresAt).toLocaleDateString()}` : ''}`
                            : `${account.plan.billingCycle} · renews ${account.plan.expiresAt ? new Date(account.plan.expiresAt).toLocaleDateString() : '—'}`}
                        </div>
                      </>
                    ) : <span className="pf-muted">None</span>}
                  </td>
                  <td className="sa-num">{account.memories}</td>
                  <td className="pf-muted">{new Date(account.createdAt).toLocaleDateString()}</td>
                  <td>
                    <span className={`pf-tag ${account.status === 'active' ? 'pf-tag-good' : 'pf-tag-bad'}`}>
                      {account.status === 'active' ? 'Active' : 'Suspended'}
                    </span>
                  </td>
                  <td>
                    <RowMenu
                      label={`Actions for ${account.name}`}
                      items={menuFor(account)}
                    />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        {/* Pagination */}
        {!loading && rows.length > 0 && (
          <div className="pf-pager">
            <span className="pf-pager-count">
              Showing {rows.length} of {total}
            </span>
            {allAccounts.length < total && (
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

      {/* Grant package inline picker */}
      {grantTarget && (
        <GrantPicker
          account={grantTarget}
          onGrant={(planKey, cycle) => {
            setGrantTarget(null);
            void run(grantTarget.id, () => platformApi.adminGrantPlan(grantTarget.id, planKey, cycle));
          }}
          onCancel={() => setGrantTarget(null)}
          busy={busyId === grantTarget.id}
        />
      )}

      {/* Suspend / reactivate dialog */}
      {suspendTarget && (
        <ConfirmDialog
          title={suspendTarget.suspending
            ? `Suspend "${suspendTarget.account.name}"?`
            : `Reactivate "${suspendTarget.account.name}"?`}
          body={suspendTarget.suspending ? (
            <p>
              The workspace goes offline immediately. The owner and any guests will see a
              &ldquo;This site is temporarily unavailable&rdquo; message. Nothing is deleted.
              You can reactivate it at any time.
            </p>
          ) : (
            <p>The workspace will come back online and the owner will regain access.</p>
          )}
          confirmLabel={suspendTarget.suspending ? 'Suspend' : 'Reactivate'}
          danger={suspendTarget.suspending}
          onConfirm={confirmSuspend}
          onCancel={() => setSuspendTarget(null)}
          busy={busyId === suspendTarget.account.id}
        />
      )}

      {/* Delete dialog — requires typing the slug */}
      {deleteTarget && (
        <DeleteDialog
          workspaceName={deleteTarget.name}
          workspaceSlug={deleteTarget.slug}
          onConfirm={confirmDelete}
          onCancel={() => setDeleteTarget(null)}
          busy={busyId === deleteTarget.id}
        />
      )}
    </>
  );
}

// ---- Grant package picker ------------------------------------------------

const GRANT_OPTIONS: { planKey: PlanKey; cycle: BillingCycle; label: string }[] = [
  { planKey: 'memories', cycle: 'yearly',   label: 'Memories · Yearly' },
  { planKey: 'website',  cycle: 'yearly',   label: 'Website · Yearly' },
  { planKey: 'complete', cycle: 'yearly',   label: 'Complete · Yearly' },
  { planKey: 'complete', cycle: 'lifetime', label: 'Complete · Lifetime' },
];

function GrantPicker({
  account,
  onGrant,
  onCancel,
  busy,
}: {
  account: Account;
  onGrant: (planKey: PlanKey, cycle: BillingCycle) => void;
  onCancel: () => void;
  busy: boolean;
}) {
  return (
    <ConfirmDialog
      title={`Grant a package to "${account.name}"`}
      body={
        <div style={{ display: 'grid', gap: 8 }}>
          {GRANT_OPTIONS.map((opt) => (
            <button
              key={`${opt.planKey}:${opt.cycle}`}
              type="button"
              className="pf-btn"
              style={{ justifyContent: 'flex-start' }}
              onClick={() => onGrant(opt.planKey, opt.cycle)}
              disabled={busy}
            >
              {opt.label}
            </button>
          ))}
        </div>
      }
      confirmLabel=""
      onConfirm={() => {}} // selection buttons above handle confirm
      onCancel={onCancel}
      busy={busy}
    />
  );
}
