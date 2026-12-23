'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { LayoutDashboard, UserRound } from 'lucide-react';
import { platformApi } from '@/lib/platform-api';
import { homePathFor, readPlatformToken, PLATFORM_SESSION_EVENT, type PlatformUser } from '@/lib/platform-session';
import { PlatformShell } from './PlatformShell';
import { SalesDashboardPanel } from './SalesDashboardPanel';
import { MarketingDashboardPanel } from './MarketingDashboardPanel';
import { FinanceDashboardPanel } from './FinanceDashboardPanel';
import { AccountsPanel } from './AccountsPanel';
import { AccountPasswordForm } from './AccountPasswordForm';

export type BusinessArea = 'sales' | 'marketing' | 'finance' | 'accounts';
export function BusinessRoleConsole({ area, profile = false }: { area: BusinessArea; profile?: boolean }) {
  const router = useRouter(), pathname = usePathname();
  const [user, setUser] = useState<PlatformUser | null>(null), [error, setError] = useState('');
  const title = area[0].toUpperCase() + area.slice(1);
  useEffect(() => {
    let active = true;
    const sync = async () => {
      const token = readPlatformToken();
      setUser(null);
      if (!token) { router.replace(`/login?next=${encodeURIComponent(pathname)}`); return; }
      try {
        const result = await platformApi.me();
        if (!active || readPlatformToken() !== token) return;
        if (result.user.role !== `platform_${area}` && result.user.role !== 'platform_super_admin') {
          router.replace(homePathFor(result.user)); return;
        }
        setUser(result.user); setError('');
      } catch { if (active) setError('Could not verify your access. Please sign in again.'); }
    };
    void sync(); window.addEventListener(PLATFORM_SESSION_EVENT, sync);
    return () => { active = false; window.removeEventListener(PLATFORM_SESSION_EVENT, sync); };
  }, [area, pathname, router]);
  const rail = (close: () => void) => <><p className="studio-nav-label">{title}</p><nav aria-label={`${title} navigation`}>
    <Link href={`/${area}`} aria-current={!profile ? 'page' : undefined} onClick={close}><LayoutDashboard size={18}/><span>Dashboard</span></Link>
    <Link href={`/${area}/profile`} aria-current={profile ? 'page' : undefined} onClick={close}><UserRound size={18}/><span>My profile</span></Link>
  </nav></>;
  return <PlatformShell railNav={rail}><div className="pf-admin"><div className="pf-admin-main">
    {!user ? <p className="pf-empty" role="status">{error || 'Checking your access...'}</p> : profile ? <div className="studio-profile-page">
      <h1>My profile</h1><section className="pf-card"><h2>{user.fullName}</h2><p>{user.email}</p><p>{`${title} team`}</p></section><AccountPasswordForm heading="Security"/>
    </div> : <><header className="pf-admin-section-head"><div className="pf-admin-section-copy"><h1 className="pf-admin-section-title">{area !== 'accounts' ? `${title} dashboard` : title}</h1></div></header>
      <div className="pf-admin-content">{area === 'sales' ? <SalesDashboardPanel management={false}/> : area === 'marketing' ? <MarketingDashboardPanel management={false}/> : area === 'finance' ? <FinanceDashboardPanel management={false}/> : <AccountsPanel/>}</div>
    </>}
  </div></div></PlatformShell>;
}
