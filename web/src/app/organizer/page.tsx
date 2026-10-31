'use client';

import Link from 'next/link';
import { PlanningWorkspace } from '@/components/platform/PlanningWorkspace';
import { isWeddingSetupComplete } from '@/lib/wedding-setup';
import { weddingCalendarDate } from '@/lib/wedding-date';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, CheckCircle2, CircleDashed, ChevronRight, ClipboardList, Clock3, Timer } from 'lucide-react';
import { PlatformShell } from '@/components/platform/PlatformShell';
import { platformApi, type PartnerSummary, type Wedding } from '@/lib/platform-api';
import { isOrganizer, readPlatformToken, readPlatformUser, type PlatformOrganization, type PlatformUser } from '@/lib/platform-session';

type Filter = 'upcoming' | 'needs-setup' | 'completed' | 'past' | 'all';

const FILTERS: Array<{ key: Filter; label: string }> = [
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'needs-setup', label: 'Website setup pending' },
  { key: 'completed', label: 'Website setup complete' },
  { key: 'past', label: 'Past' },
  { key: 'all', label: 'All' },
];

const DAY = 86_400_000;
/** Midnight today, so "upcoming" does not flip at lunchtime. */
function startOfToday(): number {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
}

function dateOf(wedding: Wedding): number | null {
  if (!wedding.weddingDate) return null;
  const time = weddingCalendarDate(wedding.weddingDate).getTime();
  return Number.isNaN(time) ? null : time;
}

/** `In 12 days`, `In 6 weeks`, or just the year once it is far enough out. */
function relativeTime(time: number | null): string {
  if (time === null) return 'Date not set';
  const days = Math.round((time - startOfToday()) / DAY);
  if (days < 0) return `${new Date(time).getFullYear()}`;
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days < 14) return `In ${days} days`;
  if (days < 60) return `In ${Math.round(days / 7)} weeks`;
  if (days < 365) return `In ${Math.round(days / 30)} months`;
  return `${new Date(time).getFullYear()}`;
}

/** Days left on a trial, or null when the plan is not a trial. */
function trialDaysLeft(wedding: Wedding): number | null {
  const plan = wedding.plan;
  if (!plan?.isTrial || !plan.expiresAt) return null;
  return Math.max(0, Math.ceil((new Date(plan.expiresAt).getTime() - Date.now()) / DAY));
}

/**
 * One pill per wedding, chosen from what the API actually reports.
 *
 * There is deliberately no "Not shared yet": nothing in the product records
 * whether a couple has handed their link out, and inventing it from an
 * unrelated field would put a claim on screen we cannot stand behind.
 */
function statusOf(wedding: Wedding): { label: string; tone: string; detail?: string } {
  if (wedding.status === 'suspended') return { label: 'Archived', tone: '' };
  const plan = wedding.plan;
  if (!plan) return { label: 'No package', tone: '' };
  if (plan.status === 'expired') return { label: 'Expired', tone: 'is-urgent' };
  const trial = trialDaysLeft(wedding);
  if (trial !== null) {
    return {
      label: trial > 0 ? 'Free trial' : 'Trial ended',
      detail: trial > 0 ? `${trial} ${trial === 1 ? 'day' : 'days'} left` : 'Choose a package',
      tone: trial > 0 ? 'is-trial' : 'is-urgent',
    };
  }
  if (plan.status === 'cancelled') return { label: 'Cancelled', tone: '' };
  return { label: 'Live', tone: 'is-live' };
}

/** The couple's names with the ampersand set apart, when there are two. */
function CoupleNames({ name }: { name: string }) {
  const parts = name.split(/\s*(?:&|\+|\band\b)\s*/i).filter(Boolean);
  if (parts.length !== 2) return <>{name}</>;
  return (
    <>
      {parts[0]}
      <span className="ow-amp">&amp;</span>
      {parts[1]}
    </>
  );
}

/**
 * The organiser's home: every wedding they run, what still needs doing, and
 * the one form that adds another.
 */
export default function OrganizerPage() {
  const router = useRouter();
  const [user, setUser] = useState<PlatformUser | null>(null);
  const canCreate = user?.role === 'organizer_owner';
  const [organization, setOrganization] = useState<PlatformOrganization | null>(null);
  const [partner, setPartner] = useState<PartnerSummary | null>(null);
  const [weddings, setWeddings] = useState<Wedding[]>([]);
  const [filter, setFilter] = useState<Filter>('upcoming');
  const [query, setQuery] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setUser(readPlatformUser());
    const [org, list, credits] = await Promise.all([platformApi.organization(), platformApi.weddings(), platformApi.partnerSummary()]);
    setPartner(credits);
    setOrganization(org);
    setWeddings(list);
  }, []);

  useEffect(() => {
    if (!readPlatformToken()) {
      router.replace('/login?next=%2Forganizer');
      return;
    }
    // The API enforces this too; this only avoids rendering a console that
    // would answer 403 to every request in it.
    if (!isOrganizer(readPlatformUser())) {
      router.replace('/dashboard');
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
      .catch((loadError) => setError(loadError instanceof Error ? loadError.message : 'Could not load your weddings'))
      .finally(() => setLoading(false));
  }, [load, router]);

  /** Soonest upcoming first; anything without a date sorts to the end. */
  const sorted = useMemo(() => {
    const today = startOfToday();
    return [...weddings].sort((a, b) => {
      const aTime = dateOf(a);
      const bTime = dateOf(b);
      if (aTime === null && bTime === null) return a.name.localeCompare(b.name);
      if (aTime === null) return 1;
      if (bTime === null) return -1;
      const aPast = aTime < today;
      const bPast = bTime < today;
      // Past weddings sit after upcoming ones, most recent of them first.
      if (aPast !== bPast) return aPast ? 1 : -1;
      return aPast ? bTime - aTime : aTime - bTime;
    });
  }, [weddings]);

  /** The single soonest upcoming wedding, which the design marks in gold. */
  const soonestId = useMemo(() => {
    const today = startOfToday();
    return sorted.find((wedding) => {
      const time = dateOf(wedding);
      return wedding.status !== 'suspended' && time !== null && time >= today;
    })?.id ?? null;
  }, [sorted]);

  const stats = useMemo(() => {
    const today = startOfToday();
    const live = weddings.filter((wedding) => wedding.status !== 'suspended');
    const upcoming = live.filter((wedding) => (dateOf(wedding) ?? -1) >= today);
    const nextTime = upcoming.map(dateOf).filter((t): t is number => t !== null).sort((a, b) => a - b)[0];
    return {
      upcoming: upcoming.length,
      needSetup: live.filter((wedding) => wedding.setup && wedding.setup.ready < wedding.setup.total).length,
      trialSoon: live.filter((wedding) => {
        const days = trialDaysLeft(wedding);
        return days !== null && days <= 7;
      }).length,
      nextIn: nextTime === undefined ? '—' : `${Math.max(0, Math.round((nextTime - today) / DAY))} days`,
    };
  }, [weddings]);

  const visible = useMemo(() => {
    const today = startOfToday();
    const term = query.trim().toLowerCase();
    return sorted.filter((wedding) => {
      if (term && !wedding.name.toLowerCase().includes(term) && !(wedding.guestCode ?? '').includes(term)) {
        return false;
      }
      // Archived weddings stay out of the working lists and appear, dimmed,
      // only under "All" — so nothing is ever lost, and nothing clutters.
      const archived = wedding.status === 'suspended';
      const time = dateOf(wedding);
      switch (filter) {
        case 'upcoming': return !archived && time !== null && time >= today;
        case 'needs-setup': return !archived && !!wedding.setup && !isWeddingSetupComplete(wedding.setup);
        case 'completed': return !archived && isWeddingSetupComplete(wedding.setup);
        case 'past': return !archived && time !== null && time < today;
        case 'all': return true;
      }
    });
  }, [sorted, filter, query]);

  if (loading) return <PlatformShell><p className="pf-empty">Loading your weddings…</p></PlatformShell>;

  const needSetupSentence = stats.needSetup > 0
    ? ` ${stats.needSetup} still ${stats.needSetup === 1 ? 'needs' : 'need'} setup.`
    : ' Every site has its details in place.';

  return (
    <PlatformShell>
      <div className="ow">
        <header className="ow-head">
          <div>
            <p className="ow-eyebrow">{canCreate ? 'Organizer' : 'Team workspace'}</p>
            <h1 className="ow-title">Workspace overview</h1>
            <p className="ow-summary">
              {weddings.length === 0
                ? `${organization?.name ?? 'Your business'} has no weddings yet.`
                : `${weddings.length} ${weddings.length === 1 ? 'wedding' : 'weddings'}.${needSetupSentence}`}
            </p>
          </div>
          <div className="ow-head-actions" style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            {/* Managing the team is the owner's job; the API returns 403 for staff. */}
            {canCreate && (
              <Link href="/organizer/team" className="ow-btn ow-btn-quiet">Team</Link>
            )}
            {canCreate && <button type="button" className="ow-btn" disabled={!partner?.canCreateWedding} onClick={() => setShowForm((open) => !open)}>
              {showForm ? 'Close' : '+ New wedding'}
            </button>}
          </div>
        </header>

        <PlanningWorkspace mode="overview"/>
        {error && <p className="ow-error">{error}</p>}

        {partner && <section className="ow-partner" aria-label="Wedding Planner Partner Programme">
          <div><p className="ow-eyebrow">Wedding Planner Partner Programme</p>
            <h2 className="ow-h">{partner.balance} wedding {partner.balance === 1 ? 'credit' : 'credits'} available</h2>
            <p>Start with 5 weddings on us. Each new paying couple earns you 1 additional credit. One credit creates one wedding.</p>
            <p>{partner.referrals} paying {partner.referrals === 1 ? 'couple' : 'couples'} referred · {partner.creditsUsed} credits used</p>
          </div>
          {!partner.canCreateWedding && <p role="status">You have no credits available. Invite couples from your existing weddings to choose a paid package and earn another credit. Your existing weddings remain accessible.</p>}
          <details><summary>Credit history</summary>
            <div className="ow-credit-table"><table><thead><tr><th>Date</th><th>Activity</th><th>Credits</th></tr></thead>
              <tbody>{partner.history.map(entry => <tr key={entry.id}><td>{new Date(entry.createdAt).toLocaleDateString()}</td><td>{{ initial: 'Welcome credits', wedding: 'Wedding created', referral: 'Paying couple referral', refund: 'Referral refund' }[entry.reason]}</td><td>{entry.amount > 0 ? '+' : ''}{entry.amount}</td></tr>)}</tbody>
            </table></div>
          </details>
        </section>}



        {canCreate && partner?.canCreateWedding && showForm && (
          <NewWeddingForm
            onCreated={(wedding) => {
              setShowForm(false);
              router.push(`/organizer/weddings/${wedding.id}`);
            }}
          />
        )}

        {weddings.length === 0 ? (
          !showForm && (
            <div className="ow-empty">
              <h2 className="ow-h">{canCreate ? 'Add your first wedding' : 'No weddings yet'}</h2>
              {canCreate ? <><p>Use one wedding credit to create a private site. Invite the couple to explore their 2-day trial and choose a package. No automatic charge.</p><button type="button" className="ow-btn" disabled={!partner?.canCreateWedding} onClick={() => setShowForm(true)}>+ New wedding</button></> : <p>Weddings created for your team will appear here.</p>}
            </div>
          )
        ) : (
          <>
            <div className="ow-stats" aria-label="Wedding overview">
              <article className="ow-stat ow-stat-upcoming">
                <span className="ow-stat-icon"><CalendarDays size={22} strokeWidth={1.7} aria-hidden="true" /></span>
                <div className="ow-stat-main"><p className="ow-stat-value">{stats.upcoming}</p><h2 className="ow-stat-label">Upcoming weddings</h2></div>
                <p className="ow-stat-caption">Your wedding calendar</p>
              </article>
              <article className="ow-stat ow-stat-pending">
                <span className="ow-stat-icon"><ClipboardList size={22} strokeWidth={1.7} aria-hidden="true" /></span>
                <div className="ow-stat-main"><p className="ow-stat-value">{stats.needSetup}</p><h2 className="ow-stat-label">Website setup pending</h2></div>
                <p className="ow-stat-caption">Wedding details to finish</p>
              </article>
              <article className="ow-stat ow-stat-trial">
                <span className="ow-stat-icon"><Timer size={22} strokeWidth={1.7} aria-hidden="true" /></span>
                <div className="ow-stat-main"><p className="ow-stat-value">{stats.trialSoon}</p><h2 className="ow-stat-label">Trials ending soon</h2></div>
                <p className="ow-stat-caption">{stats.trialSoon ? 'Within the next 7 days' : 'No trials ending this week'}</p>
              </article>
              <article className="ow-stat ow-stat-next">
                <span className="ow-stat-icon"><Clock3 size={22} strokeWidth={1.7} aria-hidden="true" /></span>
                <div className="ow-stat-main">
                  <p className="ow-stat-value">
                    {stats.nextIn.includes(' ') ? (
                      <>
                        <span className="ow-stat-num">{stats.nextIn.split(' ')[0]}</span>
                        <span className="ow-stat-unit"> {stats.nextIn.split(' ')[1]}</span>
                      </>
                    ) : (
                      stats.nextIn
                    )}
                  </p>
                  <h2 className="ow-stat-label">Next wedding</h2>
                </div>
                <p className="ow-stat-caption">{soonestId ? 'Until the next celebration' : 'No upcoming date'}</p>
              </article>
            </div>

            <div className="ow-toolbar">
              <div className="ow-segment" role="group" aria-label="Filter weddings">
                {FILTERS.map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    aria-pressed={filter === option.key}
                    onClick={() => setFilter(option.key)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <input
                className="ow-input ow-search"
                type="search"
                placeholder="Search by couple or guest code"
                aria-label="Search weddings by couple name or guest code"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>

            <div className="ow-cols" aria-hidden="true">
              <span>Date</span><span>Couple</span><span>Setup</span><span>Status</span><span />
            </div>

            {visible.length === 0 ? (
              <p className="pf-empty">No weddings match that.</p>
            ) : (
              <div className="ow-rows">
                {visible.map((wedding) => (
                  <WeddingRow key={wedding.id} wedding={wedding} isSoonest={wedding.id === soonestId} />
                ))}
              </div>
            )}

            {canCreate && <button type="button" className="ow-addtile" onClick={() => setShowForm(true)}>
              + Add another wedding
            </button>}
          </>
        )}
      </div>
    </PlatformShell>
  );
}

/** One wedding: a whole row that behaves like the link it is. */
function WeddingRow({ wedding, isSoonest }: { wedding: Wedding; isSoonest: boolean }) {
  const time = dateOf(wedding);
  const date = time === null ? null : new Date(time);
  const status = statusOf(wedding);
  const setup = wedding.setup;
  const done = isWeddingSetupComplete(setup);

  return (
    <Link
      href={`/organizer/weddings/${wedding.id}`}
      className={`ow-row${wedding.status === 'suspended' ? ' is-archived' : ''}`}
    >
      <span className={`ow-datechip${isSoonest ? ' soon' : ''}`}>
        <b>{date ? date.getDate() : '–'}</b>
        <span>{date ? date.toLocaleDateString('en-GB', { month: 'short' }) : '—'}</span>
      </span>

      <span>
        <span className="ow-couple"><CoupleNames name={wedding.name} /></span>
        <span className="ow-meta">
          <span className={isSoonest ? 'is-soon' : undefined}>{relativeTime(time)}</span>
          {date && <span>{date.getFullYear()}</span>}
          {wedding.guestCode && <span className="ow-minipill">{wedding.guestCode}</span>}
        </span>
      </span>

      {/* A wedding with no setup reading at all shows nothing rather than a
          bar stuck at zero, which would read as "nothing done". */}
      {setup ? (
        <span className="ow-setup">
          <span className={`ow-setup-label${done ? ' is-complete' : ''}`}>{done ? <CheckCircle2 size={13}/> : <CircleDashed size={13}/>}<strong>{done ? 'Setup complete' : 'Pending setup'}</strong></span>
          <span className="ow-setup-progress"><span className="ow-setup-track"><span className={`ow-setup-fill${done ? ' is-done' : ''}`} style={{ width: `${setup.total ? setup.ready / setup.total * 100 : 0}%` }} /></span><span className="ow-setup-count">{setup.ready}/{setup.total}</span></span>
        </span>
      ) : <span className="ow-setup-label">Setup not available</span>}

      <span><span className={`ow-status ${status.tone}`}>{status.detail ? <span className="ow-status-clock"><Clock3 size={17} strokeWidth={1.8} aria-hidden="true" /></span> : <span className="ow-status-dot" aria-hidden="true" />}<span className="ow-status-copy"><strong>{status.label}</strong>{status.detail && <small>{status.detail}</small>}</span></span></span>
      <ChevronRight size={17} className="ow-chev" aria-hidden="true" />
    </Link>
  );
}

/**
 * Only the couple's names are required. Everything else is filled in later in
 * the wedding's own dashboard — asking an organiser for a venue address before
 * they can create the site would stall them at the one screen they cannot skip.
 */
function NewWeddingForm({ onCreated }: { onCreated: (wedding: Wedding) => void }) {
  const [brideName, setBride] = useState('');
  const [groomName, setGroom] = useState('');
  const [weddingDate, setDate] = useState('');
  const [venueName, setVenue] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (readPlatformUser()?.role !== 'organizer_owner') return;
    setError('');
    setBusy(true);
    try {
      onCreated(
        await platformApi.createWedding({
          brideName,
          groomName,
          weddingDate: weddingDate || undefined,
          venueName: venueName.trim() || undefined,
          clientEmail: clientEmail.trim() || undefined,
        }),
      );
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Could not create this wedding');
      setBusy(false);
    }
  }

  return (
    <form className="ow-card" onSubmit={submit} style={{ marginBottom: 22 }}>
      <h2 className="ow-h">New wedding</h2>
      <p className="ow-sub">
        This creates a private site for the couple with a 2-day trial. You choose its package on
        the next screen.
      </p>
      <div className="ow-fields" style={{ marginTop: 18 }}>
        <div className="ow-field">
          <label className="ow-label" htmlFor="brideName">Bride</label>
          <input id="brideName" className="ow-input" value={brideName} onChange={(e) => setBride(e.target.value)} required />
        </div>
        <div className="ow-field">
          <label className="ow-label" htmlFor="groomName">Groom</label>
          <input id="groomName" className="ow-input" value={groomName} onChange={(e) => setGroom(e.target.value)} required />
        </div>
        <div className="ow-field">
          <label className="ow-label" htmlFor="newWeddingDate">Wedding date</label>
          <input id="newWeddingDate" type="date" className="ow-input" value={weddingDate} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="ow-field">
          <label className="ow-label" htmlFor="venueName">Venue</label>
          <input id="venueName" className="ow-input" value={venueName} onChange={(e) => setVenue(e.target.value)} placeholder="Optional" />
        </div>
        <div className="ow-field" style={{ gridColumn: 'span 2' }}>
          <label className="ow-label" htmlFor="newClientEmail">Client email</label>
          <input id="newClientEmail" type="email" className="ow-input" value={clientEmail} onChange={(e) => setClientEmail(e.target.value)} placeholder="Optional — you can invite them later" />
        </div>
      </div>
      {error && <p className="ow-error">{error}</p>}
      <div className="ow-formfoot">
        <p className="ow-help">Used to invite the couple to their own login once the site is ready.</p>
        <button className="ow-btn" disabled={busy}>{busy ? 'Creating the site…' : 'Create wedding'}</button>
      </div>
    </form>
  );
}
