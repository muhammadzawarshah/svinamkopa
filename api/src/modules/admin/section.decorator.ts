import { SetMetadata } from '@nestjs/common';
import type { AdminSection } from '../../common/enums';

export const SECTION_KEY = 'admin-section';

/**
 * Tags a write endpoint with the admin section it belongs to. The AdminGuard
 * uses this to enforce per-section access for restricted organiser logins.
 * Read endpoints are left untagged (any admin may read the dashboard data).
 */
export const Section = (section: AdminSection) => SetMetadata(SECTION_KEY, section);
