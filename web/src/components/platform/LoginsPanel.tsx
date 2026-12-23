'use client';

import { useCallback, useEffect, useState } from 'react';
import { platformApi, type LoginEvent } from '@/lib/platform-api';
import { formatDateTime } from '@/lib/format-date';

const PAGE_SIZE = 50;
type FilterKey = 'all' | 'failed';

/**
 * Parse a raw User-Agent string into a human-readable "Browser · OS" string.
 * The raw string is preserved in a `title` attribute for copy-paste use.
 */
function parseUA(ua: string): string {
  if (!ua) return '—';

  // OS detection
  let os = '';
  if (/Windows NT 10/.test(ua))                   os = 'Windows 10';
  else if (/Windows NT 11/.test(ua))               os = 'Windows 11';
  else if (/Windows/.test(ua))                     os = 'Windows';
  else if (/Macintosh|Mac OS X/.test(ua))          os = 'macOS';
  else if (/iPhone/.test(ua))                      os = 'iOS';
  else if (/iPad/.test(ua))                        os = 'iPadOS';
  else if (/Android/.test(ua))                     os = 'Android';
  else if (/Linux/.test(ua))                       os = 'Linux';
  else if (/CrOS/.test(ua))                        os = 'ChromeOS';

  // Browser detection (order matters — Edge/Chrome overlap)
  let browser = '';
  if (/Edg\//.test(ua))                            browser = 'Edge';
  else if (/OPR\/|Opera/.test(ua))                 browser = 'Opera';
  else if (/Firefox\//.test(ua))                   browser = 'Firefox';
  else if (/SamsungBrowser/.test(ua))              browser = 'Samsung';
  else if (/Chrome\//.test(ua))                    browser = 'Chrome';
  else if (/Safari\//.test(ua) && /Version\//.test(ua)) browser = 'Safari';
  else if (/curl\//.test(ua))                      browser = 'curl';
  else if (/python/.test(ua.toLowerCase()))        browser = 'Python';

  if (browser && os) return `${browser} · ${os}`;
  if (browser)       return browser;
  if (os)            return os;
  return 'Unknown device';
}

/**
 * Sign-in history for every customer account. Failures are isolated with a
 * chip filter, and a search box narrows by email or IP.
 */
export function LoginsPanel() {
  const [events, setEvents] = useState<LoginEvent[]>([]);
  const [total, setTotal] = useState(0);
  const [filter, setFilter] = useState<FilterKey>('all');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback(async (params: { failures?: boolean; search?: string; append?: boolean }) => {
    const { failures, search: q, append = false } = params;
    if (!append) setLoading(true);
    else setLoadingMore(true);
    try {
      const page = await platformApi.adminLogins({
        failures,
        search: q || undefined,
        limit: PAGE_SIZE,
        offset: append ? events.length : 0,
      });
      setEvents((prev) => append ? [...prev, ...page.rows] : page.rows);
      setTotal(page.total);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load sign-in activity');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [events.length]);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load({}); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function changeFilter(f: FilterKey) {
    setFilter(f);
    setEvents([]);
    void load({ failures: f === 'failed', search });
  }

  function runSearch() {
    setEvents([]);
    void load({ failures: filter === 'failed', search });
  }

  return (
    <>
      {/* Filter chips + search */}
      <div className="pf-chips">
        {(['all', 'failed'] as FilterKey[]).map((f) => (
          <button
            key={f}
            type="button"
            className="pf-chip"
            aria-pressed={filter === f}
            onClick={() => changeFilter(f)}
          >
            {f === 'all' ? 'All sign-ins' : 'Failed only'}
          </button>
        ))}
      </div>

      <form
        style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}
        onSubmit={(e) => { e.preventDefault(); runSearch(); }}
      >
        <input
          className="pf-input"
          style={{ maxWidth: 280 }}
          placeholder="Search email or IP address"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button className="pf-btn pf-btn-sm">Search</button>
        {search && (
          <button type="button" className="pf-btn pf-btn-sm" onClick={() => { setSearch(''); void load({ failures: filter === 'failed' }); }}>
            Clear
          </button>
        )}
      </form>

      {/* Error */}
      {error && (
        <div className="pf-error-panel" style={{ marginBottom: 14 }}>
          <div className="pf-error-panel-body">
            <p className="pf-error-panel-title">Could not load sign-in activity</p>
            <p className="pf-error-panel-msg">{error}</p>
            <button type="button" className="pf-btn pf-btn-sm" onClick={() => void load({ failures: filter === 'failed', search })}>
              Retry
            </button>
          </div>
        </div>
      )}

      <div className="pf-table-wrap">
        <table className="pf-table">
          <thead>
            <tr>
              <th>When</th>
              <th>Email</th>
              <th>Result</th>
              <th>IP</th>
              <th>Device</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <>
                {[...Array(8)].map((_, i) => (
                  <tr key={i} className="pf-skeleton-row">
                    {[70, 120, 50, 80, 100].map((w, j) => (
                      <td key={j}><span className="pf-skeleton-cell" style={{ width: `${w}%` }} /></td>
                    ))}
                  </tr>
                ))}
              </>
            ) : events.length === 0 ? (
              <tr><td colSpan={5} className="pf-empty">
                {filter === 'failed'
                  ? 'No failed sign-in attempts recorded.'
                  : 'No sign-in activity recorded yet.'}
              </td></tr>
            ) : (
              events.map((event) => (
                <tr key={event.id}>
                  <td className="pf-muted" style={{ whiteSpace: 'nowrap' }}>
                    {formatDateTime(event.createdAt)}
                  </td>
                  <td className="pf-mono">{event.email}</td>
                  <td>
                    <span className={`pf-tag ${event.success ? 'pf-tag-good' : 'pf-tag-bad'}`}>
                      {event.success ? 'Success' : 'Failed'}
                    </span>
                  </td>
                  <td className="pf-mono pf-muted">{event.ip ?? '—'}</td>
                  <td
                    className="pf-muted"
                    title={event.userAgent ?? undefined}
                    style={{ whiteSpace: 'nowrap' }}
                  >
                    {event.userAgent ? parseUA(event.userAgent) : '—'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        {!loading && events.length > 0 && (
          <div className="pf-pager">
            <span className="pf-pager-count">Showing {events.length} of {total}</span>
            {events.length < total && (
              <button
                type="button"
                className="pf-btn pf-btn-sm"
                onClick={() => void load({ failures: filter === 'failed', search, append: true })}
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
