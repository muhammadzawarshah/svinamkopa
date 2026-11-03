'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Download, RefreshCw, Info, BarChart3 } from 'lucide-react';
import { platformApi } from '@/lib/platform-api';
import { formatMoney } from '@/lib/money';
import { reportCsv, type BusinessReport, type DashboardKind } from '@/lib/business-dashboard';
import styles from './BusinessDashboardPanel.module.css';
const headings = {
  sales: { trend: 'Daily sales', breakdown: 'Sales by package' },
  marketing: { trend: 'New weddings', breakdown: 'Acquisition' },
  finance: { trend: 'Daily receipts', breakdown: 'Payment status' },
};
const metricLabels: Record<string, string> = {
  'Confirmed sales': 'Sales', 'Successful orders': 'Paid orders', 'Average order value': 'Average order',
  'Checkout success': 'Checkout success', 'New wedding workspaces': 'New weddings',
  'New organiser businesses': 'New organisers', 'Cohort conversion': 'Paid conversion',
  'Announcement read rate': 'Announcement reads', 'Retained receipts': 'Retained receipts',
  'Refunded purchases': 'Refunds', 'Organiser commissions': 'Commissions', 'After commissions': 'After commissions',
};
const numericColumn = (column: string) => /amount|sales|receipt|commission|orders|weddings|converted|conversion|recipients|reads|rate|count/i.test(column);
function shortDate(date: string) {
  return new Date(date + 'T00:00:00Z').toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });
}
function initialRange() {
  const now = new Date();
  return { from: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 29)).toISOString().slice(0, 10), to: now.toISOString().slice(0, 10), currency: 'EUR' };
}
function display(value: number, format: 'money' | 'percent' | 'number', currency: string) {
  return format === 'money' ? formatMoney(value, currency) : format === 'percent' ? `${value.toFixed(1)}%` : value.toLocaleString();
}
export function BusinessDashboardPanel({ kind }: { kind: DashboardKind }) {
  const [filters, setFilters] = useState(initialRange), [draft, setDraft] = useState(filters);
  const [report, setReport] = useState<BusinessReport | null>(null), [error, setError] = useState('');
  const [loading, setLoading] = useState(true), [refresh, setRefresh] = useState(0);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError(''); setReport(null); setSelectedDay(null);
    platformApi.businessDashboard(kind, filters, controller.signal).then(data => {
      if (!controller.signal.aborted) setReport(data);
    }).catch(err => { if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Could not load dashboard.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [kind, filters, refresh]);
  function exportReport() {
    if (!report) return;
    const url = URL.createObjectURL(new Blob([reportCsv(report)], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = `${kind}-${report.from}-${report.to}-${report.currency}.csv`;
    document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const max = Math.max(1, ...(report?.trend.map(d => d.value) ?? []));
  const total = report?.breakdown.reduce((sum, row) => sum + row.value, 0) ?? 0;
  const active = report?.trend.find(d => d.date === selectedDay);
  return <section className={styles.dashboard} aria-label={`${kind} analytics`}>
    <form className={styles.toolbar} data-kind={kind} onSubmit={event => { event.preventDefault(); setFilters({ ...draft }); }}>
      <div className={styles.fields}>
        <label>From<input type="date" required value={draft.from} max={draft.to} onChange={e => setDraft({ ...draft, from: e.target.value })}/></label>
        <label>To<input type="date" required value={draft.to} min={draft.from} max={new Date().toISOString().slice(0, 10)} onChange={e => setDraft({ ...draft, to: e.target.value })}/></label>
        {kind !== 'marketing' && <label>Currency<select value={draft.currency} onChange={e => setDraft({ ...draft, currency: e.target.value })}>{[...new Set(['EUR', draft.currency, ...(report?.currencies ?? [])])].sort().map(c => <option key={c}>{c}</option>)}</select></label>}
        <button className={`${styles.button} ${styles.primary}`} type="submit" disabled={loading}>Apply</button>
      </div>
      <div className={styles.actions}><button type="button" className={styles.button} disabled={loading} onClick={() => setRefresh(n => n + 1)}><RefreshCw size={16}/><span>Refresh</span></button><button type="button" className={styles.button} disabled={!report || loading} onClick={exportReport}><Download size={16}/><span>Export</span></button></div>
    </form>
    <div role="status" aria-live="polite" className={styles.status}>{loading ? 'Loading...' : report ? `Updated ${new Date(report.generatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} | Dates in UTC${kind !== 'marketing' ? ` | ${report.currency}` : ''}` : 'Report unavailable'}</div>
    {error && <div role="alert" className="pf-error-panel"><div><strong>Could not load this dashboard</strong><p>{error}</p><button className={styles.button} onClick={() => setRefresh(n => n + 1)}>Retry</button></div></div>}
    {loading && <div className={styles.metrics} aria-busy="true">{[0, 1, 2, 3].map(n => <div className={styles.metric} key={n}><div className="pf-skeleton-cell"/><p>Loading metric...</p></div>)}</div>}
    {report && <>
      <div className={styles.metrics}>{report.metrics.map((metric, index) => <article key={metric.label} className={`${styles.metric} ${index === 0 ? styles.featured : ''}`}><div className={styles.metricHead}><span>{metricLabels[metric.label] ?? metric.label}</span><span className={styles.help}><button type="button" onKeyDown={event => { if (event.key === 'Escape') event.currentTarget.blur(); }} aria-label={`About ${metricLabels[metric.label] ?? metric.label}`} aria-describedby={`metric-${kind}-${index}`}><Info size={14}/></button><span className={styles.tooltip} role="tooltip" id={`metric-${kind}-${index}`}>{metric.hint}</span></span></div><strong>{display(metric.value, metric.format, report.currency)}</strong></article>)}</div>
      <div className={styles.charts}>
        <article className={styles.card}>
          <div className={styles.cardHead}><h2>{headings[kind].trend}</h2><BarChart3 size={21}/></div>
          <p className={styles.chartReadout} aria-live="polite">{active ? `${shortDate(active.date)} | ${display(active.value, report.trendFormat, report.currency)}` : ' '}</p>
          <div className={styles.plotScroll}>{report.trend.every(d => d.value === 0) ? <div className={styles.chartEmpty}><BarChart3 size={26}/><span>No activity in this period</span></div> : <div className={styles.plot} role="group" aria-label={report.trendLabel} style={{ minWidth: Math.max(280, report.trend.length * 9) }}>
            {report.trend.map(day => <button key={day.date} className={styles.bar} type="button" aria-pressed={selectedDay === day.date} aria-label={`${day.date}: ${display(day.value, report.trendFormat, report.currency)}`} title={`${day.date}: ${display(day.value, report.trendFormat, report.currency)}`} onClick={() => setSelectedDay(day.date)} onFocus={() => setSelectedDay(day.date)} style={{ height: `${Math.max(2, day.value / max * 100)}%`, backgroundColor: day.value === 0 ? 'transparent' : undefined }}/>) }
          </div>}</div>
          <div className={styles.axis}><span>{shortDate(report.from)}</span><span>{shortDate(report.to)}</span></div>
          <details className={styles.dataDetails}><summary>Daily data</summary><div className={styles.tableScroll} tabIndex={0}><table><caption>{report.trendLabel}</caption><thead><tr><th scope="col">Date (UTC)</th><th scope="col">{report.trendFormat === 'money' ? report.currency : 'Count'}</th></tr></thead><tbody>{report.trend.map(d => <tr key={d.date}><td>{d.date}</td><td>{display(d.value, report.trendFormat, report.currency)}</td></tr>)}</tbody></table></div></details>
        </article>
        <article className={styles.card}><h2>{headings[kind].breakdown}</h2>
          {total === 0 ? <div className={styles.chartEmpty}><BarChart3 size={26}/><span>No activity in this period</span></div> : report.breakdown.map(row => <div className={styles.distribution} key={row.label}><div><span>{row.label}</span><strong>{display(row.value, report.trendFormat, report.currency)}</strong></div><progress value={row.value} max={total} aria-label={row.label}/><small>{(row.value / total * 100).toFixed(1)}%</small></div>)}
        </article>
      </div>
      {report.tables.map(table => <article className={`${styles.card} ${styles.tableCard}`} key={table.title}>
        <div className={styles.tableHead}><h2>{table.title.replace(' (latest 50)', '')}</h2>{table.title.includes('latest 50') && table.rows.length > 0 && <span className={styles.tableLimit}>Latest {table.rows.length}</span>}</div>
        <div className={styles.tableScroll} tabIndex={table.rows.length ? 0 : undefined} role="region" aria-label={table.title}>
          <table><caption>{table.title}</caption><thead><tr>{table.columns.map(col => <th scope="col" key={col} className={numericColumn(col) ? styles.numeric : undefined}>{col.replace('Purchase date (UTC)', 'Date')}</th>)}</tr></thead>
            <tbody>{table.rows.length === 0 ? <tr><td colSpan={table.columns.length} className={styles.emptyCell}>No records in this period</td></tr> : table.rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j} className={numericColumn(table.columns[j]) ? styles.numeric : undefined}>{table.columns[j] === 'Status' ? <span className={styles.badge} data-status={cell}>{cell}</span> : cell}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </article>)}
      <footer className={styles.footer}>
        <details className={styles.notes}><summary>Report details</summary><ul>{report.notes.map(note => <li key={note}>{note}</li>)}</ul></details>
        <Link href={kind === 'marketing' ? '/superadmin/notifications' : '/superadmin/payments'}>{kind === 'marketing' ? 'Announcements' : 'All payments'}</Link>
      </footer>
    </>}
  </section>;
}
