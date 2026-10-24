'use client';

import { ArrowUpRight, Camera, Globe2, KeyRound, Sparkles } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { BillingCycleSwitch, PlanCards } from '@/components/platform/PlanCards';
import { CustomerDataPanel } from '@/components/platform/CustomerDataPanel';
import { PlatformShell } from '@/components/platform/PlatformShell';
import { formatMoney } from '@/lib/money';
import {
  platformApi,
  type BillingCycle,
  type Entitlement,
  type Payment,
  type Plan,
  type PlanKey,
} from '@/lib/platform-api';
import { isOrganizer, readPlatformToken, readPlatformUser, type PlatformTenant } from '@/lib/platform-session';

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
    return `Cancelled · active until ${entitlement.expiresAt ? new Date(entitlement.expiresAt).toLocaleDateString() : 'the end of the period'}`;
  }
  if (!entitlement.expiresAt) return 'Active · one-off payment, never expires';
  return `Active · renews ${new Date(entitlement.expiresAt).toLocaleDateString()}`;
}

export default function DashboardPage() {
  const router = useRouter();
  const [tenant, setTenant] = useState<PlatformTenant | null>(null);
  const [entitlement, setEntitlement] = useState<Entitlement | null>(null);
  const [guestCode, setGuestCode] = useState<string | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [cycle, setCycle] = useState<BillingCycle>('yearly');
  /**
   * True when this workspace belongs to somebody else — a couple whose
   * organiser bought and owns the package. They run their site; they do not
   * see or change what it cost.
   */
  const [managedByOrganizer, setManaged] = useState(false);
  /** Which admin sections the organiser opened up. `null` means all of them. */
  const [permissions, setPermissions] = useState<string[] | null>(null);
  const [busyPlan, setBusyPlan] = useState<PlanKey | null>(null);
  /** A paid customer's package list stays folded away until they ask to change. */
  const [showPlans, setShowPlans] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const [me, allPlans, history] = await Promise.all([
      platformApi.me(),
      platformApi.plans().catch(() => [] as Plan[]),
      platformApi.myPayments().catch(() => [] as Payment[]),
    ]);
    setTenant(me.tenant);
    setEntitlement(me.entitlement);
    setGuestCode(me.guestCode);
    setPlans(allPlans);
    setPayments(history);
    setManaged(me.user.role === 'client');
    setPermissions(me.membership?.permissions ?? null);
  }, []);

  useEffect(() => {
    if (!readPlatformToken()) {
      router.replace('/login?next=%2Fdashboard');
      return;
    }
    // An organiser has no single workspace to show here; their home is the
    // list of weddings they run.
    if (isOrganizer(readPlatformUser())) {
      router.replace('/organizer');
      return;
    }
    load()
      .catch((loadError) => setError(loadError instanceof Error ? loadError.message : 'Could not load your dashboard'))
      .finally(() => setLoading(false));
  }, [load, router]);

  async function buy(plan: Plan) {
    setError('');
    setBusyPlan(plan.key);
    try {
      // Provider choice lives on the checkout page so both buttons are shown
      // with the final price, rather than being picked blind from a card.
      router.push(`/checkout?plan=${plan.key}&cycle=${cycle}`);
    } finally {
      setBusyPlan(null);
    }
  }

  async function cancel() {
    if (!window.confirm('Cancel your package? Your site stays online until the end of the period you paid for.')) return;
    try {
      setEntitlement(await platformApi.cancelSubscription());
    } catch (cancelError) {
      setError(cancelError instanceof Error ? cancelError.message : 'Could not cancel');
    }
  }

  if (loading) {
    return <PlatformShell><p className="pf-empty">Loading your dashboard…</p></PlatformShell>;
  }

  const features = entitlement?.features ?? [];
  // Paid and still running — a cancelled package stays usable to period end.
  const hasPaidPackage =
    !!entitlement && !entitlement.isTrial && (entitlement.status === 'active' || entitlement.status === 'cancelled');
  // Links carry ?tenant= so the site loads this workspace's content even when
  // the app is not deployed on the customer's own domain yet.
  const siteLink = (path: string) => (tenant ? `${path}?tenant=${encodeURIComponent(tenant.slug)}` : path);

  return (
    <PlatformShell>
      <div className="pf-dashboard">
      <div className="pf-spread pf-dashboard-heading" style={{ margin: '30px 0 6px' }}>
        <div>
          <span className="pf-eyebrow"><Sparkles size={14} /> Your wedding, beautifully organised</span>
          <h1 className="pf-title" style={{ fontSize: 34, margin: '8px 0 0' }}>{tenant?.name ?? 'Your wedding'}</h1><p className="studio-welcome-copy">A special place for every detail and every memory.</p>
        </div>
        <span className="pf-tag pf-tag-accent">{planSummary(entitlement)}</span>
      </div>
      {error && <p className="pf-error">{error}</p>}

      <div className="pf-grid pf-grid-3 studio-quick-cards" style={{ marginTop: 24 }}>
        <div className="pf-card">
          <span className="studio-card-icon"><Camera size={22}/></span><h3 className="pf-card-title">Your memories</h3>
          <p className="pf-card-sub">Guest photos, stories, reactions and comments.</p>
          {features.includes('memories') ? (
            <a className="pf-btn pf-btn-primary pf-btn-block" href={siteLink('/memories')}>Explore memories <ArrowUpRight size={16}/></a>
          ) : (
            <p className="pf-hint">Included in the Memories and Complete packages.</p>
          )}
        </div>
        <div className="pf-card">
          <span className="studio-card-icon is-lilac"><Globe2 size={22}/></span><h3 className="pf-card-title">Wedding website</h3>
          <p className="pf-card-sub">Schedule, venue, families, gifts and live stream.</p>
          {features.includes('website') ? (
            <a className="pf-btn pf-btn-primary pf-btn-block" href={siteLink('/website')}>View website <ArrowUpRight size={16}/></a>
          ) : (
            <p className="pf-hint">Included in the Wedding Website and Complete packages.</p>
          )}
        </div>
        <div className="pf-card">
          <span className="studio-card-icon is-sage"><KeyRound size={22}/></span><h3 className="pf-card-title">Invite your guests</h3>
          <p className="pf-card-sub">Give this to your guests — it is all they need.</p>
          <p><span className="pf-code">{guestCode ?? '––––'}</span></p>
          <a className="pf-btn pf-btn-sm" href={siteLink('/admin')} style={{ marginTop: 12 }}>Manage your site</a>
        </div>
      </div>

      <section className="pf-card studio-setup-card" id="site-setup" style={{ marginTop: 24 }}>
        <div className="pf-spread">
          <div>
            <h2 className="pf-card-title" style={{ fontSize: 19 }}>Set up your wedding site</h2>
            <p className="pf-card-sub" style={{ marginBottom: 0 }}>
              {managedByOrganizer
                ? permissions === null
                  ? 'Your organiser has given you full access to this site — change anything you like.'
                  : permissions.length
                    ? `Your organiser has opened up: ${permissions.join(', ')}.`
                    : 'Your organiser looks after the content. You can see everything and share your guest code.'
                : 'Your account has its own private workspace. Add your details once, then share your guest code and site link.'}
            </p>
            {/* Setup used to ask for a password again on the way in — the same
                one used here. It no longer does, so the note that explained
                which password to type now explains the code instead. */}
            <p className="pf-hint" style={{ marginTop: 8, marginBottom: 0 }}>
              You are signed in, so setup opens straight away. The four-digit code is for your
              guests — you never need it yourself.
            </p>
          </div>
          <a className="pf-btn pf-btn-primary" href={siteLink('/admin')}>Open site setup</a>
        </div>
        <ol className="pf-setup-list">
          <li>Add your names, date, venue and cover image.</li>
          <li>Add the itinerary, family, gallery and payment details you want guests to see.</li>
          <li>Share the guest code and the website/memories links with your guests.</li>
        </ol>
      </section>

      {tenant && <CustomerDataPanel tenantId={tenant.id} />}

      {managedByOrganizer ? (
        <div className="pf-card" style={{ marginTop: 24 }}>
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
            {entitlement?.status === 'active' && (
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

      {!managedByOrganizer && (
        <>
      <h2 className="pf-section-title">Payments</h2>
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
                  <td>{new Date(payment.createdAt).toLocaleDateString()}</td>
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

      <ChangePassword />
      </div>
    </PlatformShell>
  );
}

function ChangePassword() {
  const [currentPassword, setCurrent] = useState('');
  const [newPassword, setNext] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setMessage('');
    setError('');
    setBusy(true);
    try {
      await platformApi.changePassword({ currentPassword, newPassword });
      setMessage('Password changed. Other devices have been signed out.');
      setCurrent('');
      setNext('');
    } catch (changeError) {
      setError(changeError instanceof Error ? changeError.message : 'Could not change your password');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h2 className="pf-section-title" id="account">Account settings</h2>
      <form className="pf-card pf-form" onSubmit={submit} style={{ maxWidth: 460 }}>
        <h3 className="pf-card-title">Change password</h3>
        <p className="pf-card-sub">
          This is also the password you use on your own wedding dashboard.
        </p>
        <div className="pf-field">
          <label className="pf-label" htmlFor="currentPassword">Current password</label>
          <input id="currentPassword" type="password" className="pf-input" value={currentPassword} onChange={(e) => setCurrent(e.target.value)} required autoComplete="current-password" />
        </div>
        <div className="pf-field">
          <label className="pf-label" htmlFor="newPassword">New password</label>
          <input id="newPassword" type="password" className="pf-input" value={newPassword} onChange={(e) => setNext(e.target.value)} required minLength={8} autoComplete="new-password" />
        </div>
        {error && <p className="pf-error">{error}</p>}
        {message && <p className="pf-ok">{message}</p>}
        <button className="pf-btn" disabled={busy}>{busy ? 'Saving…' : 'Change password'}</button>
      </form>
    </>
  );
}
