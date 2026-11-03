'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { PlatformShell } from './PlatformShell';
import { OrganizerPackageCards } from './OrganizerPackageCards';
import { platformApi, type OrganizerPackage, type OrganizerCreditPurchase, type PartnerSummary } from '@/lib/platform-api';
import { readPlatformToken } from '@/lib/platform-session';
import { formatMoney } from '@/lib/money';

const REASONS: Record<PartnerSummary['history'][number]['reason'], string> = {
  initial: 'Welcome credits', wedding: 'Wedding created', referral: 'Couple referral', refund: 'Referral refund',
  purchase: 'Credit package purchased', purchase_refund: 'Credit package refunded', admin_adjustment: 'Admin adjustment',
};
export function OrganizerCreditsApp() {
  const router = useRouter();
  const params = useSearchParams();
  const purchaseId = params.get('purchase');
  const [packages, setPackages] = useState<OrganizerPackage[]>([]);
  const [summary, setSummary] = useState<PartnerSummary | null>(null);
  const [purchases, setPurchases] = useState<OrganizerCreditPurchase[]>([]);
  const [available, setAvailable] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [owner, setOwner] = useState(false);

  useEffect(() => {
    if (!readPlatformToken()) { router.replace('/login?next=%2Forganizer%2Fcredits'); return; }
    let active = true;
    async function load() {
      try {
        const me = await platformApi.me();
        if (me.user.role !== 'organizer_owner') throw new Error('Only organizer account owners can manage credit packages.');
        if (active) setOwner(true);
        if (purchaseId) {
          const result = await platformApi.confirmOrganizerCredits(purchaseId);
          if (active) setNotice(result.status === 'paid' ? 'Payment confirmed. Your credits are ready.' : result.status === 'pending' ? 'Payment is still pending. Check again after it has completed.' : `Payment ${result.status}.`);
        }
        const [packs, balance, orders, providers] = await Promise.all([platformApi.organizerPackages(), platformApi.partnerSummary(), platformApi.organizerCreditPurchases(), platformApi.paymentProviders()]);
        if (active) { setPackages(packs); setSummary(balance); setPurchases(orders); setAvailable(providers.stripe); }
      } catch (err) { if (active) setError(err instanceof Error ? err.message : 'Could not load credit packages'); }
      finally { if (active) setLoading(false); }
    }
    void load();
    return () => { active = false; };
  }, [router, purchaseId]);

  async function buy(pack: OrganizerPackage) {
    setBusy(pack.id); setError('');
    try { const checkout = await platformApi.buyOrganizerCredits(pack.id); window.location.assign(checkout.redirectUrl); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not open checkout'); setBusy(null); }
  }
  return <PlatformShell><div>
    <header className="oc-page-head"><h1 className="pf-title">Credits &amp; packages</h1><p className="pf-hint">Start with 5 credits. One wedding uses 1 credit; its couple's first paid package earns 1 back.</p></header>
    {error && <p className="pf-error" role="alert">{error}</p>}
    {notice && <p className="pf-hint" role="status">{notice}</p>}
    {params.get('cancelled') === '1' && <p className="pf-hint" role="status">Checkout cancelled. No credits were added.</p>}
    {loading ? <p className="pf-empty">Loading credits...</p> : owner && <>
      {summary && <div className="pf-card oc-summary"><div><strong>{summary.balance}</strong> available credits</div><span className="pf-hint">{summary.creditsUsed} used &middot; {summary.referrals} referrals</span></div>}
      {!available && <p className="pf-hint">Credit purchases are not available yet. Please contact support.</p>}
      <OrganizerPackageCards packages={packages} choose={buy} busy={busy} paymentsAvailable={available} />
      {!packages.length && <p className="pf-empty">No organizer packages are available yet.</p>}
      {purchases.length > 0 && <section className="oc-section"><h2 className="pf-card-title">Credit purchases</h2><div className="pf-card oc-history"><table><thead><tr><th>Date</th><th>Package</th><th>Credits</th><th>Amount</th><th>Status</th></tr></thead><tbody>{purchases.map(p => <tr key={p.id}><td>{new Date(p.createdAt).toLocaleDateString()}</td><td>{p.packageName}</td><td>{p.credits}</td><td>{formatMoney(p.amount, p.currency)}</td><td>{p.status}</td></tr>)}</tbody></table></div></section>}
      {summary && <section className="oc-section"><h2 className="pf-card-title">Credit history</h2><div className="pf-card oc-history"><table><thead><tr><th>Date</th><th>Activity</th><th>Credits</th></tr></thead><tbody>{summary.history.map(entry => <tr key={entry.id}><td>{new Date(entry.createdAt).toLocaleDateString()}</td><td>{REASONS[entry.reason]}{entry.note && <small style={{ display: 'block' }}>{entry.note}</small>}</td><td>{entry.amount > 0 ? '+' : ''}{entry.amount}</td></tr>)}</tbody></table></div></section>}
    </>}
  </div></PlatformShell>;
}
