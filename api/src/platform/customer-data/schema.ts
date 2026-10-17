import { DataSource } from 'typeorm';

export async function ensureCustomerDataSchema(db: DataSource) {
  await db.query('ALTER TABLE plans ADD COLUMN IF NOT EXISTS "storageLimitBytes" bigint');
  await db.query('ALTER TABLE plans ADD COLUMN IF NOT EXISTS "trialStorageLimitBytes" bigint');
  await db.query('ALTER TABLE guest_uploads ADD COLUMN IF NOT EXISTS "originalFileUrl" varchar');
  await db.query(`CREATE TABLE IF NOT EXISTS tenant_storage_files (
    "tenantId" uuid NOT NULL, key text NOT NULL, bytes bigint NOT NULL CHECK (bytes >= 0),
    "expiresAt" timestamptz, PRIMARY KEY ("tenantId", key))`);
  await db.query('CREATE INDEX IF NOT EXISTS storage_key_idx ON tenant_storage_files (key)');
  await db.query('CREATE TABLE IF NOT EXISTS tenant_storage_initialized ("tenantId" uuid PRIMARY KEY)');
  await db.query(`CREATE TABLE IF NOT EXISTS wedding_date_alerts (
    id uuid PRIMARY KEY, "tenantId" uuid NOT NULL, "weddingName" text NOT NULL,
    "oldDate" text NOT NULL, "newDate" text NOT NULL, "createdAt" timestamptz NOT NULL DEFAULT now(), "readAt" timestamptz)`);
  await db.query('CREATE INDEX IF NOT EXISTS wedding_alerts_created_idx ON wedding_date_alerts ("createdAt" DESC)');
}
