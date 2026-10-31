import type { DataSource } from 'typeorm';

export async function ensurePartnerSchema(db: Pick<DataSource, 'query'>) {
  await db.query('ALTER TABLE platform_payments ADD COLUMN IF NOT EXISTS "providerPaymentRef" varchar');
  await db.query('ALTER TABLE platform_payments ADD COLUMN IF NOT EXISTS "checkoutEmail" varchar');
  await db.query('CREATE INDEX IF NOT EXISTS platform_payment_provider_payment_idx ON platform_payments ("providerPaymentRef")');
  await db.query(`CREATE TABLE IF NOT EXISTS organizer_credit_history (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    "organizationId" uuid NOT NULL,
    "entryKey" varchar(200) NOT NULL UNIQUE,
    amount integer NOT NULL CHECK (amount <> 0),
    reason varchar(32) NOT NULL,
    "tenantId" uuid,
    "paymentId" uuid,
    "createdAt" timestamptz NOT NULL DEFAULT now()
  )`);
  await db.query('CREATE TABLE IF NOT EXISTS organizer_couple_trials ("tenantId" uuid PRIMARY KEY, "startedAt" timestamptz NOT NULL DEFAULT now())');
  await db.query('CREATE INDEX IF NOT EXISTS organizer_credit_org_idx ON organizer_credit_history ("organizationId", "createdAt")');
}
