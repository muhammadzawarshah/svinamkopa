'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { platformApi } from '@/lib/platform-api';
import { readPlatformToken, type PlatformOrganization } from '@/lib/platform-session';
import { PlatformShell } from '@/components/platform/PlatformShell';
import { OrganizerBrandingPanel } from '@/components/platform/OrganizerBrandingPanel';

export default function OrganizerBrandingPage() {
  const router = useRouter();
  const [organization, setOrganization] = useState<PlatformOrganization | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = readPlatformToken();
    if (!token) {
      router.replace('/login?next=%2Forganizer%2Fbranding');
      return;
    }
    let active = true;
    (async () => {
      try {
        const me = await platformApi.me();
        if (!active) return;
        if (me.user.role !== 'organizer_owner') {
          router.replace('/organizer');
          return;
        }
        const org = await platformApi.organization();
        if (active) {
          setOrganization(org);
          setLoading(false);
        }
      } catch (e) {
        if (active) {
          setError(e instanceof Error ? e.message : 'Could not load branding');
          setLoading(false);
        }
      }
    })();
    return () => { active = false; };
  }, [router]);

  return (
    <PlatformShell>
      <div className="ob-page-wrap">
        <header className="ob-header">
          <p className="ob-header-eyebrow">Workspace Settings</p>
          <h1>Company Branding</h1>
          <p className="ob-header-desc">Set your company name and logo.</p>
        </header>

        {error && <p className="ow-error" role="alert">{error}</p>}
        {loading && <p className="pf-empty" role="status">Loading…</p>}

        {organization && (
          <OrganizerBrandingPanel
            key={organization.id}
            initialLogo={organization.logoUrl}
            initialName={organization.name}
            onUpdated={(fresh) => setOrganization(fresh)}
          />
        )}
      </div>
    </PlatformShell>
  );
}
