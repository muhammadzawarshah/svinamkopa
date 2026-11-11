'use client';
import Link from 'next/link';
import { adminSectionHref, type AdminSection } from '@/lib/superadmin-sections';
import styles from './AdminSectionNavigation.module.css';

type SectionLink = { section: AdminSection; label: string };
const SALES: SectionLink[] = [{ section: 'sales', label: 'Summary' }, { section: 'packages', label: 'Packages & rates' }];
const MARKETING: SectionLink[] = [{ section: 'marketing', label: 'Summary' }, { section: 'notifications', label: 'Announcements' }, { section: 'images', label: 'Website images' }, { section: 'landing', label: 'Home page text' }];
const FINANCE: SectionLink[] = [{ section: 'finance', label: 'Summary' }, { section: 'payments', label: 'Transactions' }];
const CUSTOMERS: SectionLink[] = [{ section: 'accounts', label: 'Accounts' }, { section: 'organizers', label: 'Organisers' }];
const GROUPS: Partial<Record<AdminSection, SectionLink[]>> = {
  sales: SALES, packages: SALES, marketing: MARKETING, notifications: MARKETING, images: MARKETING, landing: MARKETING,
  finance: FINANCE, payments: FINANCE, accounts: CUSTOMERS, organizers: CUSTOMERS,
};
export const ADMIN_NAV_PARENT: Record<AdminSection, AdminSection> = {
  email: 'email', overview: 'overview', sales: 'sales', packages: 'sales', marketing: 'marketing', notifications: 'marketing',
  images: 'marketing', finance: 'finance', payments: 'finance', accounts: 'accounts', organizers: 'accounts',
  messages: 'messages', logins: 'logins', translations: 'translations', landing: 'landing',
};
export function AdminSectionNavigation({ section }: { section: AdminSection }) {
  const links = GROUPS[section];
  if (!links) return null;
  return <nav className={styles.tabs} aria-label="Section navigation">{links.map(link => <Link key={link.section} href={adminSectionHref(link.section)} aria-current={section === link.section ? 'page' : undefined}>{link.label}</Link>)}</nav>;
}
