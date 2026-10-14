import type { AccessRole } from './types';

/**
 * Admin dashboard sections that can be granted individually to a team-member
 * (organiser) login. Order matches the dashboard layout. Keys mirror the
 * backend ADMIN_SECTIONS and the sidebar ids. "Logins" is intentionally absent
 * — only the couple (super-admin) manages access codes.
 */
export const ADMIN_SECTIONS = [
  { id: 'settings', label: 'Wedding details' },
  { id: 'events', label: 'Itinerary' },
  { id: 'family', label: 'Family' },
  { id: 'gallery', label: 'Gallery' },
  { id: 'guest-uploads', label: 'Guest Uploads' },
  { id: 'carousel', label: 'Home Slider' },
  { id: 'payments', label: 'Gifts & Payments' },
  { id: 'faqs', label: 'AI FAQs' },
  { id: 'notes', label: 'AI Notes' },
] as const;

export type AdminSectionId = (typeof ADMIN_SECTIONS)[number]['id'];

/**
 * Whether a logged-in admin may use a given section.
 * - super-admin: everything.
 * - organiser with `permissions == null`: full access (legacy/unrestricted).
 * - organiser with a list: only the granted sections.
 * - anyone else: nothing.
 */
export function canUseSection(
  role: AccessRole | '',
  permissions: string[] | null,
  section: string,
): boolean {
  if (role === 'super_admin') return true;
  if (role !== 'organizer') return false;
  if (permissions == null) return true;
  return permissions.includes(section);
}
