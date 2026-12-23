// Which sidebar item a super admin section belongs to. Sub-pages (for example Packages under Sales)
// point at their parent so the right sidebar item stays highlighted.
import type { AdminSection } from '@/lib/superadmin-sections';

export const ADMIN_NAV_PARENT: Record<AdminSection, AdminSection> = {
  email: 'email', overview: 'overview', sales: 'sales', packages: 'sales', marketing: 'marketing', notifications: 'marketing',
  images: 'marketing', finance: 'finance', payments: 'finance', accounts: 'accounts', organizers: 'accounts',
  messages: 'messages', logins: 'logins', translations: 'translations', landing: 'marketing',
};
