'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowUpRight, Camera, CloudDownload, CreditCard, Globe2, Heart, LayoutDashboard, ReceiptText, Settings2, SlidersHorizontal, Users } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Entitlement } from '@/lib/platform-api';
import { hasActivePaidPackage, paidWeddingHome } from '@/lib/subscriber-navigation';
import type { PlatformTenant } from '@/lib/platform-session';

export type CustomerWorkspace = {
  tenant: PlatformTenant | null;
  entitlement: Entitlement | null;
  canEdit: boolean;
  managedByOrganizer: boolean;
  organization?: { id: string; name: string; logoUrl: string | null } | null;
};
type Item = { label: string; href: string; icon: LucideIcon; external?: boolean };
const planNames = { complete: 'Complete', website: 'Wedding Website', memories: 'Memories' };

export function CustomerSidebar({ workspace, closeMenu, trialLocked = false }: { workspace?: CustomerWorkspace; closeMenu: () => void; trialLocked?: boolean }) {
  const pathname = usePathname();
  const tenant = workspace?.tenant;
  const entitlement = workspace?.entitlement;
  const features = entitlement?.features ?? [];
  const paid = hasActivePaidPackage(entitlement);
  const home = paidWeddingHome({ tenant, entitlement });
  const sitePath = (path: string) => `${path}?tenant=${encodeURIComponent(tenant?.slug ?? '')}`;
  const wedding: Item[] = trialLocked ? [] : [
    { label: 'Overview', href: '/dashboard', icon: LayoutDashboard },
    ...(tenant && workspace?.canEdit ? [{ label: 'Site editor', href: sitePath('/admin'), icon: SlidersHorizontal }] : []),
    ...(tenant && features.includes('website') ? [{ label: 'Wedding website', href: sitePath('/website'), icon: Globe2, external: true }] : []),
    ...(tenant && features.includes('memories') ? [{ label: 'Guest memories', href: sitePath('/memories'), icon: Camera, external: true }] : []),
    ...(tenant ? [{ label: 'Wedding plan & approvals', href: '/dashboard/planning', icon: Users }] : []),
    ...(tenant ? [{ label: 'Guest access', href: '/dashboard/guests', icon: Users }] : []),
  ];
  const account: Item[] = trialLocked ? [
    { label: 'My package', href: '/dashboard/package', icon: CreditCard },
  ] : [
    ...(!paid ? [{ label: 'My package', href: '/dashboard/package', icon: CreditCard }] : []),
    ...(!workspace?.managedByOrganizer ? [{ label: 'Payment history', href: '/dashboard/payments', icon: ReceiptText }] : []),
    ...(tenant ? [{ label: 'Data & storage', href: '/dashboard/storage', icon: CloudDownload }] : []),
    { label: 'Account settings', href: '/dashboard/account', icon: Settings2 },
  ];
  const render = ({ label, href, icon: Icon, external }: Item) => {
    const active = !external && pathname === href;
    return <Link key={label} href={href} target={external ? '_blank' : undefined} rel={external ? 'noopener noreferrer' : undefined} aria-current={active ? 'page' : undefined} onClick={closeMenu} title={external ? `${label} (opens in a new tab)` : undefined}><span className="studio-nav-icon"><Icon size={18} strokeWidth={1.7} /></span><span>{label}</span>{external && <ArrowUpRight size={13} className="studio-nav-external" aria-hidden="true" />}</Link>;
  };
  const active = features.length > 0;
  return <>
    <nav className="studio-customer-nav" aria-label="Wedding dashboard">
      {wedding.length > 0 && <div className="studio-nav-group"><p className="studio-nav-label">Your wedding</p><div className="studio-nav-items">{wedding.map(render)}</div></div>}
      <div className="studio-nav-group"><p className="studio-nav-label">{trialLocked ? 'Unlock dashboard' : 'Manage account'}</p><div className="studio-nav-items">{account.map(render)}</div></div>
    </nav>
    {entitlement && <div className="studio-plan-summary"><div><span className={`studio-plan-dot${active ? ' is-active' : ''}`} /><strong>{entitlement.isTrial ? 'Free trial' : entitlement.planKey ? `${planNames[entitlement.planKey]} package` : 'Your package'}</strong></div><p>{active ? (entitlement.isTrial ? 'Your trial is active' : 'Subscription active') : 'Choose a package to get started'}</p><Link href={home ?? "/dashboard/package"} onClick={closeMenu}>{home ? "Open your wedding" : "Manage package"} <ArrowUpRight size={13} /></Link></div>}
    <footer className="studio-customer-footer" aria-label="Wedding details">
      <div className="studio-wedding-card"><span className="studio-wedding-mark"><Heart size={19} strokeWidth={1.5} /></span><div><strong>{tenant?.name ?? 'Your wedding'}</strong></div></div>
    </footer>
  </>;
}
