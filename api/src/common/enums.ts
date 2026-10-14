export enum UserRole {
  Guest = 'guest',
  Organizer = 'organizer',
  SuperAdmin = 'super_admin',
}

export enum ModerationStatus {
  Pending = 'pending',
  Approved = 'approved',
  Rejected = 'rejected',
}

/** How a guest completes a gift for a given currency. */
export enum PaymentType {
  Link = 'link',
  Qr = 'qr',
  Account = 'account',
}

/**
 * Admin dashboard sections that can be granted individually to an organiser
 * (team-member) login. Keys match the frontend sidebar ids. Managing logins
 * stays super-admin only and is intentionally not in this list.
 */
export const ADMIN_SECTIONS = [
  'settings',
  'events',
  'family',
  'gallery',
  'guest-uploads',
  'carousel',
  'payments',
  'faqs',
  'notes',
] as const;

export type AdminSection = (typeof ADMIN_SECTIONS)[number];
