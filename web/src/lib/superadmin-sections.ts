/**
 * The super admin console's sections. Each one has its own URL
 * (/superadmin, /superadmin/accounts, …) so a refresh or a shared link
 * lands on the same section. Kept free of React so server pages can
 * validate a route segment against it.
 */
export const ADMIN_SECTIONS = {
  email: { label: 'Email', eyebrow: 'Workspace', title: 'Email', desc: 'Manage connected company mailboxes and conversations.' },
  sales: { label: 'Sales', eyebrow: 'Analytics', title: 'Sales dashboard', desc: '' },
  marketing: { label: 'Marketing', eyebrow: 'Analytics', title: 'Marketing dashboard', desc: '' },
  finance: { label: 'Finance', eyebrow: 'Analytics', title: 'Finance dashboard', desc: '' },
  overview:      { label: 'Overview',          eyebrow: 'Platform',      title: 'Overview',           desc: 'Live numbers across every account on the platform.' },
  accounts:      { label: 'Accounts',          eyebrow: 'Manage',        title: 'Accounts',           desc: 'Customer workspaces — grant packages, suspend or remove.' },
  organizers:    { label: 'Organisers',        eyebrow: 'Manage',        title: 'Organisers',         desc: 'Wedding-agency accounts and the weddings they run.' },
  messages:      { label: 'Organizer Chat',    eyebrow: 'Direct Chat',   title: 'Organiser Messages', desc: 'Direct conversation with every wedding organiser registered on the platform.' },
  payments:      { label: 'Payments',          eyebrow: 'Manage',        title: 'Payments',           desc: 'Every transaction across the platform, successful or not.' },
  logins:        { label: 'Sign-in activity',  eyebrow: 'Manage',        title: 'Sign-in activity',   desc: 'Every authentication attempt — watch for repeated failures.' },
  notifications: { label: 'Notifications',     eyebrow: 'Manage',        title: 'Notifications',      desc: 'Send an announcement to customers\' apps and inboxes.' },
  packages:      { label: 'Packages & rates',  eyebrow: 'Configuration', title: 'Packages & rates',   desc: 'Set public prices. Changes go live on save; existing customers keep their agreed rate.' },
  translations:  { label: 'Translations',      eyebrow: 'Configuration', title: 'Translations',       desc: 'Every Latvian translation the site uses. Fix any wrong one here — your correction is used everywhere and the AI never changes it again.' },
  images:        { label: 'Website images',    eyebrow: 'Configuration', title: 'Website images',     desc: 'The photographs on the home page and the sign-in pages. Replace without a deploy.' },
  landing:       { label: 'Home page text',    eyebrow: 'Content',       title: 'Home page text',     desc: 'Every piece of text on the home page, in English and Latvian.' },
} as const;

export type AdminSection = keyof typeof ADMIN_SECTIONS;

export function isAdminSection(value: string): value is AdminSection {
  return Object.hasOwn(ADMIN_SECTIONS, value);
}

export function adminSectionHref(section: AdminSection): string {
  return section === 'overview' ? '/superadmin' : `/superadmin/${section}`;
}
