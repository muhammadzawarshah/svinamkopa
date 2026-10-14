/**
 * Slug of the workspace that owns every row written before the product became
 * multi-tenant. The bootstrap backfill assigns all pre-existing content to it,
 * so the original wedding site keeps working untouched.
 */
export const DEFAULT_TENANT_SLUG = 'aija-abhi';

/** Header a site sends to say which workspace it is asking about. */
export const TENANT_HEADER = 'x-tenant';

/**
 * Tables that carry a `tenantId`. Adding a table here is all it takes for the
 * bootstrap to add the column, index it, and backfill it to the default
 * workspace — the column is nullable on purpose so a deploy never blocks on a
 * long backfill.
 */
export const TENANT_SCOPED_TABLES = [
  'access_codes',
  'wedding_config',
  // WeddingEventEntity is mapped to the legacy `events` table.
  'events',
  'family_members',
  'gallery_items',
  'guest_uploads',
  'carousel_slides',
  'payment_methods',
  'faq_entries',
  'ai_notes',
  'support_questions',
  'visitor_previews',
  'guests',
  'posts',
  'comments',
] as const;
