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
  // Unlimited plans skip the per-wedding credit; a referral rate (basis points)
  // takes that share of the organiser's couples' payments off the next monthly fee.
  const [{ present }] = await db.query(`SELECT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema=current_schema() AND table_name='organizer_packages' AND column_name='unlimited') AS present`);
  await db.query('ALTER TABLE organizer_packages ADD COLUMN IF NOT EXISTS unlimited boolean NOT NULL DEFAULT false');
  await db.query('ALTER TABLE organizer_packages ADD COLUMN IF NOT EXISTS "referralRate" integer NOT NULL DEFAULT 0 CHECK ("referralRate" BETWEEN 0 AND 10000)');
  // Yearly billing: its own price (first run: ten months, i.e. two months free) and a cycle per subscription.
  const [{ yearly }] = await db.query(`SELECT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema=current_schema() AND table_name='organizer_packages' AND column_name='yearlyPrice') AS yearly`);
  await db.query('ALTER TABLE organizer_packages ADD COLUMN IF NOT EXISTS "yearlyPrice" integer CHECK ("yearlyPrice">=50)');
  if (!yearly) await db.query('UPDATE organizer_packages SET "yearlyPrice"=price*10 WHERE price IS NOT NULL');
  if (!present) {
    // First run only, so later super-admin edits are kept: Studio and Agency are unlimited, Agency earns 20%.
    await db.query(`UPDATE organizer_packages SET unlimited=true WHERE key IN ('studio','agency')`);
    await db.query(`UPDATE organizer_packages SET "referralRate"=2000 WHERE key='agency'`);
  }

  // Monthly organiser subscriptions (Stripe recurring). One-off credit bundles
  // above are kept only as purchase history.
  await db.query(`CREATE TABLE IF NOT EXISTS organizer_subscriptions (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), "organizationId" uuid NOT NULL REFERENCES organizations(id),
    "packageId" uuid NOT NULL REFERENCES organizer_packages(id), "packageName" varchar(80) NOT NULL,
    credits integer NOT NULL CHECK (credits>0), amount integer NOT NULL CHECK (amount>=50), currency varchar(3) NOT NULL,
    status varchar(16) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','past_due','cancelled','failed')),
    "cancelAtPeriodEnd" boolean NOT NULL DEFAULT false, "currentPeriodEnd" timestamptz,
    "providerRef" varchar UNIQUE, "stripeSubscriptionId" varchar UNIQUE,
    "createdAt" timestamptz NOT NULL DEFAULT now(), "updatedAt" timestamptz NOT NULL DEFAULT now()
  )`);
  await db.query(`ALTER TABLE organizer_subscriptions ADD COLUMN IF NOT EXISTS cycle varchar(8) NOT NULL DEFAULT 'monthly' CHECK (cycle IN ('monthly','yearly'))`);
  await db.query('CREATE INDEX IF NOT EXISTS organizer_subscriptions_org_idx ON organizer_subscriptions ("organizationId", "createdAt")');
  // Only one subscription may be live or awaiting payment per organiser.
  await db.query(`CREATE UNIQUE INDEX IF NOT EXISTS organizer_subscriptions_live_idx ON organizer_subscriptions ("organizationId")
    WHERE status IN ('active','past_due')`);
  await db.query(`CREATE TABLE IF NOT EXISTS organizer_subscription_invoices (
    "invoiceId" varchar PRIMARY KEY, "subscriptionId" uuid NOT NULL REFERENCES organizer_subscriptions(id),
    "organizationId" uuid NOT NULL, credits integer NOT NULL, "listAmount" integer NOT NULL, "amountPaid" integer NOT NULL,
    "discountRate" integer NOT NULL DEFAULT 0, currency varchar(3) NOT NULL, "paymentIntent" varchar,
    "periodEnd" timestamptz, status varchar(16) NOT NULL DEFAULT 'paid' CHECK (status IN ('paid','refunded')),
    "createdAt" timestamptz NOT NULL DEFAULT now()
  )`);
  await db.query('CREATE INDEX IF NOT EXISTS organizer_sub_invoices_org_idx ON organizer_subscription_invoices ("organizationId", "createdAt")');
  await db.query('CREATE INDEX IF NOT EXISTS organizer_sub_invoices_pi_idx ON organizer_subscription_invoices ("paymentIntent")');
  await db.query('ALTER TABLE organizer_subscription_invoices ADD COLUMN IF NOT EXISTS "referralCredit" integer NOT NULL DEFAULT 0');
  // Each couple payment counts towards an organiser's referral share once.
  await db.query(`CREATE TABLE IF NOT EXISTS organizer_referral_commissions (
    "paymentId" uuid PRIMARY KEY, "organizationId" uuid NOT NULL, "subscriptionId" uuid NOT NULL, "invoiceId" varchar NOT NULL,
    "paymentAmount" integer NOT NULL, rate integer NOT NULL, amount integer NOT NULL, currency varchar(3) NOT NULL,
    "createdAt" timestamptz NOT NULL DEFAULT now()
  )`);
  await db.query('CREATE INDEX IF NOT EXISTS organizer_referral_invoice_idx ON organizer_referral_commissions ("invoiceId")');

  // Partner discounts set by the super admin. Rates are basis points (1500 = 15%).
  await db.query(`CREATE TABLE IF NOT EXISTS partner_discount_settings (
    id smallint PRIMARY KEY DEFAULT 1 CHECK (id=1),
    "coupleDiscountRate" integer NOT NULL DEFAULT 0 CHECK ("coupleDiscountRate" BETWEEN 0 AND 10000),
    "updatedAt" timestamptz NOT NULL DEFAULT now()
  )`);
  await db.query('INSERT INTO partner_discount_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING');
  await db.query(`CREATE TABLE IF NOT EXISTS organizer_discount_tiers (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    "minPaidWeddings" integer NOT NULL UNIQUE CHECK ("minPaidWeddings" BETWEEN 1 AND 100000),
    "discountRate" integer NOT NULL CHECK ("discountRate" BETWEEN 1 AND 10000)
  )`);
  // Null means "use the platform default couple discount".
  await db.query('ALTER TABLE organizations ADD COLUMN IF NOT EXISTS "coupleDiscountRate" integer CHECK ("coupleDiscountRate" BETWEEN 0 AND 10000)');
  await db.query('ALTER TABLE platform_payments ADD COLUMN IF NOT EXISTS "discountRate" integer NOT NULL DEFAULT 0');
  await db.query('ALTER TABLE platform_payments ADD COLUMN IF NOT EXISTS "discountAmount" integer NOT NULL DEFAULT 0');
}
