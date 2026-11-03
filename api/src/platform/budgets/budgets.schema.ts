import type { DataSource } from 'typeorm';
export async function ensureBudgetsSchema(db: Pick<DataSource, 'query'>) {
  await db.query(`CREATE TABLE IF NOT EXISTS organizer_wedding_budgets (
    "tenantId" uuid PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
    "organizationId" uuid NOT NULL REFERENCES organizations(id),
    total bigint NOT NULL CHECK(total>=0 AND total<=100000000000),
    currency varchar(3) NOT NULL DEFAULT 'EUR', version integer NOT NULL DEFAULT 1,
    "updatedBy" uuid NOT NULL, "updatedAt" timestamptz NOT NULL DEFAULT now()
  )`);
  await db.query(`CREATE TABLE IF NOT EXISTS organizer_wedding_payments (
    id uuid PRIMARY KEY, "tenantId" uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    "organizationId" uuid NOT NULL REFERENCES organizations(id), "requestId" uuid NOT NULL,
    amount bigint NOT NULL CHECK(amount>0 AND amount<=100000000000),
    kind varchar(10) NOT NULL CHECK(kind IN ('payment','refund')),
    "paidOn" date NOT NULL, method varchar(20) NOT NULL, note varchar(240) NOT NULL DEFAULT '',
    "createdBy" uuid NOT NULL, "createdAt" timestamptz NOT NULL DEFAULT now(),
    "voidedBy" uuid, "voidedAt" timestamptz, UNIQUE("organizationId","requestId")
  )`);
  await db.query(`CREATE INDEX IF NOT EXISTS organizer_payments_wedding_idx ON organizer_wedding_payments ("tenantId","paidOn")`);
}
