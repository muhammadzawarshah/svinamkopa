'use client';

import { useEffect, useState } from 'react';
import { formatDate } from '@/lib/format-date';
import { useRouter, useSearchParams } from 'next/navigation';
import { PlatformShell } from './PlatformShell';
import { OrganizerPackageCards, type OrganizerCycle } from './OrganizerPackageCards';
import { platformApi, type DashboardAccess, type OrganizerPackage, type OrganizerCreditPurchase, type OrganizerSubscription, type PartnerSummary } from '@/lib/platform-api';
import { readPlatformToken } from '@/lib/platform-session';
import { formatMoney } from '@/lib/money';

const REASONS: Record<PartnerSummary['history'][number]['reason'], string> = {
  initial: 'Welcome credits', wedding: 'Wedding created', referral: 'Couple referral', refund: 'Referral refund',
  purchase: 'Credit package purchased', purchase_refund: 'Credit package refunded', admin_adjustment: 'Admin adjustment',
  subscription: 'Monthly plan credits', subscription_refund: 'Monthly payment refunded',
};
const date = (value: string | null) => value ? formatDate(value) : '—';

export function OrganizerCreditsApp() {
  const router = useRouter();
  const params = useSearchParams();
  const returnId = params.get('subscription') ?? params.get('purchase');
  const [packages, setPackages] = useState<OrganizerPackage[]>([]);
  const [summary, setSummary] = useState<PartnerSummary | null>(null);
  const [plan, setPlan] = useState<OrganizerSubscription | null>(null);
  const [purchases, setPurchases] = useState<OrganizerCreditPurchase[]>([]);
  const [available, setAvailable] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [owner, setOwner] = useState(false);
  const [trialAccess, setTrialAccess] = useState<DashboardAccess | null>(null);

  useEffect(() => {
    if (!readPlatformToken()) { router.replace('/login?next=%2Forganizer%2Fcredits'); return; }
    let active = true;
    async function load() {
      try {
        const me = await platformApi.me();
        if (me.user.role !== 'organizer_owner') throw new Error('Only organizer account owners can manage the monthly plan.');
        if (active) { setOwner(true); setTrialAccess(me.dashboardAccess ?? null); }
        if (returnId) {
          const result = await platformApi.confirmOrganizerCredits(returnId);
          if (active) setNotice(result.status === 'paid' ? 'Payment confirmed. Your monthly plan is active and this month’s credits are ready.' : result.status === 'pending' ? 'Payment is still pending. Check again after it has completed.' : `Payment ${result.status}.`);
        }
        const [packs, balance, subscription, orders, providers] = await Promise.all([platformApi.organizerPackages(), platformApi.partnerSummary(), platformApi.organizerSubscription(), platformApi.organizerCreditPurchases(), platformApi.paymentProviders()]);
        if (active) { setPackages(packs); setSummary(balance); setPlan(subscription); setPurchases(orders.filter(order => order.kind === 'one_off')); setAvailable(providers.stripe); }
      } catch (err) { if (active) setError(err instanceof Error ? err.message : 'Could not load your plan'); }
      finally { if (active) setLoading(false); }
    }
    void load();
    return () => { active = false; };
  }, [router, returnId]);

  async function subscribe(pack: OrganizerPackage, cycle: OrganizerCycle) {
    setBusy(pack.id); setError('');
    try { const checkout = await platformApi.buyOrganizerCredits(pack.id, cycle); window.location.assign(checkout.redirectUrl); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not open checkout'); setBusy(null); }
  }
  async function toggleRenewal(resume: boolean) {
    if (!resume && !window.confirm('Stop renewing your monthly plan? It stays active until the end of the paid month, and your credits remain usable.')) return;
    setBusy('renewal'); setError(''); setNotice('');
    try {
      setPlan(resume ? await platformApi.resumeOrganizerSubscription() : await platformApi.cancelOrganizerSubscription());
      setNotice(resume ? 'Your plan will keep renewing every month.' : 'Your plan will not renew. It stays active until the end of this month.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not change your plan'); }
    finally { setBusy(null); }
  }

  const current = plan?.current && plan.current.status !== 'cancelled' ? plan.current : null;
  const discount = plan?.discount;

  return <PlatformShell><div>
    <header className="oc-page-head"><h1 className="pf-title">Monthly plan &amp; credits</h1><p className="pf-hint">{summary?.unlimited
      ? 'Your plan includes unlimited weddings: creating a wedding uses no credits. Every couple who buys a package moves you closer to a bigger discount.'
      : 'Your plan adds wedding credits every month. One wedding uses 1 credit, and every couple who buys a package moves you closer to a bigger discount.'}</p></header>
    {error && <p className="pf-error" role="alert">{error}</p>}
    {notice && <p className="pf-hint" role="status">{notice}</p>}
    {params.get('cancelled') === '1' && <p className="pf-hint" role="status">Checkout cancelled. Nothing was charged.</p>}
    {loading ? <p className="pf-empty">Loading your plan...</p> : owner && <>
      <div className="oc-overview">
        <div className="pf-card oc-stat">
          <span className="oc-stat-label">Current plan</span>
          {current ? <>
            <strong>{current.packageName}</strong>
            <span className="pf-hint">{formatMoney(current.amount, current.currency)} / {current.cycle === 'yearly' ? 'year' : 'month'} · {current.unlimited ? 'Unlimited weddings' : current.cycle === 'yearly' ? `${current.credits * 12} weddings per year` : `${current.credits} weddings per month`}</span>
            <span className={`pf-tag ${current.status === 'past_due' ? 'pf-tag-bad' : current.cancelAtPeriodEnd ? '' : 'pf-tag-good'}`}>
              {current.status === 'past_due' ? 'Payment failed — update your card' : current.cancelAtPeriodEnd ? `Ends ${date(current.currentPeriodEnd)}` : `Renews ${date(current.currentPeriodEnd)}`}
            </span>
            <div className="pf-row">
              {current.cancelAtPeriodEnd
                ? <button type="button" className="pf-btn pf-btn-sm pf-btn-primary" disabled={busy !== null} onClick={() => void toggleRenewal(true)}>{busy === 'renewal' ? 'Saving…' : 'Keep renewing'}</button>
                : <button type="button" className="pf-btn pf-btn-sm" disabled={busy !== null} onClick={() => void toggleRenewal(false)}>{busy === 'renewal' ? 'Saving…' : 'Cancel renewal'}</button>}
            </div>
          </> : trialAccess?.locked ? <>
            <strong>Free trial ended</strong>
            <span className="pf-hint">{`Your ${trialAccess.trialDays}-day free trial has ended. Choose a package below to unlock your dashboard.`}</span>
            <span className="pf-tag pf-tag-bad">Package required</span>
          </> : trialAccess?.isTrial ? <>
            <strong>{`${trialAccess.trialDays}-day free trial`}</strong>
            <span className="pf-hint">{(() => {
              const days = trialAccess.daysRemaining ?? trialAccess.trialDays;
              const left = `${days} ${days === 1 ? 'day' : 'days'} left`;
              return trialAccess.expiresAt ? `${left} · ends ${date(trialAccess.expiresAt)}` : left;
            })()}</span>
            <span className="pf-hint">Choose a package below to continue after your trial.</span>
            <span className="pf-tag pf-tag-accent">Trial active</span>
          </> : <><strong>Free</strong><span className="pf-hint">Your account includes 2 free weddings. Choose a monthly plan below for more weddings every month.</span></>}
        </div>
        {summary && <div className="pf-card oc-stat">
          <span className="oc-stat-label">{summary.unlimited ? 'Weddings' : 'Available credits'}</span>
          {summary.unlimited
            ? <><strong>Unlimited</strong><span className="pf-hint">{`${summary.weddings ?? 0} weddings created · no credits needed`}</span></>
            : <><strong>{summary.balance}</strong><span className="pf-hint">{`${summary.creditsUsed} used · ${summary.referrals} referral credits`}</span></>}
        </div>}
        {!!plan?.referral?.percent && <div className="pf-card oc-stat">
          <span className="oc-stat-label">Referral share</span>
          <strong>{formatMoney(plan.referral.pending, plan.referral.currency)}</strong>
          <span className="pf-hint">{`${plan.referral.percent}% of what your couples paid this month. It comes off your next monthly fee.`}</span>
          {plan.referral.earned > 0 && <span className="pf-hint">{`Earned so far: ${formatMoney(plan.referral.earned, plan.referral.currency)}`}</span>}
        </div>}
        {discount && <div className="pf-card oc-stat">
          <span className="oc-stat-label">Partner discount</span>
          <strong>{discount.percent > 0 ? `${discount.percent}% off` : 'None yet'}</strong>
          <span className="pf-hint">{`${discount.paidWeddings} ${discount.paidWeddings === 1 ? 'couple has' : 'couples have'} subscribed`}</span>
          {discount.next && <>
            <div className="oc-progress" role="progressbar" aria-valuemin={0} aria-valuemax={discount.next.minPaidWeddings} aria-valuenow={discount.paidWeddings}>
              <span style={{ width: `${Math.min(100, (discount.paidWeddings / discount.next.minPaidWeddings) * 100)}%` }} />
            </div>
            <span className="pf-hint">{`${discount.next.remaining} more to unlock ${discount.next.discountPercent}% off your monthly fee`}</span>
          </>}
        </div>}
      </div>

      {!available && <p className="pf-hint">Monthly plans are not available yet. Please contact support.</p>}
      <h2 className="pf-card-title oc-section">{current ? 'Plans' : 'Choose a monthly plan'}</h2>
      <OrganizerPackageCards packages={packages} choose={subscribe} busy={busy} paymentsAvailable={available}
        currentPackageId={current?.packageId ?? null} locked={!!current} discountPercent={discount?.percent ?? 0} onFreePlan={!current} initialCycle={params.get('cycle') === 'yearly' ? 'yearly' : 'monthly'} />
      {!packages.length && <p className="pf-empty">No organizer plans are available yet.</p>}

      {!!plan?.invoices.length && <section className="oc-section"><h2 className="pf-card-title">Monthly payments</h2><div className="pf-card oc-history"><table><thead><tr><th>Date</th><th>Credits</th><th>Paid</th><th>Discount</th><th>Referral share</th><th>Covers until</th><th>Status</th></tr></thead><tbody>
        {plan.invoices.map(inv => <tr key={inv.id}><td>{date(inv.createdAt)}</td><td>{inv.credits > 0 ? `+${inv.credits}` : 'Unlimited'}</td><td>{formatMoney(inv.amountPaid, inv.currency)}</td><td>{inv.discountPercent > 0 ? `${inv.discountPercent}%` : '—'}</td><td>{inv.referralCredit ? `−${formatMoney(inv.referralCredit, inv.currency)}` : '—'}</td><td>{date(inv.periodEnd)}</td><td>{inv.status}</td></tr>)}
      </tbody></table></div></section>}
      {purchases.length > 0 && <section className="oc-section"><h2 className="pf-card-title">Earlier one-off purchases</h2><div className="pf-card oc-history"><table><thead><tr><th>Date</th><th>Package</th><th>Credits</th><th>Amount</th><th>Status</th></tr></thead><tbody>{purchases.map(p => <tr key={p.id}><td>{date(p.createdAt)}</td><td>{p.packageName}</td><td>{p.credits}</td><td>{formatMoney(p.amount, p.currency)}</td><td>{p.status}</td></tr>)}</tbody></table></div></section>}
      {summary && !summary.unlimited && <section className="oc-section"><h2 className="pf-card-title">Credit history</h2><div className="pf-card oc-history"><table><thead><tr><th>Date</th><th>Activity</th><th>Credits</th></tr></thead><tbody>{summary.history.map(entry => <tr key={entry.id}><td>{date(entry.createdAt)}</td><td>{REASONS[entry.reason] ?? entry.reason}{entry.note && <small style={{ display: 'block' }}>{entry.note}</small>}</td><td>{entry.amount > 0 ? '+' : ''}{entry.amount}</td></tr>)}</tbody></table></div></section>}
    </>}
  </div></PlatformShell>;
}
