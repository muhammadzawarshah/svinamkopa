'use client';

import { staffJobRoleLabel } from '@/lib/staff-job-roles';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { PlatformShell } from '@/components/platform/PlatformShell';
import { platformApi, type AccessLevel, type InvitePreview } from '@/lib/platform-api';
import { homePathFor, storePlatformSession } from '@/lib/platform-session';

const ACCESS_BLURB: Record<AccessLevel, string> = {
  full: 'You will be able to edit everything on your wedding site.',
  sections: 'You will be able to edit the parts of the site your organiser has opened up.',
  view: 'You will be able to see your site and share your guest code with everyone.',
};

/**
 * Where the couple lands from their organiser's invitation link.
 *
 * The token in the URL is the credential — there is no account yet — so the
 * page shows only what the invitation is for, and nothing about the organiser's
 * other clients or what anybody paid.
 */
export default function AcceptInvitePage() {
  const router = useRouter();
  const token = useParams().token as string;

  const [invite, setInvite] = useState<InvitePreview | null>(null);
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    platformApi
      .invitePreview(token)
      .then(setInvite)
      .catch((previewError) =>
        setError(previewError instanceof Error ? previewError.message : 'This invitation is not valid'),
      )
      .finally(() => setLoading(false));
  }, [token]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const result = await platformApi.acceptInvite(token, { fullName, password });
      storePlatformSession(result.accessToken, result.user);
      // A couple lands in their wedding; a new team member lands in the
      // organiser console, which for them is still empty.
      router.push(homePathFor(result.user));
    } catch (acceptError) {
      setError(acceptError instanceof Error ? acceptError.message : 'Could not set up your account');
      setBusy(false);
    }
  }

  if (loading) return <PlatformShell><p className="pf-empty">Checking your invitation…</p></PlatformShell>;

  if (!invite) {
    return (
      <PlatformShell>
        <div className="pf-auth" style={{ textAlign: 'center' }}>
          <h1 className="pf-title" style={{ fontSize: 30 }}>This invitation has expired</h1>
          <p className="pf-error">{error}</p>
          <p className="pf-lede" style={{ fontSize: 15 }}>
            Ask your wedding organiser to send you a new link — it only takes them a moment.
          </p>
        </div>
      </PlatformShell>
    );
  }

  return (
    <PlatformShell>
      <div className="pf-auth">
        <h1 className="pf-title" style={{ fontSize: 32, textAlign: 'center' }}>
          {invite.kind === 'staff' ? (invite.organizerName ?? 'Join the team') : invite.weddingName}
        </h1>
        <p className="pf-lede" style={{ fontSize: 15, marginBottom: 26, textAlign: 'center' }}>
          {invite.kind === 'staff'
            ? `You have been invited to join the team as ${staffJobRoleLabel(invite.jobRole)}. Choose a password to get started.`
            : `${invite.organizerName ? `${invite.organizerName} has` : 'Your organiser has'} set up your wedding site. Choose a password and it is yours.`}
        </p>

        <form className="pf-form pf-card" onSubmit={submit}>
          <div className="pf-field">
            <span className="pf-label">Your email</span>
            {/* Fixed: the invitation was issued to this address, and letting it
                be edited here would hand the wedding to somebody else. */}
            <input className="pf-input" value={invite.email} readOnly disabled />
          </div>
          <div className="pf-field">
            <label className="pf-label" htmlFor="fullName">Your name</label>
            <input id="fullName" className="pf-input" value={fullName} onChange={(e) => setFullName(e.target.value)} required minLength={2} autoComplete="name" />
          </div>
          <div className="pf-field">
            <label className="pf-label" htmlFor="password">Choose a password</label>
            <input id="password" type="password" className="pf-input" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete="new-password" />
            <span className="pf-hint">At least 8 characters, with a letter and a number.</span>
          </div>
          <p className="pf-hint">
            {invite.kind === 'staff'
              ? 'You will see the weddings your organiser puts you on — and nothing else.'
              : ACCESS_BLURB[invite.access]}
          </p>
          {error && <p className="pf-error">{error}</p>}
          <button className="pf-btn pf-btn-primary pf-btn-block" disabled={busy}>
            {busy ? 'Setting up your account…' : 'Create my account'}
          </button>
        </form>
      </div>
    </PlatformShell>
  );
}
