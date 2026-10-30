'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { SiteHomeLink } from '@/components/SiteHomeLink';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { useEffect, useState } from 'react';
import { useDrawer } from '@/lib/use-drawer';
import {
  Bot,
  CalendarDays,
  CheckSquare,
  ChevronLeft,
  GalleryHorizontalEnd,
  Gift,
  Heart,
  Images,
  ImageUp,
  KeyRound,
  LogOut,
  Menu,
  X,
  StickyNote,
  UserCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';

type Section = [id: string, label: string, icon: LucideIcon];

const SECTIONS: Section[] = [
  ['settings', 'Wedding', Heart],
  ['events', 'Itinerary', CalendarDays],
  ['family', 'Family', Users],
  ['gallery', 'Gallery', Images],
  ['guest-uploads', 'Guest Uploads', ImageUp],
  ['carousel', 'Home Slider', GalleryHorizontalEnd],
  ['payments', 'Gifts', Gift],
  ['faqs', 'AI FAQs', Bot],
  ['notes', 'AI Notes', StickyNote],
];

/** Left navigation + sign-out for the dashboard. Only the sections the current
 *  login may use are shown. */
export function AdminSidebar({ onLogout, canManageAccessCodes = false, can }: {
  onLogout: () => void;
  canManageAccessCodes?: boolean;
  can: (section: string) => boolean;
}) {
  const allowed = SECTIONS.filter(([id]) => can(id));
  const sections: Section[] = canManageAccessCodes
    ? [...allowed, ['visitors', 'Guest Logins', UserCheck], ['access-codes', 'Logins', KeyRound]]
    : allowed;

  // Section links are same-page hash anchors, which only work while already on
  // the dashboard. From any other admin route (e.g. the assign-events page),
  // prefix with /admin so they navigate back first.
  const pathname = usePathname();
  const onDashboard = pathname === '/admin';
  const sectionHref = (id: string) => (onDashboard ? `#${id}` : `/admin#${id}`);

  // Highlight the section currently in view so the operator always knows where
  // they are in the dashboard.
  const [active, setActive] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    const ids = canManageAccessCodes ? [...SECTIONS, ['visitors'], ['access-codes']] : SECTIONS;
    const els = ids
      .map(([id]) => document.getElementById(id as string))
      .filter((el): el is HTMLElement => el !== null);
    if (!els.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: '-25% 0px -60% 0px', threshold: [0, 0.25, 0.5, 1] },
    );
    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [canManageAccessCodes]);

  // Below 800px the sections are a drawer from the left.
  useDrawer(menuOpen, () => setMenuOpen(false), '(min-width: 801px)');

  return (
    <aside className={`admin-sidebar${menuOpen ? ' is-open' : ''}`}>
      <div className="admin-brand">
        <span className="admin-brand-mark"><BrandLogo height={40} /></span>
        <span className="admin-brand-text">
          <strong>Svinamkopa</strong>
          <small>Wedding manager</small>
        </span>
      </div>
      <button type="button" className="studio-icon-button admin-menu-toggle" aria-controls="wedding-section-nav" aria-expanded={menuOpen} aria-label={menuOpen ? 'Close wedding navigation' : 'Open wedding navigation'} onClick={()=>setMenuOpen(!menuOpen)}><Menu size={20}/></button>
      <div className="admin-drawer-scrim" aria-hidden="true" onClick={()=>setMenuOpen(false)} />
      <div className="admin-drawer" id="wedding-section-nav">
      <div className="admin-drawer-head">
        <span className="admin-brand-mark"><BrandLogo height={34} /></span>
        <strong>Wedding manager</strong>
        <button type="button" className="studio-icon-button" aria-label="Close wedding navigation" onClick={()=>setMenuOpen(false)}><X size={18}/></button>
      </div>
      <nav aria-label="Wedding sections">
        {sections.map(([id, label, Icon]) => (
          <a key={id} href={sectionHref(id)} className={active === id ? 'active' : undefined} aria-current={active === id ? 'location' : undefined} onClick={()=>setMenuOpen(false)}><Icon size={17} />{label}</a>
        ))}
      </nav>
      <div className="admin-sidebar-foot">
        {can('guest-uploads') && (
          <Link href="/admin/assign-events"><CheckSquare size={16} />Assign to events</Link>
        )}
        <SiteHomeLink><ChevronLeft size={16} />Back to website</SiteHomeLink>
        <button className="sidebar-signout" onClick={onLogout}><LogOut size={15} />Sign out</button>
      </div>
      </div>
    </aside>
  );
}
