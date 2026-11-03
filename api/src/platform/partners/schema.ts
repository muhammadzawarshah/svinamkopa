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
  await db.query('ALTER TABLE organizer_credit_history ADD COLUMN IF NOT EXISTS note varchar(240)');
  await db.query('ALTER TABLE organizer_credit_history ADD COLUMN IF NOT EXISTS "actorUserId" uuid');
  await db.query('CREATE TABLE IF NOT EXISTS organizer_couple_trials ("tenantId" uuid PRIMARY KEY, "startedAt" timestamptz NOT NULL DEFAULT now())');
  await db.query('CREATE INDEX IF NOT EXISTS organizer_credit_org_idx ON organizer_credit_history ("organizationId", "createdAt")');
  await db.query(`CREATE TABLE IF NOT EXISTS organizer_packages (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), key varchar(40) NOT NULL UNIQUE,
    name varchar(80) NOT NULL, tagline varchar(160) NOT NULL DEFAULT '',
    credits integer NOT NULL CHECK (credits>0), price integer CHECK (price>=50),
    currency varchar(3) NOT NULL DEFAULT 'EUR', active boolean NOT NULL DEFAULT true,
    featured boolean NOT NULL DEFAULT false, "sortOrder" integer NOT NULL DEFAULT 0
  )`);
  await db.query(`CREATE TABLE IF NOT EXISTS organizer_credit_purchases (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), "organizationId" uuid NOT NULL REFERENCES organizations(id),
    "packageId" uuid NOT NULL REFERENCES organizer_packages(id), "packageName" varchar(80) NOT NULL,
    credits integer NOT NULL CHECK (credits>0), amount integer NOT NULL CHECK (amount>=50), currency varchar(3) NOT NULL,
    status varchar(16) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','failed','refunded')),
    "providerRef" varchar UNIQUE, "providerPaymentRef" varchar UNIQUE,
    "createdAt" timestamptz NOT NULL DEFAULT now()
  )`);
  await db.query('CREATE INDEX IF NOT EXISTS organizer_purchases_org_idx ON organizer_credit_purchases ("organizationId", "createdAt")');
  // Default organiser rates in euro cents. Existing admin edits are preserved.
  await db.query(`INSERT INTO organizer_packages (key,name,tagline,credits,featured,"sortOrder",price,currency) VALUES
    ('starter','Early Birds','For independent wedding planners.',10,false,1,500,'EUR'),
    ('studio','Studio','For a growing planning team.',25,true,2,1500,'EUR'),
    ('agency','Agency','For agencies managing more weddings.',50,false,3,3000,'EUR')
    ON CONFLICT (key) DO NOTHING`);

}
