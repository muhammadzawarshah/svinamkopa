import type { EntityManager } from 'typeorm';

/**
 * Deletes a workspace and everything it owns. Shared by the super-admin's
 * "delete account" and a couple deleting their own account from the app, so
 * both remove exactly the same rows. Run it inside a transaction: a
 * half-deleted account would leave photos visible with no owner to remove them.
 */
export async function deleteTenantData(manager: EntityManager, tenantId: string) {
  // `memory_reactions."uploadId"` is varchar while `guest_uploads.id` is
  // uuid, so the two need an explicit cast: without it Postgres rejects
  // the comparison outright and the whole delete fails on its first
  // statement — which is exactly what it used to do.
  await manager.query(
    'DELETE FROM memory_reactions WHERE "uploadId" IN (SELECT id::text FROM guest_uploads WHERE "tenantId" = $1)',
    [tenantId],
  );
  for (const table of [
    'comments',
    'posts',
    'guests',
    'guest_uploads',
    'gallery_items',
    'carousel_slides',
    'family_members',
    'events',
    'faq_entries',
    'ai_notes',
    'support_questions',
    'payment_methods',
    'visitor_previews',
    'wedding_config',
    'access_codes',
  ]) {
    await manager.query(`DELETE FROM ${table} WHERE "tenantId" = $1`, [tenantId]);
  }
  // Client accounts reach a wedding through `tenant_members`, not through
  // `platform_users.tenantId`, so both the memberships and any client left
  // with no wedding at all have to go with it — otherwise deleting an
  // account strands logins that can no longer reach anything.
  await manager.query(
    `DELETE FROM platform_users WHERE role = 'client' AND id IN (
       SELECT "userId" FROM tenant_members WHERE "tenantId" = $1
     ) AND id NOT IN (
       SELECT "userId" FROM tenant_members WHERE "tenantId" <> $1
     )`,
    [tenantId],
  );
  await manager.query('DELETE FROM tenant_members WHERE "tenantId" = $1', [tenantId]);
  await manager.query('DELETE FROM tenant_invites WHERE "tenantId" = $1', [tenantId]);
  await manager.query('DELETE FROM platform_login_events WHERE "tenantId" = $1', [tenantId]);
  await manager.query('DELETE FROM platform_payments WHERE "tenantId" = $1', [tenantId]);
  await manager.query('DELETE FROM subscriptions WHERE "tenantId" = $1', [tenantId]);
  await manager.query('DELETE FROM platform_users WHERE "tenantId" = $1', [tenantId]);
  await manager.query('DELETE FROM tenants WHERE id = $1', [tenantId]);
}
