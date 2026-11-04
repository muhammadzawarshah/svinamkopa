'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Building2, Mail, ShieldCheck, UserRound } from 'lucide-react';
import { platformApi } from '@/lib/platform-api';
import { readPlatformToken, type PlatformUser } from '@/lib/platform-session';
import { staffJobRoleLabel } from '@/lib/staff-job-roles';
import { PlatformShell } from './PlatformShell';
import { AccountPasswordForm } from './AccountPasswordForm';

export function ProfileApp({ scope }: { scope: 'organizer' | 'admin' }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<PlatformUser | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const token = readPlatformToken();
    if (!token) { router.replace(`/login?next=${encodeURIComponent(pathname)}`); return; }
    let active = true;
    platformApi.me().then(account => {
      if (!active || readPlatformToken() !== token) return;
      const role = account.user.role;
      if (scope === 'organizer' && !['organizer_owner', 'organizer_staff'].includes(role)) { router.replace(role === 'platform_super_admin' ? '/superadmin/profile' : '/dashboard/account'); return; }
      if (scope === 'admin' && role !== 'platform_super_admin') { router.replace(role.startsWith('organizer_') ? '/organizer/profile' : '/dashboard/account'); return; }
      setUser(account.user);
    }).catch(e => { if (active) setError(e instanceof Error ? e.message : 'Could not load your profile'); });
    return () => { active = false; };
  }, [scope, pathname, router]);

  const label = user?.role === 'organizer_staff' ? staffJobRoleLabel(user.jobRole) : user?.role === 'organizer_owner' ? 'Wedding organiser' : 'Administrator';

  return (
    <PlatformShell>
      <div className="studio-profile-page">
        <header>
          <p className="pf-eyebrow">Your account</p>
          <h1>My profile</h1>
          <p>Your details, team role and sign-in security.</p>
        </header>

        {error && <p className="pf-error" role="alert">{error}</p>}

        {!user && !error ? (
          <p className="pf-empty" role="status">Loading your profile...</p>
        ) : user && (
          <>
            <section className="pf-card studio-profile-card">
              <div className="studio-profile-intro">
                <span><UserRound size={25} strokeWidth={1.6}/></span>
                <div>
                  <h2>{user.fullName || 'My account'}</h2>
                  <p>{label}</p>
                </div>
              </div>
              <dl>
                <div>
                  <dt><UserRound size={13}/>Full name</dt>
                  <dd>{user.fullName}</dd>
                </div>
                <div>
                  <dt><Mail size={13}/>Email address</dt>
                  <dd>{user.email}</dd>
                </div>
                <div>
                  <dt><ShieldCheck size={13}/>Role</dt>
                  <dd>{label}</dd>
                </div>
              </dl>
            </section>

            {scope === 'organizer' && user.role === 'organizer_owner' && (
              <section className="pf-card" style={{ marginTop: 20, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
                <div>
                  <h3 style={{ fontSize: 17, margin: '0 0 4px', fontFamily: 'var(--font-serif), Georgia, serif', display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Building2 size={18} color="var(--rose, #7c8069)" /> Company Branding &amp; Logo
                  </h3>
                  <p style={{ color: 'var(--muted, #686b62)', margin: 0, fontSize: 13.5 }}>
                    Manage your company name and logo displayed on your client weddings.
                  </p>
                </div>
                <Link href="/organizer/branding" className="ow-btn ow-btn-sm ow-btn-primary" style={{ whiteSpace: 'nowrap' }}>
                  Manage branding
                </Link>
              </section>
            )}

            <AccountPasswordForm heading="Security" wide={scope==='organizer'} />
          </>
        )}
      </div>
    </PlatformShell>
  );
}
