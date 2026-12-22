'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { WeddingDateAlerts } from './WeddingDateAlerts';
import { formatMoney } from '@/lib/money';
import { platformApi, type Account, type PlatformOverview } from '@/lib/platform-api';
import { adminSectionHref } from '@/lib/superadmin-sections';

/** The super admin landing section: headline numbers, date alerts and trials about to end. */
export function AdminOverviewPanel() {
  const [data, setData] = useState<PlatformOverview | null>(null);
  const [trials, setTrials] = useState<Account[]>([]);
  const [snapshotMs, setSnapshotMs] = useState(0);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    Promise.all([
      platformApi.adminOverview(),
      platformApi.adminAccounts({ limit: 200 }),
    ])
      .then(([overview, page]) => {
        setData(overview);
        const now = Date.now();
        setSnapshotMs(now);
        const FOURTEEN_DAYS = 14 * 24 * 60 * 60 * 1000;
        const ending = page.rows
          .filter((a) => a.plan?.isTrial && a.plan.expiresAt)
          .filter((a) => {
            const ms = new Date(a.plan!.expiresAt!).getTime() - now;
            return ms <= FOURTEEN_DAYS;
          })
          .sort((a, b) =>
            new Date(a.plan!.expiresAt!).getTime() - new Date(b.plan!.expiresAt!).getTime(),
          );
        setTrials(ending);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load the overview'));
  }, []);

  useEffect(load, [load]);

  if (error) {
    return (
      <div className="pf-error-panel">
        <AlertTriangle size={20} style={{ color: 'var(--sa-bad)', flexShrink: 0, marginTop: 1 }} />
        <div className="pf-error-panel-body">
          <p className="pf-error-panel-title">Could not load overview</p>
          <p className="pf-error-panel-msg">{error}</p>
          <button type="button" className="pf-btn pf-btn-sm" onClick={load}>Retry</button>
        </div>
      </div>
    );
  }

  if (!data) return <SkeletonKpis />;

  const revenue = Object.entries(data.revenueByCurrency);

  return (
    <>
      <div className="pf-grid pf-grid-4">
        <Stat value={data.accounts}            label="Weddings"      href={adminSectionHref('accounts')} />
        <Stat value={data.organizers}          label="Organisers"    href={adminSectionHref('organizers')} />
        <Stat value={data.activeSubscriptions} label="Paying"        href={`${adminSectionHref('accounts')}?filter=paying`} accent="paying" />
        <Stat value={data.trials}              label="On free trial" href={`${adminSectionHref('accounts')}?filter=trial`} accent="trial" />
      </div>

      <WeddingDateAlerts />

      <div className="pf-grid studio-admin-summary" style={{ marginTop: 18 }}>
        <div className="pf-card">
          <p className="pf-card-title" style={{ marginBottom: 14 }}>Revenue</p>
          {revenue.length === 0 ? (
            <p className="pf-muted" style={{ fontSize: 13, margin: 0 }}>No payments taken yet.</p>
          ) : (
            <div className="pf-grid pf-grid-2" style={{ gap: 10 }}>
              {revenue.map(([currency, amount]) => (
                <Stat key={currency} value={formatMoney(amount, currency)} label={`Total (${currency})`} />
              ))}
              <Stat value={data.paidPayments} label="Successful payments" />
            </div>
          )}
        </div>

        <div className="pf-admin-attention">
          <p className="pf-admin-attention-title">
            <AlertTriangle size={14} />
            Trials ending soon
          </p>
          {trials.length === 0 ? (
            <p className="pf-muted" style={{ fontSize: 13, margin: 0 }}>
              No trials end in the next 14 days.
            </p>
          ) : (
            trials.map((account) => <AttentionRow key={account.id} account={account} snapshotMs={snapshotMs} />)
          )}
        </div>
      </div>

      <h2 className="pf-section-title" style={{ marginTop: 28, marginBottom: 12, fontSize: 15, fontWeight: 700 }}>
        Active packages
      </h2>
      <div className="pf-grid pf-grid-4">
        <Stat value={data.byPlan.memories ?? 0}  label="Memories"        href={`${adminSectionHref('accounts')}?plan=memories`} />
        <Stat value={data.byPlan.website ?? 0}   label="Wedding Website" href={`${adminSectionHref('accounts')}?plan=website`} />
        <Stat value={data.byPlan.complete ?? 0}  label="Complete"        href={`${adminSectionHref('accounts')}?plan=complete`} />
      </div>

      <p style={{ marginTop: 20, fontSize: 13 }}>
        <Link href={adminSectionHref('accounts')} className="pf-btn pf-btn-sm" style={{ textDecoration: 'none' }}>
          View all accounts →
        </Link>
      </p>
    </>
  );
}

function AttentionRow({ account, snapshotMs }: { account: Account; snapshotMs: number }) {
  const expiresAt = account.plan?.expiresAt ? new Date(account.plan.expiresAt) : null;
  const msLeft = expiresAt ? expiresAt.getTime() - snapshotMs : null;
  const daysLeft = msLeft !== null ? Math.ceil(msLeft / 86_400_000) : null;
  const urgent = daysLeft !== null && daysLeft <= 14;

  return (
    <div className="pf-attention-row">
      <div>
        <div className="pf-attention-name">{account.name}</div>
        <div className="pf-attention-slug">/{account.slug}</div>
      </div>
      <div>
        {daysLeft !== null && (
          <span className={`pf-countdown${urgent ? ' pf-countdown-urgent' : ''}`}>
            {daysLeft <= 0 ? 'Expired' : `${daysLeft}d left`}
          </span>
        )}
      </div>
    </div>
  );
}

function Stat({
  value, label, accent, href,
}: {
  value: number | string;
  label: string;
  accent?: 'paying' | 'trial';
  /** When set, the whole card opens the matching list. */
  href?: string;
}) {
  const className = `pf-stat${accent ? ` pf-stat-${accent}` : ''}${href ? ' pf-stat-link' : ''}`;
  const body = (
    <>
      <div className="pf-stat-value">{value}</div>
      <div className="pf-stat-label">{label}</div>
    </>
  );
  if (href) {
    return <Link href={href} className={className} aria-label={`${label}: ${value}. Open list`}>{body}</Link>;
  }
  return <div className={className}>{body}</div>;
}

function SkeletonKpis() {
  return (
    <div className="pf-grid pf-grid-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="pf-stat">
          <div className="pf-skeleton-cell" style={{ width: '50%', marginBottom: 8 }} />
          <div className="pf-skeleton-cell" style={{ width: '70%' }} />
        </div>
      ))}
    </div>
  );
}
