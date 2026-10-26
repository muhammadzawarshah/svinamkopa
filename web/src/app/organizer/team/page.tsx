'use client';

import Link from 'next/link';
import { ArrowLeft, CalendarDays, Clock3, Mail, MessageCircle, Send, ShieldCheck, Trash2, UserPlus, Users } from 'lucide-react';
import '@/styles/team-page.css';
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
      <div className="ot-page">
        <Link href="/organizer" className="ot-back"><ArrowLeft size={14} />My weddings</Link>
        <header className="ot-header">
          <div><p className="ot-eyebrow">Your people, together</p><h1>Team members</h1><p className="ot-description">The people behind every well-planned celebration.</p></div>
          <div className="ot-header-meta"><span><Users size={14} />{team?.members.length ?? 0} members</span>{(team?.invites.length ?? 0) > 0 && <span><Mail size={14} />{team?.invites.length} pending</span>}</div>
        </header>
        {error && <p className="pf-error" role="alert">{error}</p>}
        <div className="ot-layout">
          <div className="ot-directory-column">
            <section className="ot-panel ot-directory" aria-label="Team members">
              <div className="ot-panel-heading"><div><h2>Member directory</h2><p>Roles, wedding access and conversations in one place.</p></div><span className="ot-count">{team?.members.length ?? 0}</span></div>
              <table className="ot-table">
                <thead><tr><th>Member</th><th>Team role</th><th>Wedding access</th><th><span className="ot-sr-only">Actions</span></th></tr></thead>
                <tbody>{(team?.members ?? []).map(member => <tr key={member.id}>
                  <td data-label="Member"><div className="ot-person"><span className={`ot-avatar${member.role === 'organizer_owner' ? ' is-owner' : ''}`}>{(member.fullName || member.email).trim().split(/\s+/).slice(0,2).map(part => part[0]).join('').toUpperCase()}</span><span className="ot-person-copy"><strong title={member.fullName}>{member.fullName || member.email}</strong><span title={member.email}>{member.email}</span></span></div></td>
                  <td data-label="Team role">{member.role === 'organizer_owner' ? <span className="ot-owner-badge"><ShieldCheck size={13} />Organizer owner</span> : <select className="pf-select ot-role-select" aria-label={`Team role for ${member.fullName || member.email}`} value={member.jobRole ?? 'other'} disabled={updatingRole !== null} onChange={event => void updateRole(member.id, event.target.value as StaffJobRole)}>{STAFF_JOB_ROLES.map(role => <option key={role.value} value={role.value}>{role.label}</option>)}</select>}</td>
                  <td data-label="Wedding access"><div className="ot-access">{member.role === 'organizer_owner' ? <span className="ot-all-weddings"><CalendarDays size={12} />All weddings</span> : member.weddings.length ? member.weddings.map(wedding => <Link key={wedding.id} href={`/organizer/weddings/${wedding.id}`} className="ot-wedding-link" title={`${wedding.name} - ${wedding.access}`}>{wedding.name}<small>{wedding.access}</small></Link>) : <span className="ot-unassigned">Not assigned yet</span>}<small className="ot-last-login"><Clock3 size={10}/>{member.lastLoginAt ? `Signed in ${new Date(member.lastLoginAt).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}` : 'Not signed in yet'}</small></div></td>
                  <td data-label="Actions"><div className="ot-actions">{member.role !== 'organizer_owner' && member.active && <Link href={`/organizer/messages?member=${encodeURIComponent(member.id)}`} className="ot-icon-action" aria-label={`Message ${member.fullName || member.email}`} title={`Message ${member.fullName || member.email}`}><MessageCircle size={16}/></Link>}{member.role !== 'organizer_owner' && <button type="button" className="ot-icon-action ot-remove" onClick={() => remove(member.id, member.fullName)} aria-label={`Remove ${member.fullName || member.email}`} title={`Remove ${member.fullName || member.email}`}><Trash2 size={15}/></button>}</div></td>
                </tr>)}</tbody>
              </table>
              {!team?.members.length && <div className="ot-empty"><Users size={24}/><p>Your team members will appear here.</p></div>}
            </section>
            {(team?.invites.length ?? 0) > 0 && <section className="ot-panel ot-pending" aria-label="Pending invitations"><div className="ot-pending-heading"><Mail size={17}/><h2>Pending invitations</h2><span>{team?.invites.length}</span></div>{team?.invites.map(invite => <div key={invite.id} className="ot-invite-row"><div><strong>{invite.email}</strong><span>{staffJobRoleLabel(invite.jobRole)}</span></div><small>Expires {new Date(invite.expiresAt).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}</small></div>)}</section>}
          </div>
          <aside className="ot-invite-column" aria-label="Invite and access information">
            <InviteStaffForm onInvited={load} />
            <div className="ot-access-note"><ShieldCheck size={17}/><div><h3>You control their access</h3><p>After they join, open a wedding and invite them with the same email. They only see the weddings and sections you assign.</p></div></div>
          </aside>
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
    <form className="ot-panel ot-invite-form" onSubmit={submit}>
      <span className="ot-invite-mark"><UserPlus size={23} strokeWidth={1.6}/></span>
      <h2>Grow your team</h2>
      <p className="ot-invite-description">Invite someone to help bring your weddings to life.</p>
      <div className="pf-field"><label className="pf-label" htmlFor="staffEmail">Email address</label><div className="ot-email-field"><Mail size={15} aria-hidden="true"/><input id="staffEmail" type="email" className="pf-input" placeholder="name@example.com" value={email} onChange={event => setEmail(event.target.value)} required /></div></div>
      <div className="pf-field"><label className="pf-label" htmlFor="staffJobRole">Team role</label><select id="staffJobRole" className="pf-select" value={jobRole} onChange={event => setJobRole(event.target.value as StaffJobRole)} required disabled={busy}><option value="" disabled>Choose their role</option>{STAFF_JOB_ROLES.map(role => <option key={role.value} value={role.value}>{role.label}</option>)}</select></div>
      {error && <p className="pf-error" role="alert">{error}</p>}
      {message && <p className="pf-ok" role="status">{message}</p>}
      {inviteUrl && <div className="pf-field"><label className="pf-label" htmlFor="staffInviteLink">Invitation link</label><input id="staffInviteLink" className="pf-input" readOnly value={inviteUrl} onFocus={event => event.target.select()} /></div>}
      <button className="pf-btn pf-btn-primary ot-invite-submit" disabled={busy}><Send size={15}/>{busy ? 'Sending...' : 'Send invitation'}</button>
      <p className="ot-invite-footnote"><ShieldCheck size={12}/>Wedding access is assigned separately.</p>
    </form>
  );
}
