'use client';

import Link from 'next/link';
import { STAFF_JOB_ROLES, staffJobRoleLabel, type StaffJobRole } from '@/lib/staff-job-roles';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { PlatformShell } from '@/components/platform/PlatformShell';
import { platformApi, type Team } from '@/lib/platform-api';
import { readPlatformToken, readPlatformUser } from '@/lib/platform-session';

/**
 * The organiser's team.
 *
 * A new team member joins the business and sees nothing at all until they are
 * put on a wedding — assignment happens on each wedding's own page, which is
 * where the organiser already is when they decide who should work on it.
 */
export default function TeamPage() {
  const router = useRouter();
  const [team, setTeam] = useState<Team | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [updatingRole, setUpdatingRole] = useState<string | null>(null);

  const load = useCallback(async () => setTeam(await platformApi.team()), []);

  useEffect(() => {
    if (!readPlatformToken()) {
      router.replace('/login?next=%2Forganizer%2Fteam');
      return;
    }
    // Managing the team is the owner's job; the API returns 403 for staff.
    if (readPlatformUser()?.role !== 'organizer_owner') {
      router.replace('/organizer');
      return;
    }
    // Fetch-on-mount, the same as every other screen here — see the note in
    // hooks/useAdminDashboard for why this rule is disabled rather than
    // worked around.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
      .catch((loadError) => setError(loadError instanceof Error ? loadError.message : 'Could not load your team'))
      .finally(() => setLoading(false));
  }, [load, router]);

  if (loading) return <PlatformShell><p className="pf-empty">Loading your team…</p></PlatformShell>;

  async function updateRole(id: string, jobRole: StaffJobRole) {
    setError('');
    setUpdatingRole(id);
    try {
      await platformApi.updateStaffJobRole(id, jobRole);
      await load();
    } catch (roleError) {
      setError(roleError instanceof Error ? roleError.message : 'Could not update their role');
    } finally { setUpdatingRole(null); }
  }

  async function remove(id: string, name: string) {
    if (!window.confirm(`Remove ${name}? They lose access to every wedding they were working on.`)) return;
    try {
      await platformApi.removeStaff(id);
      await load();
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : 'Could not remove them');
    }
  }

  return (
    <PlatformShell>
      <div className="pf-dashboard">
        <p style={{ marginTop: 26 }}>
          <Link href="/organizer" className="pf-btn pf-btn-sm">← My weddings</Link>
        </p>
        <div className="pf-spread pf-dashboard-heading" style={{ margin: '10px 0 6px' }}>
          <div>
            <span className="pf-eyebrow">Your business</span>
            <h1 className="pf-title" style={{ fontSize: 34, margin: '8px 0 0' }}>Team</h1>
          </div>
        </div>
        {error && <p className="pf-error">{error}</p>}

        <div className="pf-table-wrap" style={{ marginTop: 20 }}>
          <table className="pf-table">
            <thead>
              <tr><th>Who</th><th>Role</th><th>Working on</th><th>Last signed in</th><th /></tr>
            </thead>
            <tbody>
              {(team?.members ?? []).map((member) => (
                <tr key={member.id}>
                  <td>
                    {member.fullName}
                    <br />
                    <span className="pf-muted">{member.email}</span>
                  </td>
                  <td>{member.role === 'organizer_owner' ? 'Owner' : (
                    <select className="pf-select" aria-label={`Team role for ${member.fullName || member.email}`}
                      value={member.jobRole ?? 'other'} disabled={updatingRole !== null}
                      onChange={event => void updateRole(member.id, event.target.value as StaffJobRole)}>
                      {STAFF_JOB_ROLES.map(role => <option key={role.value} value={role.value}>{role.label}</option>)}
                    </select>
                  )}</td>
                  <td>
                    {member.role === 'organizer_owner' ? (
                      <span className="pf-muted">Every wedding</span>
                    ) : member.weddings.length ? (
                      member.weddings.map((wedding) => (
                        <div key={wedding.id}>
                          <Link href={`/organizer/weddings/${wedding.id}`}>{wedding.name}</Link>
                          <span className="pf-muted"> · {wedding.access}</span>
                        </div>
                      ))
                    ) : (
                      <span className="pf-muted">Not on a wedding yet</span>
                    )}
                  </td>
                  <td>{member.lastLoginAt ? new Date(member.lastLoginAt).toLocaleDateString() : 'Never'}</td>
                  <td>
                    {member.role !== 'organizer_owner' && member.active && <Link href={`/organizer/messages?member=${encodeURIComponent(member.id)}`} className="pf-btn pf-btn-sm" style={{ marginRight: 8 }}>Message</Link>}
                    {member.role !== 'organizer_owner' && (
                      <button
                        type="button"
                        className="pf-btn pf-btn-sm pf-btn-danger"
                        onClick={() => remove(member.id, member.fullName)}
                      >
                        Remove
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {(team?.invites.length ?? 0) > 0 && (
          <div className="pf-card" style={{ marginTop: 18 }}>
            <h3 className="pf-card-title" style={{ fontSize: 17 }}>Waiting to be accepted</h3>
            {team?.invites.map((invite) => (
              <p key={invite.id} style={{ margin: '8px 0 0' }}>
                {invite.email} <span className="pf-badge">{staffJobRoleLabel(invite.jobRole)}</span>
                <span className="pf-muted"> — expires {new Date(invite.expiresAt).toLocaleDateString()}</span>
              </p>
            ))}
          </div>
        )}

        <InviteStaffForm onInvited={load} />

        <div className="pf-card" style={{ marginTop: 18 }}>
          <h3 className="pf-card-title" style={{ fontSize: 17 }}>Putting someone on a wedding</h3>
          <p className="pf-card-sub" style={{ marginBottom: 0 }}>
            Open the wedding and invite them there with the same email. They only ever see the
            weddings you put them on, and only the sections you tick.
          </p>
        </div>
      </div>
    </PlatformShell>
  );
}

function InviteStaffForm({ onInvited }: { onInvited: () => Promise<void> }) {
  const [email, setEmail] = useState('');
  const [jobRole, setJobRole] = useState<StaffJobRole | ''>('');
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    setMessage('');
    setInviteUrl(null);
    setBusy(true);
    try {
      const result = await platformApi.inviteStaff({ email, jobRole: jobRole as StaffJobRole });
      setInviteUrl(result.inviteUrl);
      // Say plainly whether we sent it: an organiser who thinks an email went
      // out and then waits for a reply is worse off than one who knows to
      // paste the link themselves.
      setMessage(
        result.emailed
          ? `Invitation emailed to ${result.email}.`
          : `Invitation ready for ${result.email}. Email is not set up here, so send them this link.`,
      );
      setEmail('');
      setJobRole('');
      await onInvited();
    } catch (inviteError) {
      setError(inviteError instanceof Error ? inviteError.message : 'Could not send that invitation');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="pf-card pf-form" onSubmit={submit} style={{ marginTop: 18 }}>
      <h3 className="pf-card-title" style={{ fontSize: 17 }}>Invite a team member</h3>
      <p className="pf-card-sub">
        They get their own login. They see nothing until you put them on a wedding, and they
        never see your billing.
      </p>
      <div className="pf-field">
        <label className="pf-label" htmlFor="staffEmail">Their email</label>
        <input id="staffEmail" type="email" className="pf-input" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </div>
      <div className="pf-field">
        <label className="pf-label" htmlFor="staffJobRole">Team role</label>
        <select id="staffJobRole" className="pf-select" value={jobRole} onChange={event => setJobRole(event.target.value as StaffJobRole)} required disabled={busy}>
          <option value="" disabled>Choose their role</option>
          {STAFF_JOB_ROLES.map(role => <option key={role.value} value={role.value}>{role.label}</option>)}
        </select>
      </div>
      {error && <p className="pf-error">{error}</p>}
      {message && <p className="pf-ok">{message}</p>}
      {inviteUrl && (
        <div className="pf-field">
          <span className="pf-label">Invitation link</span>
          <input className="pf-input" readOnly value={inviteUrl} onFocus={(event) => event.target.select()} />
        </div>
      )}
      <button className="pf-btn pf-btn-primary" disabled={busy}>{busy ? 'Sending…' : 'Send invitation'}</button>
    </form>
  );
}
