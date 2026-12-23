'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { formatMoney } from '@/lib/money';
import { platformApi, type Payment } from '@/lib/platform-api';
import { formatDateTime } from '@/lib/format-date';

const PAGE_SIZE = 25;
type FilterKey = 'all' | 'paid' | 'failed' | 'refunded';

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'all',      label: 'All' },
  { key: 'paid',     label: 'Successful' },
  { key: 'failed',   label: 'Failed' },
  { key: 'refunded', label: 'Refunded' },
];

const STATUS_TAG: Record<string, string> = {
  paid:     'pf-tag-good',
  failed:   'pf-tag-bad',
  refunded: 'pf-tag-accent',
  pending:  '',
};

const STATUS_LABEL: Record<string, string> = {
  paid:     'Successful',
  failed:   'Failed',
  refunded: 'Refunded',
  pending:  'Pending',
};

/** Every payment attempt across the platform, successful or not. */
export function PaymentsPanel({ onNavigate }: { onNavigate?: (tab: string) => void }) {
  const [all, setAll] = useState<Payment[]>([]);
  const [total, setTotal] = useState(0);
  const [filter, setFilter] = useState<FilterKey>('all');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [trialsCount, setTrialsCount] = useState<number | null>(null);

  const load = useCallback(async (status?: string, append = false) => {
    if (!append) setLoading(true);
    else setLoadingMore(true);
    try {
      const [page, overview] = await Promise.all([
        platformApi.adminPayments({ status: status || undefined, limit: PAGE_SIZE, offset: append ? all.length : 0 }),
        // Get trial count for empty state copy — only on first load.
        !append ? platformApi.adminOverview() : Promise.resolve(null),
      ]);
      setAll((prev) => append ? [...prev, ...page.rows] : page.rows);
      setTotal(page.total);
      if (overview) setTrialsCount(overview.trials);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load payments');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [all.length]);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // When filter changes, re-fetch with the matching status param.
  function changeFilter(f: FilterKey) {
    setFilter(f);
    setAll([]);
    void load(f === 'all' ? undefined : f);
  }

  const counts = useMemo(() => ({
    all:      total,
    paid:     all.filter((p) => p.status === 'paid').length,
    failed:   all.filter((p) => p.status === 'failed').length,
    refunded: all.filter((p) => p.status === 'refunded').length,
  }), [all, total]);

  return (
    <>
      {/* Filter chips */}
      <div className="pf-chips">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            className="pf-chip"
            aria-pressed={filter === f.key}
            onClick={() => changeFilter(f.key)}
          >
            {f.label}
            {f.key !== 'all' && <span className="pf-chip-count">{counts[f.key]}</span>}
          </button>
        ))}
      </div>

      {/* Error */}
      {error && (
        <div className="pf-error-panel" style={{ marginBottom: 14 }}>
          <div className="pf-error-panel-body">
            <p className="pf-error-panel-title">Could not load payments</p>
            <p className="pf-error-panel-msg">{error}</p>
            <button type="button" className="pf-btn pf-btn-sm" onClick={() => void load(filter === 'all' ? undefined : filter)}>
              Retry
            </button>
          </div>
        </div>
      )}

      <div className="pf-table-wrap">
        <table className="pf-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Account</th>
              <th>Package</th>
              <th>Method</th>
              <th className="sa-num">Amount</th>
              <th>Status</th>
              <th>Reference</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <>
                {[...Array(5)].map((_, i) => (
                  <tr key={i} className="pf-skeleton-row">
                    {[70, 100, 80, 60, 50, 60, 90].map((w, j) => (
                      <td key={j}><span className="pf-skeleton-cell" style={{ width: `${w}%` }} /></td>
                    ))}
                  </tr>
                ))}
              </>
            ) : all.length === 0 ? (
              <tr>
                <td colSpan={7}>
                  <div style={{ padding: '32px 20px', textAlign: 'center' }}>
                    <p className="pf-muted" style={{ marginBottom: 8, fontSize: 14, fontWeight: 600 }}>
                      Nothing has been charged yet.
                    </p>
                    {trialsCount !== null && trialsCount > 0 && (
                      <p className="pf-muted" style={{ fontSize: 13, marginBottom: 12 }}>
                        {trialsCount} {trialsCount === 1 ? 'account is' : 'accounts are'} currently on a free trial.
                        Payments will appear here when the first subscription converts.
                      </p>
                    )}
                    {onNavigate && (
                      <button
                        type="button"
                        className="pf-btn pf-btn-sm"
                        onClick={() => onNavigate('accounts')}
                      >
                        View accounts →
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ) : (
              all.map((payment) => (
                <tr key={payment.id}>
                  <td className="pf-muted"><time dateTime={payment.createdAt}>{formatDateTime(payment.createdAt)}</time></td>
                  <td>
                    {payment.tenant?.name ?? <span className="pf-muted">Deleted</span>}
                    {payment.organization && (
                      <div className="pf-muted" style={{ fontSize: 11 }}>via {payment.organization.name}</div>
                    )}
                  </td>
                  <td>
                    <span style={{ textTransform: 'capitalize' }}>{payment.planKey}</span>
                    <span className="pf-muted"> · {payment.billingCycle}</span>
                  </td>
                  <td style={{ textTransform: 'capitalize' }}>{payment.provider}</td>
                  <td className="sa-num">
                    {formatMoney(payment.amount, payment.currency)}
                    {!!payment.discountAmount && (
                      <div className="pf-muted" style={{ fontSize: 11 }}>−{formatMoney(payment.discountAmount, payment.currency)} partner discount</div>
                    )}
                  </td>
                  <td>
                    <span className={`pf-tag ${STATUS_TAG[payment.status] ?? ''}`}>
                      {STATUS_LABEL[payment.status] ?? payment.status}
                    </span>
                  </td>
                  <td className="pf-mono pf-muted" title={payment.providerRef}>
                    {payment.providerRef.slice(0, 18)}…
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        {!loading && all.length > 0 && (
          <div className="pf-pager">
            <span className="pf-pager-count">Showing {all.length} of {total}</span>
            {all.length < total && (
              <button
                type="button"
                className="pf-btn pf-btn-sm"
                onClick={() => void load(filter === 'all' ? undefined : filter, true)}
                disabled={loadingMore}
              >
                {loadingMore ? 'Loading…' : 'Load more'}
              </button>
            )}
          </div>
        )}
      </div>
    </>
  );
}
