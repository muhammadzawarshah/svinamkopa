'use client';
import {confirmUi} from '@/lib/ui-prompts';


import Link from 'next/link';
import { CalendarDays, Check, Clock3, Mail, MessageCircle, Plus, Send, ShieldCheck, Trash2, UserPlus, Users, X } from 'lucide-react';
import '@/styles/team-page.css';
import {
  isPresetStaffJobRole,
  STAFF_JOB_ROLES,
  staffJobRoleLabel,
  type PresetStaffJobRole,
  type StaffJobRole,
} from '@/lib/staff-job-roles';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { PlatformShell } from '@/components/platform/PlatformShell';
import { platformApi, type StaffMember, type Team } from '@/lib/platform-api';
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
  const [assigningUser, setAssigningUser] = useState<string | null>(null);
  const [availableWeddings, setAvailableWeddings] = useState<Array<{ id: string; name: string }>>([]);
  const [inviteOpen, setInviteOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const [teamData, weddingsData] = await Promise.all([
        platformApi.team(),
        platformApi.weddings().catch(() => []),
      ]);
      setTeam(teamData);
      const list = teamData.availableWeddings ?? (weddingsData as any[]).map((w: any) => ({ id: w.id, name: w.name }));
      setAvailableWeddings(list);
    } catch (e: any) {
      setError(e?.message ?? 'Could not load team');
    }
  }, []);

  async function assignWedding(userId: string, weddingId: string) {
    setAssigningUser(userId);
    try {
      const updated = await platformApi.assignStaffWedding(userId, { weddingId, action: 'assign' });
      setTeam(updated);
      if (updated.availableWeddings) setAvailableWeddings(updated.availableWeddings);
    } catch (err: any) {
      setError(err?.message ?? 'Could not assign wedding');
    } finally {
      setAssigningUser(null);
    }
  }

  async function unassignWedding(userId: string, weddingId: string) {
    setAssigningUser(userId);
    try {
      const updated = await platformApi.unassignStaffWedding(userId, weddingId);
      setTeam(updated);
      if (updated.availableWeddings) setAvailableWeddings(updated.availableWeddings);
    } catch (err: any) {
      setError(err?.message ?? 'Could not unassign wedding');
    } finally {
      setAssigningUser(null);
    }
  }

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
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
      .catch((loadError) => setError(loadError instanceof Error ? loadError.message : 'Could not load your team'))
      .finally(() => setLoading(false));
  }, [load, router]);

  if (loading) return <PlatformShell><p className="pf-empty">Loading your team…</p></PlatformShell>;

  async function updateRole(id: string, jobRole: StaffJobRole, customJobRole?: string) {
    setError('');
    setUpdatingRole(id);
    try {
      await platformApi.updateStaffJobRole(id, jobRole, customJobRole);
      await load();
    } catch (roleError) {
      setError(roleError instanceof Error ? roleError.message : 'Could not update their role');
    } finally {
      setUpdatingRole(null);
    }
  }

  async function remove(id: string, name: string) {
    if (!confirmUi(`Remove ${name}? They lose access to every wedding they were working on.`)) return;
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
        <header className="ot-header">
          <div>
            <h1>Team members</h1>
            <p className="ot-description">The people behind every well-planned celebration.</p>
          </div>
          <div className="ot-header-meta">
            <span><Users size={14} />{team?.members.length ?? 0} members</span>
            {(team?.invites.length ?? 0) > 0 && <span><Mail size={14} />{team?.invites.length} pending</span>}
            <button type="button" className="pf-btn pf-btn-primary ot-invite-trigger" onClick={() => setInviteOpen(true)}>
              <UserPlus size={15} />Invite member
            </button>
          </div>
        </header>
        {error && <p className="pf-error" role="alert">{error}</p>}
        <div className="ot-layout">
          <div className="ot-directory-column">
            <section className="ot-panel ot-directory" aria-label="Team members">
              <div className="ot-panel-heading">
                <div>
                  <h2>Member directory</h2>
                  <p>Roles, team members and conversations in one place.</p>
                </div>
                <span className="ot-count">{team?.members.length ?? 0}</span>
              </div>
              <table className="ot-table">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Team role</th>
                    <th>Wedding access</th>
                    <th><span className="ot-sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {(team?.members ?? []).map(member => (
                    <tr key={member.id}>
                      <td data-label="Member">
                        <div className="ot-person">
                          <span className={`ot-avatar${member.role === 'organizer_owner' ? ' is-owner' : ''}`}>
                            {(member.fullName || member.email).trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()}
                          </span>
                          <span className="ot-person-copy">
                            <strong title={member.fullName}>{member.fullName || member.email}</strong>
                            <span title={member.email}>{member.email}</span>
                          </span>
                        </div>
                      </td>
                      <td data-label="Team role">
                        {member.role === 'organizer_owner' ? (
                          <span className="ot-owner-badge"><ShieldCheck size={13} />Organizer owner</span>
                        ) : (
                          <StaffRoleCell
                            member={member}
                            disabled={updatingRole !== null}
                            onSave={(role, custom) => updateRole(member.id, role, custom)}
                          />
                        )}
                      </td>
                      <td data-label="Wedding access">
                        {member.role === 'organizer_owner' ? (
                          <div className="ot-owner-access">
                            <span className="ot-all-weddings"><CalendarDays size={12} />All weddings</span>
                            <small className="ot-last-login"><Clock3 size={10} />Active owner</small>
                          </div>
                        ) : (
                          <div className="ot-member-access">
                            <WeddingAssignmentCell
                              member={member}
                              availableWeddings={availableWeddings}
                              onAssign={(wId) => assignWedding(member.id, wId)}
                              onUnassign={(wId) => unassignWedding(member.id, wId)}
                              disabled={assigningUser !== null}
                            />
                            <small className="ot-last-login">
                              <Clock3 size={10} />
                              {member.lastLoginAt
                                ? `Signed in ${new Date(member.lastLoginAt).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}`
                                : 'Not signed in yet'}
                            </small>
                          </div>
                        )}
                      </td>
                      <td data-label="Actions">
                        <div className="ot-actions">
                          {member.role !== 'organizer_owner' && member.active && (
                            <Link
                              href={`/organizer/messages?member=${encodeURIComponent(member.id)}`}
                              className="ot-icon-action"
                              aria-label={`Message ${member.fullName || member.email}`}
                              title={`Message ${member.fullName || member.email}`}
                            >
                              <MessageCircle size={16} />
                            </Link>
                          )}
                          {member.role !== 'organizer_owner' && (
                            <button
                              type="button"
                              className="ot-icon-action ot-remove"
                              onClick={() => remove(member.id, member.fullName)}
                              aria-label={`Remove ${member.fullName || member.email}`}
                              title={`Remove ${member.fullName || member.email}`}
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!team?.members.length && (
                <div className="ot-empty"><Users size={24} /><p>Your team members will appear here.</p></div>
              )}
            </section>
            {(team?.invites.length ?? 0) > 0 && (
              <section className="ot-panel ot-pending" aria-label="Pending invitations">
                <div className="ot-pending-heading">
                  <Mail size={17} />
                  <h2>Pending invitations</h2>
                  <span>{team?.invites.length}</span>
                </div>
                {team?.invites.map(invite => (
                  <div key={invite.id} className="ot-invite-row">
                    <div>
                      <strong>{invite.email}</strong>
                      <span>{staffJobRoleLabel(invite.jobRole)}</span>
                    </div>
                    <small>Expires {new Date(invite.expiresAt).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}</small>
                  </div>
                ))}
              </section>
            )}
          </div>
        </div>
        {inviteOpen && <InviteStaffModal onInvited={load} onClose={() => setInviteOpen(false)} />}
      </div>
    </PlatformShell>
  );
}

function StaffRoleCell({
  member,
  disabled,
  onSave,
}: {
  member: StaffMember;
  disabled: boolean;
  onSave: (jobRole: StaffJobRole, customJobRole?: string) => Promise<void>;
}) {
  const isPreset = isPresetStaffJobRole(member.jobRole);
  const currentSelect: PresetStaffJobRole = isPreset ? (member.jobRole as PresetStaffJobRole) : 'other';
  const currentCustom = !isPreset && member.jobRole && member.jobRole !== 'other' ? member.jobRole : '';

  const [selectValue, setSelectValue] = useState<PresetStaffJobRole>(currentSelect);
  const [customValue, setCustomValue] = useState(currentCustom);

  useEffect(() => {
    const preset = isPresetStaffJobRole(member.jobRole);
    setSelectValue(preset ? (member.jobRole as PresetStaffJobRole) : 'other');
    setCustomValue(!preset && member.jobRole && member.jobRole !== 'other' ? member.jobRole : '');
  }, [member.jobRole]);

  function handleSelectChange(next: PresetStaffJobRole) {
    setSelectValue(next);
    if (next !== 'other') {
      void onSave(next);
    }
  }

  function submitCustom(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = customValue.trim();
    if (!trimmed) return;
    void onSave('other', trimmed);
  }

  return (
    <div className="ot-role-cell">
      <select
        className="pf-select ot-role-select"
        aria-label={`Team role for ${member.fullName || member.email}`}
        value={selectValue}
        disabled={disabled}
        onChange={event => handleSelectChange(event.target.value as PresetStaffJobRole)}
      >
        {STAFF_JOB_ROLES.map(role => (
          <option key={role.value} value={role.value}>
            {role.value === 'other' && currentCustom ? `Other (${currentCustom})` : role.label}
          </option>
        ))}
      </select>
      {selectValue === 'other' && (
        <form className="ot-custom-role-inline" onSubmit={submitCustom}>
          <input
            type="text"
            className="pf-input ot-custom-role-input"
            placeholder="Enter custom role (e.g. Makeup Artist)…"
            maxLength={80}
            value={customValue}
            disabled={disabled}
            onChange={event => setCustomValue(event.target.value)}
            aria-label={`Custom role for ${member.fullName || member.email}`}
          />
          <button
            type="submit"
            className="pf-btn pf-btn-primary ot-custom-role-save"
            disabled={disabled || customValue.trim().length < 2 || customValue.trim() === currentCustom}
            title="Save custom role"
          >
            <Check size={14} /> Save
          </button>
        </form>
      )}
    </div>
  );
}

function InviteStaffModal({ onInvited, onClose }: { onInvited: () => Promise<void>; onClose: () => void }) {
  const [email, setEmail] = useState('');
  const [jobRole, setJobRole] = useState<PresetStaffJobRole | ''>('');
  const [customRole, setCustomRole] = useState('');
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape' && !busy) onClose();
    }
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [busy, onClose]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    setMessage('');
    setInviteUrl(null);
    if (jobRole === 'other' && customRole.trim().length < 2) {
      setError('Please enter a custom role (at least 2 characters).');
      return;
    }
    setBusy(true);
    try {
      const result = await platformApi.inviteStaff({
        email,
        jobRole: jobRole as StaffJobRole,
        ...(jobRole === 'other' ? { customJobRole: customRole.trim() } : {}),
      });
      setInviteUrl(result.inviteUrl);
      setMessage(
        result.emailed
          ? `Invitation emailed to ${result.email}.`
          : `Invitation ready for ${result.email}. Email is not set up here, so send them this link.`,
      );
      setEmail('');
      setJobRole('');
      setCustomRole('');
      await onInvited();
    } catch (inviteError) {
      setError(inviteError instanceof Error ? inviteError.message : 'Could not send that invitation');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="ot-modal-backdrop"
      onMouseDown={event => { if (event.target === event.currentTarget && !busy) onClose(); }}
    >
    <form className="ot-panel ot-invite-form ot-modal" role="dialog" aria-modal="true" aria-labelledby="inviteStaffTitle" onSubmit={submit}>
      <button type="button" className="ot-modal-close" onClick={onClose} disabled={busy} aria-label="Close">
        <X size={18} />
      </button>
      <span className="ot-invite-mark"><UserPlus size={23} strokeWidth={1.6} /></span>
      <h2 id="inviteStaffTitle">Grow your team</h2>
      <p className="ot-invite-description">Invite someone by email. They only see the weddings you assign them.</p>
      <div className="pf-field">
        <label className="pf-label" htmlFor="staffEmail">Email address</label>
        <div className="ot-email-field">
          <Mail size={15} aria-hidden="true" />
          <input id="staffEmail" type="email" className="pf-input" placeholder="name@example.com" value={email} onChange={event => setEmail(event.target.value)} required autoFocus />
        </div>
      </div>
      <div className="pf-field">
        <label className="pf-label" htmlFor="staffJobRole">Team role</label>
        <select
          id="staffJobRole"
          className="pf-select"
          value={jobRole}
          onChange={event => setJobRole(event.target.value as PresetStaffJobRole)}
          required
          disabled={busy}
        >
          <option value="" disabled>Choose their role</option>
          {STAFF_JOB_ROLES.map(role => <option key={role.value} value={role.value}>{role.label}</option>)}
        </select>
      </div>
      {jobRole === 'other' && (
        <div className="pf-field">
          <label className="pf-label" htmlFor="staffCustomRole">Specify role</label>
          <input
            id="staffCustomRole"
            type="text"
            className="pf-input"
            placeholder="e.g. Makeup artist, DJ, Catering manager…"
            minLength={2}
            maxLength={80}
            value={customRole}
            onChange={event => setCustomRole(event.target.value)}
            required
            disabled={busy}
          />
        </div>
      )}
      {error && <p className="pf-error" role="alert">{error}</p>}
      {message && <p className="pf-ok" role="status">{message}</p>}
      {inviteUrl && (
        <div className="pf-field">
          <label className="pf-label" htmlFor="staffInviteLink">Invitation link</label>
          <input id="staffInviteLink" className="pf-input" readOnly value={inviteUrl} onFocus={event => event.target.select()} />
        </div>
      )}
      <button className="pf-btn pf-btn-primary ot-invite-submit" disabled={busy}>
        <Send size={15} />{busy ? 'Sending...' : 'Send invitation'}
      </button>
    </form>
    </div>
  );
}

function WeddingAssignmentCell({
  member,
  availableWeddings,
  onAssign,
  onUnassign,
  disabled,
}: {
  member: StaffMember;
  availableWeddings: Array<{ id: string; name: string }>;
  onAssign: (weddingId: string) => Promise<void>;
  onUnassign: (weddingId: string) => Promise<void>;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  const assignedIds = new Set(member.weddings.map((w) => w.id));

  async function handleToggle(wId: string, isAssigned: boolean) {
    setBusy(true);
    try {
      if (isAssigned) {
        await onUnassign(wId);
      } else {
        await onAssign(wId);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ot-access-wrapper" ref={dropdownRef}>
      <div className="ot-chips-row">
        {member.weddings.map((w) => (
          <span key={w.id} className="ot-wedding-chip">
            <Link href={`/organizer/weddings/${w.id}`} className="ot-chip-link" title={`View ${w.name}`}>
              {w.name}
            </Link>
            <button
              type="button"
              className="ot-chip-del"
              disabled={disabled || busy}
              onClick={() => handleToggle(w.id, true)}
              title={`Remove from ${w.name}`}
              aria-label={`Remove from ${w.name}`}
            >
              &times;
            </button>
          </span>
        ))}
        {member.weddings.length === 0 && (
          <span className="ot-unassigned">Not assigned yet</span>
        )}
        <button
          type="button"
          className="ot-assign-btn"
          disabled={disabled || busy}
          onClick={() => setOpen((prev) => !prev)}
          title="Assign wedding to this member"
        >
          <Plus size={11} />
          {member.weddings.length === 0 ? 'Assign wedding' : 'Add'}
        </button>
      </div>

      {open && (
        <div className="ot-assign-menu">
          <div className="ot-assign-menu-head">
            <span>Assign weddings to {member.fullName || member.email}</span>
            <button type="button" onClick={() => setOpen(false)} className="ot-assign-close">&times;</button>
          </div>
          <div className="ot-assign-list">
            {availableWeddings.length === 0 ? (
              <p className="ot-assign-empty">No weddings created in your business yet.</p>
            ) : (
              availableWeddings.map((w) => {
                const isAssigned = assignedIds.has(w.id);
                return (
                  <button
                    key={w.id}
                    type="button"
                    className={`ot-assign-item ${isAssigned ? 'is-assigned' : ''}`}
                    onClick={() => handleToggle(w.id, isAssigned)}
                    disabled={busy}
                  >
                    <span className="ot-assign-checkbox">
                      {isAssigned && <Check size={11} />}
                    </span>
                    <span className="ot-assign-name">{w.name}</span>
                    <span className="ot-assign-badge">{isAssigned ? 'Assigned' : '+ Assign'}</span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
