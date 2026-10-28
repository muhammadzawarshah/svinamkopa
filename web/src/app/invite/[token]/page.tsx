'use client';

import Image from 'next/image';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { PlatformShell } from '@/components/platform/PlatformShell';
import { platformApi, type InvitePreview } from '@/lib/platform-api';
import { homePathFor, storePlatformSession } from '@/lib/platform-session';
import { resolveMedia } from '@/lib/config';
import { staffJobRoleLabel } from '@/lib/staff-job-roles';

export default function AcceptInvitePage() {
  const router = useRouter();
  const token = useParams().token as string;

  const [invite, setInvite] = useState<InvitePreview | null>(null);
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    platformApi
      .invitePreview(token)
      .then(setInvite)
      .catch((previewError) =>
        setError(previewError instanceof Error ? previewError.message : 'This invitation is not valid or has expired'),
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
      router.push(homePathFor(result.user));
    } catch (acceptError) {
      setError(acceptError instanceof Error ? acceptError.message : 'Could not set up your account');
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <PlatformShell>
        <div className="invite-pro-container" style={{ textAlign: 'center', padding: '100px 0' }}>
          <div className="invite-loading-pulse"></div>
          <p className="invite-loading-text">Verifying invitation…</p>
        </div>
      </PlatformShell>
    );
  }

  if (!invite) {
    return (
      <PlatformShell>
        <div className="invite-pro-container">
          <div className="invite-pro-card" style={{ textAlign: 'center', padding: '48px 32px' }}>
            <div className="invite-expired-icon">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="12" y1="8" x2="12" y2="12"></line>
                <line x1="12" y1="16" x2="12.01" y2="16"></line>
              </svg>
            </div>
            <h1 className="invite-expired-title">Invitation Expired</h1>
            <p className="invite-expired-desc">{error || 'This invitation link is no longer active.'}</p>
            <p className="invite-expired-help">
              Please contact your wedding organiser to request a fresh invitation link.
            </p>
          </div>
        </div>
      </PlatformShell>
    );
  }

  const companyName = invite.organizerName || 'Wedding Studio';
  const resolvedLogo = invite.organizerLogo ? resolveMedia(invite.organizerLogo) : null;
  const initialLetter = (companyName.trim()[0] || 'W').toUpperCase();

  return (
    <PlatformShell>
      <div className="invite-pro-container">
        <div className="invite-pro-card">
          {/* Card Top / Organizer Company Brand Header */}
          <div className="invite-pro-header">
            <div className="invite-brand-avatar-box">
              {resolvedLogo ? (
                <Image
                  src={resolvedLogo}
                  alt={companyName}
                  width={60}
                  height={60}
                  className="invite-brand-avatar-img"
                  unoptimized
                />
              ) : (
                <div className="invite-brand-avatar-letter">
                  {initialLetter}
                </div>
              )}
              <div className="invite-brand-check" title="Verified Organizer">
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12"></polyline>
                </svg>
              </div>
            </div>

            <div className="invite-badge-chip">
              <span className="invite-badge-dot"></span>
              {invite.kind === 'staff' ? 'Team Invitation' : 'Wedding Organizer'}
            </div>

            <div className="invite-company-name-text">{companyName}</div>

            <h1 className="invite-pro-title">
              {invite.kind === 'staff'
                ? `Join as ${staffJobRoleLabel(invite.jobRole)}`
                : invite.weddingName}
            </h1>
          </div>

          {/* Form */}
          <form className="invite-pro-form" onSubmit={submit}>
            {/* Name Input */}
            <div className="invite-form-group">
              <label className="invite-field-label" htmlFor="fullName">
                Your Full Name
              </label>
              <div className="invite-input-container">
                <div className="invite-leading-icon">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                    <circle cx="12" cy="7" r="4"></circle>
                  </svg>
                </div>
                <input
                  id="fullName"
                  className="invite-form-input"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  minLength={2}
                  autoComplete="name"
                  placeholder="e.g. Eleanor Vance"
                />
              </div>
            </div>

            {/* Password Input */}
            <div className="invite-form-group" style={{ marginBottom: 20 }}>
              <div className="invite-label-flex">
                <label className="invite-field-label" htmlFor="password">
                  Create Password
                </label>
                <span className="invite-field-hint">Min. 8 characters</span>
              </div>
              <div className="invite-input-container">
                <div className="invite-leading-icon">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                    <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                  </svg>
                </div>
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  className="invite-form-input invite-pw-input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  placeholder="Create a secure password"
                />
                <button
                  type="button"
                  className="invite-toggle-pw-btn"
                  onClick={() => setShowPassword(!showPassword)}
                  tabIndex={-1}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path>
                      <line x1="1" y1="1" x2="23" y2="23"></line>
                    </svg>
                  ) : (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                      <circle cx="12" cy="12" r="3"></circle>
                    </svg>
                  )}
                </button>
              </div>
            </div>

            {error && (
              <div className="invite-err-box">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10"></circle>
                  <line x1="12" y1="8" x2="12" y2="12"></line>
                  <line x1="12" y1="16" x2="12.01" y2="16"></line>
                </svg>
                <span>{error}</span>
              </div>
            )}

            {/* Submit CTA button */}
            <button className="invite-cta-btn" disabled={busy}>
              {busy ? (
                <span className="invite-btn-inner">
                  <span className="invite-btn-spinner"></span>
                  Setting up your account…
                </span>
              ) : (
                <span className="invite-btn-inner">
                  <span>Create Account & Join</span>
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="5" y1="12" x2="19" y2="12"></line>
                    <polyline points="12 5 19 12 12 19"></polyline>
                  </svg>
                </span>
              )}
            </button>
          </form>
        </div>
      </div>
    </PlatformShell>
  );
}
