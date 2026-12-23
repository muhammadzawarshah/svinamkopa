'use client';
import {confirmUi} from '@/lib/ui-prompts';
import { formatDate } from '@/lib/format-date';


import Link from 'next/link';
import { ArrowUpRight, Camera, Copy, Globe2, KeyRound } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { BillingCycleSwitch, PlanCards } from './PlanCards';
import { CustomerDataPanel } from './CustomerDataPanel';
import { AccountPasswordForm } from './AccountPasswordForm';
import { PlatformShell } from './PlatformShell';
import { hasActivePaidPackage } from '@/lib/subscriber-navigation';
import { formatMoney } from '@/lib/money';
import { platformApi, type BillingCycle, type Entitlement, type Payment, type Plan, type PlanKey } from '@/lib/platform-api';
import { homePathFor, readPlatformToken, readPlatformUser, type PlatformTenant, type PlatformUser } from '@/lib/platform-session';

export type CustomerDashboardView = 'overview' | 'guests' | 'package' | 'payments' | 'storage' | 'account';
const pages: Record<CustomerDashboardView, { title: string; description: string }> = {
  overview: { title: 'Your wedding', description: 'A special place for every detail and every memory.' },
  guests: { title: 'Guest access', description: 'Everything your guests need to join your celebration.' },
  package: { title: 'My package', description: 'Your subscription, included features and package options.' },
  payments: { title: 'Payment history', description: 'Review the payments made for your wedding package.' },
  storage: { title: 'Data & storage', description: 'Check your storage and download a copy of your wedding memories.' },
  account: { title: 'Account settings', description: 'Your profile and sign-in security.' },
};
const legacyPages: Record<string, string> = { '#guest-access': '/dashboard/guests', '#billing': '/dashboard/package', '#payments': '/dashboard/payments', '#storage': '/dashboard/storage', '#account': '/dashboard/account' };
const PLAN_NAMES: Record<PlanKey, string> = {
  memories: 'Memories',
  website: 'Wedding Website',
  complete: 'Complete',
};

/** Short, plain-English summary of where the customer stands right now. */
function planSummary(entitlement: Entitlement | null): string {
  if (!entitlement || entitlement.status === 'none') return 'No package yet';
  if (entitlement.status === 'expired') return 'Expired — renew to bring your site back';
  if (entitlement.isTrial) {
    return `Free trial · ${entitlement.daysRemaining ?? 0} day${entitlement.daysRemaining === 1 ? '' : 's'} left`;
  }
  if (entitlement.status === 'cancelled') {
    return `Cancelled · active until ${entitlement.expiresAt ? formatDate(entitlement.expiresAt) : 'the end of the period'}`;
  }
  if (!entitlement.expiresAt) return 'Active · one-off payment, never expires';
  return `Active · renews ${formatDate(entitlement.expiresAt)}`;
}


export function CustomerDashboardApp({ view }: { view: CustomerDashboardView }) {
  const router = useRouter();
  const [profile, setProfile] = useState<PlatformUser | null>(null);
  const [tenant, setTenant] = useState<PlatformTenant | null>(null);
  const [entitlement, setEntitlement] = useState<Entitlement | null>(null);
  const [guestCode, setGuestCode] = useState<string | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [cycle, setCycle] = useState<BillingCycle>('monthly');
  const [canPurchase, setCanPurchase] = useState(false);
  const [managedByOrganizer, setManaged] = useState(false);
  const [permissions, setPermissions] = useState<string[] | null>(null);
  const [busyPlan, setBusyPlan] = useState<PlanKey | null>(null);
  const [showPlans, setShowPlans] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    const token = readPlatformToken();
    const me = await platformApi.me();
    if (readPlatformToken() !== token) return;
    // Only couples (owner) and their invited clients have a wedding dashboard; every other role has its own console.
    if (me.user.role !== 'owner' && me.user.role !== 'client') { router.replace(homePathFor(me.user)); return; }
    setProfile(me.user); setTenant(me.tenant); setEntitlement(me.entitlement);
    setGuestCode(me.guestCode); setManaged(me.user.role === 'client');
    setCanPurchase(me.user.role !== 'client' || me.membership?.role === 'client_owner');
    setPermissions(me.membership?.permissions ?? null);
    const [catalogue, history] = await Promise.all([
      view === 'package' && (me.user.role !== 'client' || me.membership?.role === 'client_owner') ? platformApi.plans() : Promise.resolve([] as Plan[]),
      view === 'payments' && (me.user.role !== 'client' || me.membership?.role === 'client_owner') ? platformApi.myPayments(me.tenant?.id) : Promise.resolve([] as Payment[]),
    ]);
    if (readPlatformToken() !== token) return;
    setPlans(catalogue); setPayments(history); setError('');
  }, [view, router]);
  useEffect(() => {
    if (!readPlatformToken()) { router.replace(`/login?next=${encodeURIComponent(view === 'overview' ? '/dashboard' : `/dashboard/${view}`)}`); return; }
    const cachedUser = readPlatformUser();
    if (cachedUser && cachedUser.role !== 'owner' && cachedUser.role !== 'client') { router.replace(homePathFor(cachedUser)); return; }
    if (view === 'overview' && legacyPages[window.location.hash]) { router.replace(legacyPages[window.location.hash]); return; }
    let active = true;
    // State is populated after authenticated network requests finish.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load().catch(e => { if (active) setError(e instanceof Error ? e.message : 'Could not load this page'); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [load, router, view]);
  async function retry() {
    setLoading(true); setError('');
    try { await load(); } catch (e) { setError(e instanceof Error ? e.message : 'Could not load this page'); }
    finally { setLoading(false); }
  }
  async function buy(plan: Plan) { setBusyPlan(plan.key); router.push(`/checkout?plan=${plan.key}&cycle=${cycle}${tenant ? `&wedding=${tenant.id}` : ''}`); }
  async function cancel() {
    if (!confirmUi('Cancel your package? The site stays online until the end of the paid period.')) return;
    try { setEntitlement(await platformApi.cancelSubscription()); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not cancel'); }
  }
  if (loading) return <PlatformShell><p className="pf-empty" role="status">Loading {pages[view].title.toLowerCase()}...</p></PlatformShell>;
  if (!profile) return <PlatformShell><div className="pf-card"><p className="pf-error" role="alert">{error || 'Your account is not available.'}</p><button className="pf-btn" onClick={() => void retry()}>Try again</button></div></PlatformShell>;
  const features = entitlement?.features ?? [];
  const hasPaidPackage = hasActivePaidPackage(entitlement);
  const canEdit = !managedByOrganizer || permissions === null || permissions.length > 0;
  const siteLink = (path: string) => tenant ? `${path}?tenant=${encodeURIComponent(tenant.slug)}` : path;
  return <PlatformShell customerWorkspace={{ tenant, entitlement, managedByOrganizer, canEdit }}>
    <div className="pf-dashboard" data-dashboard-page={view}>
      <header className="pf-spread pf-dashboard-heading">
        <div>{view !== 'overview' && <span className="pf-eyebrow">{tenant?.name ?? 'Wedding Studio'}</span>}<h1 className="pf-title" style={{ margin: 0 }}>{view === 'overview' ? tenant?.name ?? pages[view].title : pages[view].title}</h1>{view !== 'overview' && <p className="studio-welcome-copy">{pages[view].description}</p>}</div>
        <span className="pf-tag pf-tag-accent">{planSummary(entitlement)}</span>
      </header>
      {error && <p className="pf-error" role="alert">{error} <button className="pf-btn pf-btn-sm" onClick={() => void retry()}>Retry</button></p>}
      {view === 'overview' && <>
        {tenant && canEdit && <div className="studio-owner-edit"><a className="pf-btn pf-btn-primary" href={siteLink('/admin')}>Edit website <ArrowUpRight size={16} aria-hidden="true" /></a></div>}
        <nav className="studio-owner-links" aria-label="Wedding shortcuts">
          {[
            { label: 'Wedding website', icon: Globe2, href: tenant && features.includes('website') ? siteLink('/website') : !hasPaidPackage ? '/dashboard/package' : null, available: features.includes('website') },
            { label: 'Guest memories', icon: Camera, href: tenant && features.includes('memories') ? siteLink('/memories') : !hasPaidPackage ? '/dashboard/package' : null, available: features.includes('memories') },
            ...(tenant ? [{ label: 'Guest access', icon: KeyRound, href: '/dashboard/guests', available: true }] : []),
          ].map(({ label, icon: Icon, href, available }) => {
            const content = <><span className="studio-card-icon"><Icon size={21} aria-hidden="true" /></span><span className="studio-owner-link-copy"><strong>{label}</strong>{!available && <small>{hasPaidPackage ? 'Not included' : 'Choose package'}</small>}</span>{href && <ArrowUpRight size={18} aria-hidden="true" />}</>;
            return href ? <Link key={label} className="pf-card studio-owner-link" href={href}>{content}</Link> : <div key={label} className="pf-card studio-owner-link" aria-disabled="true">{content}</div>;
          })}
        </nav>
      </>}
      {view === 'guests' && (tenant ? <GuestAccess guestCode={guestCode} features={features} siteLink={siteLink} canEdit={canEdit} /> : <p className="pf-empty">No wedding is linked to this account yet.</p>)}
      {view === 'storage' && (tenant ? <CustomerDataPanel tenantId={tenant.id} billingHref="/dashboard/package" allowUpgrade={!hasPaidPackage} /> : <p className="pf-empty">No wedding is linked to this account yet.</p>)}
      {view === 'package' && <>
      {managedByOrganizer && !canPurchase ? (
        <div className="pf-card" id="billing" style={{ marginTop: 24 }}>
          <h2 className="pf-card-title" style={{ fontSize: 19 }}>Your package</h2>
          <p className="pf-card-sub" style={{ marginBottom: 0 }}>
            Your wedding organiser looks after the package and the payments for this site. Ask
            them if you need something switched on.
          </p>
        </div>
      ) : hasPaidPackage ? (
        // Once a package is paid for, the catalogue only gets in the way. It
        // comes back by itself when the package expires.
        <div className="pf-card" id="billing" style={{ marginTop: 24 }}>
          <h2 className="pf-card-title" style={{ fontSize: 19 }}>
            Your package · {entitlement?.planKey ? PLAN_NAMES[entitlement.planKey] : ''}
          </h2>
          <p className="pf-card-sub" style={{ marginBottom: 0 }}>
            {planSummary(entitlement)}
            {entitlement?.billingCycle ? ` · ${entitlement.billingCycle} billing` : ''}
          </p>
          <p style={{ marginTop: 16, marginBottom: 0, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="pf-btn pf-btn-sm pf-btn-primary"
              aria-expanded={showPlans}
              onClick={() => setShowPlans((open) => !open)}
            >
              {showPlans ? 'Hide packages' : 'Change package'}
            </button>
            {entitlement?.status === 'active' && profile.role !== 'client' && (
              <button type="button" className="pf-btn pf-btn-sm pf-btn-danger" onClick={cancel}>
                Cancel my package
              </button>
            )}
          </p>
          {showPlans && (
            <div style={{ marginTop: 20 }}>
              <p className="pf-muted">
                The new package starts as soon as it is paid, at the new rate.
              </p>
              <BillingCycleSwitch cycle={cycle} onChange={setCycle} />
              <PlanCards
                plans={plans}
                cycle={cycle}
                // Same package on another cycle (monthly → yearly) is a valid switch.
                currentPlan={cycle === entitlement?.billingCycle ? entitlement.planKey : null}
                ctaLabel="Switch to this package"
                onChoose={buy}
                busyPlan={busyPlan}
              />
            </div>
          )}
        </div>
      ) : (
        <>
          <h2 className="pf-section-title" id="billing">Find your perfect package</h2>
          <p className="pf-muted" style={{ marginTop: -6 }}>
            Change package at any time. You are charged the new rate from the moment it starts.
          </p>
          <BillingCycleSwitch cycle={cycle} onChange={setCycle} />
          <PlanCards
            plans={plans}
            cycle={cycle}
            currentPlan={entitlement?.isTrial ? null : entitlement?.planKey ?? null}
            ctaLabel="Continue to payment"
            onChoose={buy}
            busyPlan={busyPlan}
          />
        </>
      )}


      </>}
      {view === 'payments' && !error && <>
      {(!managedByOrganizer || canPurchase) && (
        <>
      <h2 className="pf-section-title" id="payments">Payments</h2>
      {payments.length === 0 ? (
        <div className="pf-card"><p className="pf-empty" style={{ padding: 0 }}>No payments yet.</p></div>
      ) : (
        <div className="pf-table-wrap">
          <table className="pf-table">
            <thead>
              <tr><th>Date</th><th>Package</th><th>Method</th><th>Amount</th><th>Status</th></tr>
            </thead>
            <tbody>
              {payments.map((payment) => (
                <tr key={payment.id}>
                  <td>{formatDate(payment.createdAt)}</td>
                  <td>{PLAN_NAMES[payment.planKey]} · {payment.billingCycle}</td>
                  <td style={{ textTransform: 'capitalize' }}>{payment.provider}</td>
                  <td>{formatMoney(payment.amount, payment.currency)}</td>
                  <td>
                    <span className={`pf-tag ${payment.status === 'paid' ? 'pf-tag-good' : payment.status === 'failed' ? 'pf-tag-bad' : ''}`}>
                      {payment.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
        </>
      )}


        {managedByOrganizer && <div className="pf-card"><h2 className="pf-card-title">Managed by your organiser</h2><p className="pf-card-sub">Your organiser manages the payments for this wedding. Contact them for billing details.</p></div>}
      </>}
      {view === 'account' && <><section className="pf-card studio-profile-card"><h2 className="pf-card-title">Your profile</h2><dl><div><dt>Full name</dt><dd>{profile.fullName}</dd></div><div><dt>Email address</dt><dd>{profile.email}</dd></div><div><dt>Account</dt><dd>{managedByOrganizer ? 'Organiser-managed wedding' : 'Wedding owner'}</dd></div></dl></section><AccountPasswordForm heading="Sign-in & security" wide /></>}
    </div>
  </PlatformShell>;
}

const subscribeToOrigin = () => () => {};
function GuestAccess({ guestCode, features, siteLink, canEdit }: { guestCode: string | null; features: string[]; siteLink: (path: string) => string; canEdit: boolean }) {
  const origin = useSyncExternalStore(subscribeToOrigin, () => window.location.origin, () => '');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  async function copy(value: string, label: string) {
    try { await navigator.clipboard.writeText(value); setMessage(`${label} copied.`); setError(''); }
    catch { setError('Copy is not available in this browser. Select the code or link and copy it manually.'); }
  }
  return <div className="studio-guest-access">
    <section className="pf-card"><h2 className="pf-card-title">Your guest code</h2><p className="pf-card-sub">Share this code with your guests so they can join your wedding.</p><div className="studio-guest-code"><code>{guestCode ?? 'Not available'}</code><button className="pf-btn" disabled={!guestCode} onClick={() => guestCode && void copy(guestCode, 'Guest code')}><Copy size={15}/>Copy code</button></div><p className="pf-hint">This code is for guests. Keep your account password private.</p>{canEdit && <a className="pf-btn pf-btn-sm" href={siteLink('/admin')}>Manage guest access</a>}</section>
    <section className="pf-card"><h2 className="pf-card-title">Share your wedding</h2><p className="pf-card-sub">Send your guests the link and guest code together.</p>{[...(features.includes('website') ? [{ label: 'Wedding website', path: '/website' }] : []), ...(features.includes('memories') ? [{ label: 'Guest memories', path: '/memories' }] : [])].map(link => <div className="studio-share-link" key={link.path}><label className="pf-label" htmlFor={`share-${link.path.slice(1)}`}>{link.label}</label><div><input id={`share-${link.path.slice(1)}`} className="pf-input" value={`${origin}${siteLink(link.path)}`} readOnly onFocus={event => event.currentTarget.select()}/><button className="pf-btn" onClick={() => void copy(`${origin}${siteLink(link.path)}`, link.label)} aria-label={`Copy ${link.label} link`}><Copy size={15}/></button></div></div>)}{!features.length && <p className="pf-hint">Activate your package to share the website and memories with guests. <Link href="/dashboard/package">View your package</Link></p>}</section>
    {message && <p className="pf-ok" role="status">{message}</p>}{error && <p className="pf-error" role="alert">{error}</p>}
  </div>;
}
