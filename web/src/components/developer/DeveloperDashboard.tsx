'use client';

import Link from 'next/link';
import { formatDateTime } from '@/lib/format-date';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { Activity, ArrowUpRight, Code2, CreditCard, Database, LayoutDashboard, LogOut, RefreshCw, Server, ShieldCheck, UserRound } from 'lucide-react';
import { platformApi, type DeveloperOverview } from '@/lib/platform-api';
import { clearPlatformSession, readPlatformToken, type PlatformUser } from '@/lib/platform-session';
import { BrandLogo } from '@/components/brand/BrandLogo';
import '@/styles/developer.css';

export type DeveloperSection = 'overview' | 'system' | 'credits' | 'activity' | 'account';
const NAV = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard },
  { key: 'system', label: 'System status', icon: Server },
  { key: 'credits', label: 'Credit monitor', icon: CreditCard },
  { key: 'activity', label: 'Sign-in activity', icon: ShieldCheck },
  { key: 'account', label: 'My account', icon: UserRound },
] as const;
const href = (section: DeveloperSection) => section === 'overview' ? '/developer' : `/developer/${section}`;
function duration(seconds: number) {
  const hours = Math.floor(seconds / 3600), minutes = Math.floor(seconds / 60) % 60;
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m ${seconds % 60}s`;
}
function Card({ children, title, action }: { children: ReactNode; title: string; action?: ReactNode }) {
  return <section className="dv-card"><div className="dv-card-heading"><h2>{title}</h2>{action}</div>{children}</section>;
}
function Services({ data }: { data: DeveloperOverview }) {
  return <Card title="Integrations"><p className="dv-muted">Configuration status. Provider connectivity is not tested.</p><div className="dv-service-list">{data.services.map(s => <div key={s.key}><span>{s.name}</span><span className={`dv-badge${s.configured ? ' is-good' : ' is-pending'}`}>{s.configured ? 'Configured' : 'Not configured'}</span></div>)}</div></Card>;
}
function Runtime({ data }: { data: DeveloperOverview }) {
  return <Card title="Runtime"><dl className="dv-details"><div><dt>Environment</dt><dd>{data.runtime.environment}</dd></div><div><dt>Node.js</dt><dd>{data.runtime.nodeVersion}</dd></div><div><dt>API uptime</dt><dd>{duration(data.runtime.uptimeSeconds)}</dd></div><div><dt>API memory (RSS)</dt><dd>{data.runtime.memoryMb} MB</dd></div><div><dt>Database response</dt><dd>{data.database.latencyMs === null ? 'Unavailable' : `${data.database.latencyMs} ms`}</dd></div></dl></Card>;
}
function CreditStats({ data }: { data: DeveloperOverview }) {
  if (!data.credits) return <p className="dv-muted">Credit monitoring is unavailable.</p>;
  return <div className="dv-stats">{[
    ['Ledger balance', data.credits.balance], ['Purchased credits', data.credits.purchased], ['Credits used', data.credits.used], ['Pending purchases', data.credits.pendingPurchases],
  ].map(([label, value]) => <div className="dv-stat" key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>;
}
function CreditTable({ data }: { data: DeveloperOverview }) {
  return <Card title="Organization credit balances"><div className="dv-table-wrap"><table><thead><tr><th>Organization</th><th>Status</th><th>Credits</th></tr></thead><tbody>{data.organizations.map(org => <tr key={org.id}><td>{org.name}</td><td>{org.status}</td><td className={org.balance < 0 ? 'dv-danger' : ''}>{org.balance}</td></tr>)}</tbody></table></div>{data.organizations.length === 0 && <p className="dv-muted">No credit balances to display.</p>}<p className="dv-caption">Up to 100 organizations. Welcome credits appear after account initialization.</p></Card>;
}
function SignIns({ data }: { data: DeveloperOverview }) {
  return <Card title="Recent sign-ins"><div className="dv-table-wrap"><table><thead><tr><th>Time</th><th>Account role</th><th>Result</th></tr></thead><tbody>{data.activity.map(row => <tr key={row.id}><td>{formatDateTime(row.createdAt)}</td><td>{row.role?.replaceAll('_', ' ') ?? 'Unknown account'}</td><td><span className={`dv-badge${row.success ? ' is-good' : ' is-bad'}`}>{row.success ? 'Successful' : 'Failed'}</span></td></tr>)}</tbody></table></div>{data.activity.length === 0 && <p className="dv-muted">No sign-in activity yet.</p>}</Card>;
}
export function DeveloperDashboard({ section = 'overview' }: { section?: DeveloperSection }) {
  const router = useRouter();
  const [user, setUser] = useState<PlatformUser | null>(null);
  const [data, setData] = useState<DeveloperOverview | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!readPlatformToken()) { router.replace('/developer/login'); return; }
    let active = true;
    async function load() {
      try {
        const me = await platformApi.me();
        if (me.user.role !== 'platform_developer') { router.replace('/developer/login'); return; }
        if (active) setUser(me.user);
        const overview = await platformApi.developerOverview();
        if (active) setData(overview);
      } catch (err) {
        if (!readPlatformToken()) router.replace('/developer/login');
        if (active) setError(err instanceof Error ? err.message : 'Could not load developer dashboard');
      }
    }
    void load(); return () => { active = false; };
  }, [router]);
  async function refresh() {
    setBusy(true); setError('');
    try { setData(await platformApi.developerOverview()); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not refresh status'); if (!readPlatformToken()) router.replace('/developer/login'); }
    finally { setBusy(false); }
  }
  function logout() { clearPlatformSession(); router.replace('/developer/login'); }
  if (!user) return <main className="dv-loading" data-no-translate="true">{error ? <><p role="alert">{error}</p><Link href="/developer/login">Developer sign in</Link></> : 'Checking developer access...'}</main>;
  const title = section === 'overview' ? 'Developer dashboard' : NAV.find(n => n.key === section)?.label;
  return <div className="dv-shell" data-no-translate="true">
    <a className="dv-skip" href="#developer-main">Skip to content</a>
    <header className="dv-topbar"><Link href="/developer" className="dv-logo"><span><BrandLogo height={42} /></span><div>Svinamkopa<small>Developer console</small></div></Link><div className="dv-top-actions"><span className="dv-environment">{data?.runtime.environment ?? 'Developer'}</span><span className="dv-user">{user.fullName}</span><button className="dv-icon-button" type="button" aria-label="Sign out" onClick={logout}><LogOut size={18} /></button></div></header>
    <aside className="dv-sidebar"><p>WORKSPACE</p><nav aria-label="Developer navigation">{NAV.map(({ key, label, icon: Icon }) => <Link key={key} href={href(key)} aria-current={section === key ? 'page' : undefined}><Icon size={18} />{label}</Link>)}</nav><div className="dv-sidebar-footer"><Code2 size={16} />Developer access</div></aside>
    <main className="dv-main" id="developer-main">
      <div className="dv-page-heading"><div><p className="dv-eyebrow">DEVELOPER CONSOLE</p><h1>{title}</h1><p className="dv-muted">{section === 'overview' ? 'Technical operations at a glance.' : section === 'credits' ? 'Credit balances and purchase processing.' : section === 'activity' ? 'Latest 20 platform authentication events.' : section === 'system' ? 'API, database and integration configuration.' : 'Your developer account.'}</p></div>{section !== 'account' && <button type="button" className="dv-button" disabled={busy} onClick={refresh}><RefreshCw size={16} className={busy ? 'dv-spin' : ''} />{busy ? 'Refreshing...' : 'Refresh'}</button>}</div>
      {error && <p role="alert" className="dv-error">{error}</p>}
      {data && section !== 'account' && <div className="dv-health" aria-label="Service status"><span><i className="is-good" />API online</span><span><i className={data.database.status === 'connected' ? 'is-good' : 'is-bad'} />Database {data.database.status}</span><small>Checked {new Date(data.checkedAt).toLocaleTimeString()}</small></div>}
      {!data && !error && section !== 'account' && <p className="dv-muted" role="status">Loading monitoring data...</p>}
      {data && !data.monitoringAvailable && <p className="dv-error" role="status">Monitoring data is unavailable. Check the database and refresh.</p>}
      {data && section === 'overview' && <>
        <div className="dv-stats">{[['Users', data.metrics?.users], ['Weddings', data.metrics?.weddings], ['Organizations', data.metrics?.organizers], ['Failed sign-ins (24h)', data.metrics?.failedSignIns24h]].map(([label,value]) => <div className="dv-stat" key={label}><span>{label}</span><strong>{value ?? '-'}</strong></div>)}</div>
        <div className="dv-columns"><Services data={data} /><Runtime data={data} /></div>
        <div className="dv-columns dv-shortcuts"><Link href="/developer/credits"><CreditCard size={20} /><div><strong>Credit monitor</strong><p>{data.credits ? `${data.credits.pendingPurchases} pending purchases` : 'View credit processing'}</p></div><ArrowUpRight size={18} /></Link><Link href="/developer/activity"><Activity size={20} /><div><strong>Sign-in activity</strong><p>Review authentication events</p></div><ArrowUpRight size={18} /></Link></div>
      </>}
      {data && section === 'system' && <><div className="dv-columns"><Services data={data} /><Runtime data={data} /></div><Card title="Database"><p className="dv-database"><Database size={20} />{data.database.status === 'connected' ? 'PostgreSQL connection is responding.' : 'The database connection is unavailable.'}</p></Card></>}
      {data && section === 'credits' && <><CreditStats data={data} />{data.credits && data.credits.unpricedPackages > 0 && <p className="dv-notice">{data.credits.unpricedPackages} active credit packages have no price set.</p>}<CreditTable data={data} /></>}
      {data && section === 'activity' && <SignIns data={data} />}
      {section === 'account' && <Card title="Developer account"><dl className="dv-details"><div><dt>Name</dt><dd>{user.fullName}</dd></div><div><dt>Email</dt><dd>{user.email}</dd></div><div><dt>Role</dt><dd>Developer</dd></div></dl><button type="button" className="dv-button" onClick={logout}><LogOut size={16} />Sign out</button></Card>}
    </main>
  </div>;
}
