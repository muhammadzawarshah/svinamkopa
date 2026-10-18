'use client';

import Link from 'next/link';
import { weddingCalendarDate } from '@/lib/wedding-date';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy, ExternalLink, Pencil } from 'lucide-react';
import { SectionChecklist } from '@/components/platform/AccessPicker';
import { BillingCycleSwitch, PlanCards } from '@/components/platform/PlanCards';
import { CustomerDataPanel } from '@/components/platform/CustomerDataPanel';
import { PlatformShell } from '@/components/platform/PlatformShell';
import {
  platformApi,
  type AccessLevel,
  type BillingCycle,
  type Plan,
  type WeddingDetail,
} from '@/lib/platform-api';
import { readPlatformToken } from '@/lib/platform-session';

/** `Saturday · 25 June 2040` — never the bare `6/25/2040` a raw date gives. */
function formatWeddingDate(value: string | null): string {
  if (!value) return 'Date not set yet';
  const date = weddingCalendarDate(value);
  if (Number.isNaN(date.getTime())) return 'Date not set yet';
  const weekday = date.toLocaleDateString('en-GB', { weekday: 'long' });
  const rest = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  return `${weekday} · ${rest}`;
}

/** Where the couple stands right now, in one line. */
function planSummary(detail: WeddingDetail): string {
  const entitlement = detail.entitlement;
  if (!entitlement || entitlement.status === 'none') return 'No package yet';
  if (entitlement.status === 'expired') return 'Expired — this site is offline until it is renewed';
  if (entitlement.isTrial) {
    return `Free trial · ${entitlement.daysRemaining ?? 0} day${entitlement.daysRemaining === 1 ? '' : 's'} left`;
  }
  if (entitlement.status === 'cancelled') {
    return `Cancelled · active until ${entitlement.expiresAt ? new Date(entitlement.expiresAt).toLocaleDateString() : 'the end of the period'}`;
  }
  if (!entitlement.expiresAt) return 'Active · one-off payment, never expires';
  return `Active · renews ${new Date(entitlement.expiresAt).toLocaleDateString()}`;
}

/** The couple's names with the ampersand set apart, when there are two. */
function CoupleNames({ name }: { name: string }) {
  const parts = name.split(/\s*(?:&|\+|\band\b)\s*/i).filter(Boolean);
  if (parts.length !== 2) return <h1 className="ow-names">{name}</h1>;
  return (
    <h1 className="ow-names">
      {parts[0]}
      <span className="ow-amp">&amp;</span>
      {parts[1]}
    </h1>
  );
}

/**
 * Copy-to-clipboard with a 1.6s confirmation, keyed so several buttons can
 * share one hook. The Clipboard API is missing on insecure origins and in
 * some embedded browsers, so a failure has to be survivable rather than thrown.
 */
function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = useCallback(async (key: string, text: string) => {
    try {
      await navigator.clipboard?.writeText(text);
      setCopied(key);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(null), 1600);
    } catch {
      // No clipboard available — the value is on screen to copy by hand.
    }
  }, []);

  return { copied, copy };
}

/**
 * One wedding, everything the organiser does to it: how far the site has got,
 * who can sign in, the couple's own account, the package, and the links and
 * code they hand out.
 */
export function WeddingDetailApp({ weddingId }: { weddingId: string }) {
  const router = useRouter();
  const id = weddingId;

  const [detail, setDetail] = useState<WeddingDetail | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [cycle, setCycle] = useState<BillingCycle>('yearly');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  /**
   * The masthead doubles as the editor for the few details it shows. Without
   * it a wedding created without a date had no way to ever get one from this
   * console — `updateWedding` existed on the API and nothing called it.
   */
  const [editing, setEditing] = useState(false);
  const { copied, copy } = useCopy();

  /**
   * Absolute URLs are only knowable in the browser. Read at render rather than
   * stored in state: the server only ever renders the loading branch below, so
   * by the time a URL is shown we are certainly on the client and there is
   * nothing for hydration to disagree about.
   */
  const origin = typeof window === 'undefined' ? '' : window.location.origin;

  const load = useCallback(async () => {
    const [weddingDetail, allPlans] = await Promise.all([
      platformApi.wedding(id),
      platformApi.plans().catch(() => [] as Plan[]),
    ]);
    setDetail(weddingDetail);
    setPlans(allPlans);
  }, [id]);

  useEffect(() => {
    if (!readPlatformToken()) {
      router.replace(`/login?next=${encodeURIComponent(`/organizer/weddings/${id}`)}`);
      return;
    }
    // Fetch-on-mount. The rule wants state changes to come from a subscription
    // callback; there is nothing to subscribe to here, and every other screen
    // in this app loads the same way (see hooks/useAdminDashboard).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
      .catch((loadError) => setError(loadError instanceof Error ? loadError.message : 'Could not load this wedding'))
      .finally(() => setLoading(false));
  }, [id, load, router]);

  if (loading) return <PlatformShell><p className="pf-empty">Loading…</p></PlatformShell>;
  if (!detail) {
    return (
      <PlatformShell>
        <p className="pf-error" style={{ marginTop: 40 }}>{error || 'This wedding is not available.'}</p>
        <p><Link href="/organizer" className="pf-btn pf-btn-sm">Back to my weddings</Link></p>
      </PlatformShell>
    );
  }

  const wedding = detail.wedding;
  const sitePath = (path: string) => `${path}?tenant=${encodeURIComponent(wedding.slug)}`;
  const siteUrl = (path: string) => `${origin}${sitePath(path)}`;
  const hasMemories = detail.entitlement?.features?.includes('memories') ?? false;
  const setup = detail.setup;

  async function cancelPackage() {
    if (!window.confirm('Cancel this package? The site stays online until the end of the paid period.')) return;
    try {
      await platformApi.cancelSubscription(id);
      await load();
    } catch (cancelError) {
      setError(cancelError instanceof Error ? cancelError.message : 'Could not cancel');
    }
  }

  async function saveDetails(values: { name: string; weddingDate: string; clientEmail: string }) {
    setError('');
    try {
      await platformApi.updateWedding(id, {
        name: values.name.trim() || undefined,
        weddingDate: values.weddingDate || undefined,
        clientEmail: values.clientEmail.trim() || undefined,
      });
      setEditing(false);
      await load();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save those details');
    }
  }

  async function setStatus(archive: boolean) {
    const message = archive
      ? 'Archive this wedding? The site goes offline. Every photo and setting is kept.'
      : 'Bring this wedding back online?';
    if (!window.confirm(message)) return;
    try {
      await (archive ? platformApi.archiveWedding(id) : platformApi.restoreWedding(id));
      await load();
    } catch (statusError) {
      setError(statusError instanceof Error ? statusError.message : 'Could not change the status');
    }
  }

  return (
    <PlatformShell>
      <div className="ow">
        <Link href="/organizer" className="ow-back">← All weddings</Link>

        <header className="ow-masthead">
          <div className="ow-masthead-top">
            <p className="ow-eyebrow ow-date">{formatWeddingDate(wedding.weddingDate)}</p>
            <div className="ow-masthead-actions">
              <span className="ow-pill">
                {planSummary(detail)}
                <a href="#packages">See packages</a>
              </span>
              <button
                type="button"
                className="ow-iconbtn"
                aria-label={editing ? 'Stop editing the wedding details' : 'Edit the wedding details'}
                aria-expanded={editing}
                onClick={() => setEditing((open) => !open)}
              >
                <Pencil size={15} />
              </button>
            </div>
          </div>

          <CoupleNames name={wedding.name} />

          {editing && (
            <DetailsEditor
              wedding={wedding}
              onCancel={() => setEditing(false)}
              onSave={saveDetails}
            />
          )}

          {setup && (
            <>
              <hr className="ow-rule" />
              <div
                className="ow-progress-track"
                role="progressbar"
                aria-valuenow={setup.ready}
                aria-valuemin={0}
                aria-valuemax={setup.total}
                aria-label="Wedding site setup progress"
              >
                <div className="ow-progress-fill" style={{ width: `${(setup.ready / setup.total) * 100}%` }} />
              </div>
              <p className="ow-progress-text">
                <strong>{setup.ready} of {setup.total} sections ready.</strong>{' '}
                {setup.ready === setup.total
                  ? 'Everything guests need is in place.'
                  : `Still to add: ${setup.sections.filter((s) => !s.ready).map((s) => s.label).join(', ')}.`}
              </p>
            </>
          )}
        </header>
        <CustomerDataPanel tenantId={id} />

        {error && <p className="ow-error">{error}</p>}

        <div className="ow-grid">
          <div className="ow-col">
            <section className="ow-card">
              <h2 className="ow-h">Set up the site</h2>
              <p className="ow-sub">
                Opens with the account you are already signed in as — no second password.
              </p>
              <p style={{ margin: '18px 0 0' }}>
                <a className="ow-btn" href={sitePath('/admin')}>
                  Open site setup <span className="ow-arrow" aria-hidden="true">→</span>
                </a>
              </p>

              {setup && (
                <>
                  <hr className="ow-dashed" />
                  <div className="ow-chips">
                    {setup.sections.map((section) => (
                      <span key={section.key} className={`ow-chip${section.ready ? ' is-ready' : ''}`}>
                        <span className="ow-dot" aria-hidden="true" />
                        {section.label}
                      </span>
                    ))}
                  </div>
                </>
              )}
            </section>

            <section className="ow-card">
              <h2 className="ow-h">Who can sign in</h2>
              <div className="ow-tablewrap"><table className="ow-table">
                <thead>
                  <tr><th>Who</th><th>What they open</th><th>How they get in</th></tr>
                </thead>
                <tbody>
                  <tr>
                    <td><span className="ow-cell-main">You</span><span className="ow-cell-sub">Every wedding you run</span></td>
                    <td><span className="ow-cell-main">Site setup</span><span className="ow-cell-sub">Everything, including logins</span></td>
                    <td><span className="ow-cell-main">Your account password</span><span className="ow-cell-sub">The same one you use here</span></td>
                  </tr>
                  <tr>
                    <td><span className="ow-cell-main">The couple</span><span className="ow-cell-sub">This wedding only</span></td>
                    <td><span className="ow-cell-main">Whatever you grant</span><span className="ow-cell-sub">Set it below</span></td>
                    <td><span className="ow-cell-main">A password they choose</span><span className="ow-cell-sub">Set when they accept your invite</span></td>
                  </tr>
                  <tr>
                    <td><span className="ow-cell-main">Your guests</span><span className="ow-cell-sub">Website and memories</span></td>
                    <td><span className="ow-cell-main">The public site</span><span className="ow-cell-sub">Never the dashboard</span></td>
                    <td><span className="ow-codepill ow-mono">{detail.guestCode ?? '– – – –'}</span></td>
                  </tr>
                </tbody>
              </table></div>
            </section>

            <ClientPanel detail={detail} weddingId={id} onChanged={load} />

            <section className="ow-card" id="packages">
              <h2 className="ow-h">Package</h2>
              <p className="ow-sub">
                Bought per wedding. Change it at any time — the new rate starts the moment it does.
              </p>
              <BillingCycleSwitch cycle={cycle} onChange={setCycle} />
              <PlanCards
                plans={plans}
                cycle={cycle}
                currentPlan={detail.entitlement?.isTrial ? null : detail.entitlement?.planKey ?? null}
                ctaLabel="Continue to payment"
                onChoose={(plan) => router.push(`/checkout?plan=${plan.key}&cycle=${cycle}&wedding=${id}`)}
              />
              {detail.entitlement?.status === 'active' && !detail.entitlement.isTrial && (
                <p style={{ marginTop: 16 }}>
                  <button type="button" className="ow-linkbtn" onClick={cancelPackage}>Cancel this package</button>
                </p>
              )}
            </section>

            <section className="ow-card">
              <h2 className="ow-h">{wedding.status === 'suspended' ? 'Archived' : 'This wedding'}</h2>
              <p className="ow-sub">
                Archiving takes the site offline and keeps every photo and setting. Only we can delete a
                wedding permanently, so a client&apos;s memories can always be recovered.
              </p>
              <p style={{ margin: '18px 0 0' }}>
                <button
                  type="button"
                  className={wedding.status === 'suspended' ? 'ow-btn' : 'ow-btn ow-btn-quiet'}
                  onClick={() => setStatus(wedding.status !== 'suspended')}
                >
                  {wedding.status === 'suspended' ? 'Bring back online' : 'Archive this wedding'}
                </button>
              </p>
            </section>
          </div>

          <aside className="ow-rail">
            <div className="ow-stub">
              <div className="ow-stub-top">
                <p className="ow-eyebrow">Give to guests</p>
                <p className="ow-sub" style={{ marginTop: 8 }}>
                  All a guest needs, in the app or on the website. It never opens the dashboard.
                </p>
              </div>
              <div className="ow-perf" aria-hidden="true" />
              <div className="ow-stub-bottom">
                <p className="ow-eyebrow">Guest code</p>
                <p className="ow-digits">{detail.guestCode ?? '– – – –'}</p>
                <button
                  type="button"
                  className={`ow-btn ow-btn-block${copied === 'code' ? ' ow-btn-done' : ''}`}
                  disabled={!detail.guestCode}
                  onClick={() => detail.guestCode && copy('code', detail.guestCode)}
                >
                  {copied === 'code' ? 'Copied' : 'Copy code'}
                </button>
              </div>
            </div>

            <section className="ow-card">
              <h2 className="ow-h" style={{ fontSize: 20 }}>Share once the site is ready</h2>
              <div className="ow-share">
                <ShareRow
                  label="Website"
                  url={siteUrl('/website')}
                  href={sitePath('/website')}
                  copyKey="website"
                  copied={copied}
                  onCopy={copy}
                />
                {/* A memories-only package has no website, and a website-only
                    package has no feed — offering a link to something the
                    wedding has not bought would only ever 404. */}
                {hasMemories && (
                  <ShareRow
                    label="Memories feed"
                    url={siteUrl('/memories')}
                    href={sitePath('/memories')}
                    copyKey="memories"
                    copied={copied}
                    onCopy={copy}
                  />
                )}
              </div>
            </section>
          </aside>
        </div>
      </div>
    </PlatformShell>
  );
}

function ShareRow({
  label,
  url,
  href,
  copyKey,
  copied,
  onCopy,
}: {
  label: string;
  url: string;
  href: string;
  copyKey: string;
  copied: string | null;
  onCopy: (key: string, text: string) => void;
}) {
  return (
    <div className="ow-share-row">
      <div className="ow-share-text">
        <span className="ow-cell-main">{label}</span>
        <span className="ow-share-url ow-mono">{url || href}</span>
      </div>
      <div className="ow-share-actions">
        <button
          type="button"
          className={`ow-iconbtn${copied === copyKey ? ' is-done' : ''}`}
          aria-label={`Copy the ${label.toLowerCase()} link`}
          onClick={() => onCopy(copyKey, url || href)}
        >
          <Copy size={15} />
        </button>
        <a className="ow-iconbtn" href={href} target="_blank" rel="noreferrer" aria-label={`Open the ${label.toLowerCase()} in a new tab`}>
          <ExternalLink size={15} />
        </a>
      </div>
    </div>
  );
}

/**
 * The couple's account: who is on this wedding, how much of it they may
 * change, and the form that invites the next person.
 */
function ClientPanel({
  detail,
  weddingId,
  onChanged,
}: {
  detail: WeddingDetail;
  weddingId: string;
  onChanged: () => Promise<void>;
}) {
  const [email, setEmail] = useState(detail.wedding.clientEmail ?? '');
  /** The couple, or somebody from the organiser's own team. */
  const [role, setRole] = useState<'client_owner' | 'organizer_staff'>('client_owner');
  const [level, setLevel] = useState<AccessLevel>('sections');
  const [sections, setSections] = useState<string[]>(['gallery', 'guest-uploads']);
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  /** Which member's section list is open for editing, if any. */
  const [editingSections, setEditingSections] = useState<string | null>(null);
  const { copied, copy } = useCopy();

  async function invite(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    setMessage('');
    setInviteUrl(null);
    setBusy(true);
    try {
      const result = await platformApi.inviteClient(weddingId, {
        email,
        role,
        access: { level, sections: level === 'sections' ? sections : undefined },
      });
      if (result.joined) {
        setMessage(`${result.email} already had an account and has been added to this wedding.`);
      } else {
        setInviteUrl(result.inviteUrl);
        // Say plainly whether we actually sent it — an organiser who assumes
        // an email went out will sit waiting for a reply that never comes.
        setMessage(
          result.emailed
            ? `Invitation emailed to ${result.email}.`
            : `Invitation ready for ${result.email}. Email is not set up here, so send them this link.`,
        );
      }
      await onChanged();
    } catch (inviteError) {
      setError(inviteError instanceof Error ? inviteError.message : 'Could not invite this person');
    } finally {
      setBusy(false);
    }
  }

  async function changeAccess(userId: string, nextLevel: AccessLevel, nextSections: string[]) {
    setError('');
    try {
      await platformApi.setClientAccess(weddingId, userId, {
        level: nextLevel,
        sections: nextLevel === 'sections' ? nextSections : undefined,
      });
      await onChanged();
    } catch (accessError) {
      setError(accessError instanceof Error ? accessError.message : 'Could not change their access');
    }
  }

  async function remove(userId: string) {
    if (!window.confirm('Remove this person from the wedding? Their login stops working here.')) return;
    await platformApi.removeMember(weddingId, userId).catch(() => null);
    await onChanged();
  }

  return (
    <>
      <section className="ow-card">
        <h2 className="ow-h">The couple&apos;s account</h2>
        {detail.members.length === 0 ? (
          <p className="ow-sub">Nobody has been given an account on this wedding yet.</p>
        ) : (
          <div className="ow-tablewrap"><table className="ow-table">
            <thead>
              <tr><th>Who</th><th>Access</th><th>Last signed in</th><th><span className="ow-sr">Actions</span></th></tr>
            </thead>
            <tbody>
              {detail.members.map((member) => (
                <tr key={member.userId}>
                  <td>
                    <span className="ow-cell-main">{member.fullName ?? 'Invited'}</span>
                    <span className="ow-cell-sub">{member.email}</span>
                  </td>
                  <td>
                    <label className="ow-sr" htmlFor={`access-${member.userId}`}>
                      Access for {member.email ?? 'this person'}
                    </label>
                    <select
                      id={`access-${member.userId}`}
                      className="ow-select"
                      value={member.access}
                      onChange={(event) =>
                        changeAccess(member.userId, event.target.value as AccessLevel, member.permissions ?? [])
                      }
                    >
                      <option value="view">View only</option>
                      <option value="sections">Some sections</option>
                      <option value="full">Full access</option>
                    </select>
                    {member.access === 'sections' && (
                      <button
                        type="button"
                        className="ow-linkbtn"
                        style={{ marginTop: 6, display: 'block' }}
                        onClick={() => setEditingSections(editingSections === member.userId ? null : member.userId)}
                      >
                        {(member.permissions ?? []).join(', ') || 'no sections yet'} — change
                      </button>
                    )}
                  </td>
                  <td>
                    {member.lastLoginAt
                      ? new Date(member.lastLoginAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
                      : <span className="ow-cell-sub" style={{ marginTop: 0 }}>Hasn&apos;t signed in yet</span>}
                  </td>
                  <td>
                    <button type="button" className="ow-linkbtn" onClick={() => remove(member.userId)}>Remove</button>
                  </td>
                </tr>
              ))}
              {detail.members
                .filter((member) => editingSections === member.userId)
                .map((member) => (
                  <tr key={`${member.userId}-sections`}>
                    <td colSpan={4}>
                      <SectionChecklist
                        label={`Sections ${member.fullName ?? member.email} can edit`}
                        sections={member.permissions ?? []}
                        onChange={(next) => changeAccess(member.userId, 'sections', next)}
                      />
                    </td>
                  </tr>
                ))}
            </tbody>
          </table></div>
        )}
      </section>

      {detail.invites.length > 0 && (
        <section className="ow-card">
          <h2 className="ow-h" style={{ fontSize: 20 }}>Waiting to be accepted</h2>
          <div className="ow-tablewrap"><table className="ow-table">
            <thead>
              <tr><th>Email</th><th>Access</th><th>Expires</th><th><span className="ow-sr">Actions</span></th></tr>
            </thead>
            <tbody>
              {detail.invites.map((pending) => (
                <tr key={pending.id}>
                  <td><span className="ow-cell-main">{pending.email}</span></td>
                  <td>{pending.access}</td>
                  <td>{new Date(pending.expiresAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</td>
                  <td>
                    <button
                      type="button"
                      className="ow-linkbtn"
                      onClick={async () => {
                        await platformApi.revokeInvite(weddingId, pending.id).catch(() => null);
                        await onChanged();
                      }}
                    >
                      Revoke
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </section>
      )}

      <section className="ow-card">
        <h2 className="ow-h">{detail.members.length ? 'Invite someone else' : 'Invite the couple'}</h2>
        <p className="ow-sub">
          They set their own password, then sign in to see this wedding — and only this wedding.
        </p>

        <form onSubmit={invite} style={{ marginTop: 18 }}>
          <div className="ow-fields">
            <div className="ow-field">
              <label className="ow-label" htmlFor="inviteWho">Who is this?</label>
              <select
                id="inviteWho"
                className="ow-select"
                value={role}
                onChange={(event) => setRole(event.target.value as 'client_owner' | 'organizer_staff')}
              >
                <option value="client_owner">The couple</option>
                <option value="organizer_staff">Someone on my team</option>
              </select>
            </div>
            <div className="ow-field">
              <label className="ow-label" htmlFor="inviteEmail">Email</label>
              <input
                id="inviteEmail"
                type="email"
                className="ow-input"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="them@example.com"
                required
              />
            </div>
            <div className="ow-field">
              <label className="ow-label" htmlFor="inviteLevel">Access</label>
              <select
                id="inviteLevel"
                className="ow-select"
                value={level}
                onChange={(event) => setLevel(event.target.value as AccessLevel)}
              >
                <option value="view">View only</option>
                <option value="sections">Some sections</option>
                <option value="full">Full access</option>
              </select>
            </div>
          </div>

          {/* Only the checkboxes: the level is already chosen by the select
              above, and rendering AccessPicker whole put two controls for the
              same setting side by side. */}
          {level === 'sections' && (
            <div style={{ marginTop: 16 }}>
              <SectionChecklist sections={sections} onChange={setSections} />
            </div>
          )}

          {error && <p className="ow-error">{error}</p>}
          {message && <p className="ow-ok">{message}</p>}
          {inviteUrl && (
            <div className="ow-field" style={{ marginTop: 14 }}>
              <label className="ow-label" htmlFor="inviteLink">Invitation link</label>
              <div className="ow-share-row">
                <input
                  id="inviteLink"
                  className="ow-input ow-mono"
                  readOnly
                  value={inviteUrl}
                  onFocus={(event) => event.target.select()}
                />
                <button
                  type="button"
                  className={`ow-iconbtn${copied === 'invite' ? ' is-done' : ''}`}
                  aria-label="Copy the invitation link"
                  onClick={() => copy('invite', inviteUrl)}
                >
                  {copied === 'invite' ? <Check size={15} /> : <Copy size={15} />}
                </button>
              </div>
            </div>
          )}

          <div className="ow-formfoot">
            {/* Thirty days, not seven — and email only goes out when a mail
                provider is configured, which the result message reports. */}
            <p className="ow-help">We send them a sign-in link. It works for 30 days.</p>
            <button className="ow-btn" disabled={busy}>{busy ? 'Sending…' : 'Send invite'}</button>
          </div>
        </form>
      </section>
    </>
  );
}

/**
 * The few details the masthead shows, made editable in place.
 *
 * Deliberately only the three the organiser API accepts — the couple's names
 * on the site itself, the venue, the story and everything else belong to the
 * wedding's own dashboard, and duplicating them here would give two places to
 * change one thing.
 */
function DetailsEditor({
  wedding,
  onSave,
  onCancel,
}: {
  wedding: WeddingDetail['wedding'];
  onSave: (values: { name: string; weddingDate: string; clientEmail: string }) => Promise<void>;
  onCancel: () => void;
}) {
  const [name, setName] = useState(wedding.name);
  const [weddingDate, setWeddingDate] = useState(wedding.weddingDate ?? '');
  const [clientEmail, setClientEmail] = useState(wedding.clientEmail ?? '');
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    await onSave({ name, weddingDate, clientEmail });
    setBusy(false);
  }

  return (
    <form className="ow-editor" onSubmit={submit}>
      <div className="ow-fields">
        <div className="ow-field">
          <label className="ow-label" htmlFor="weddingName">Wedding name</label>
          <input
            id="weddingName"
            className="ow-input"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            minLength={2}
          />
        </div>
        <div className="ow-field">
          <label className="ow-label" htmlFor="weddingDate">Wedding date</label>
          <input
            id="weddingDate"
            type="date"
            className="ow-input"
            value={weddingDate}
            onChange={(event) => setWeddingDate(event.target.value)}
          />
        </div>
        <div className="ow-field">
          <label className="ow-label" htmlFor="weddingClientEmail">Client email</label>
          <input
            id="weddingClientEmail"
            type="email"
            className="ow-input"
            value={clientEmail}
            onChange={(event) => setClientEmail(event.target.value)}
            placeholder="them@example.com"
          />
        </div>
      </div>
      <div className="ow-formfoot">
        <p className="ow-help">The name is what guests see, and sets the site&apos;s web address.</p>
        <span style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="ow-btn ow-btn-quiet" onClick={onCancel}>Cancel</button>
          <button className="ow-btn" disabled={busy}>{busy ? 'Saving…' : 'Save details'}</button>
        </span>
      </div>
    </form>
  );
}
