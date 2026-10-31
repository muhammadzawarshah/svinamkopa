import type { DataSource } from 'typeorm';
export async function ensurePlanningSchema(db: Pick<DataSource, 'query'>) {
  await db.query(`CREATE TABLE IF NOT EXISTS wedding_planning_records (
    id uuid PRIMARY KEY, "organizationId" uuid, "tenantId" uuid, kind varchar(24) NOT NULL,
    data jsonb NOT NULL, shared boolean NOT NULL DEFAULT false, version integer NOT NULL DEFAULT 1,
    "createdBy" uuid NOT NULL, "updatedBy" uuid NOT NULL,
    "createdAt" timestamptz NOT NULL DEFAULT now(), "updatedAt" timestamptz NOT NULL DEFAULT now(),
    "deletedAt" timestamptz,
    CHECK ("organizationId" IS NOT NULL OR "tenantId" IS NOT NULL)
  )`);
  await db.query('CREATE INDEX IF NOT EXISTS wedding_planning_tenant_idx ON wedding_planning_records ("tenantId",kind) WHERE "deletedAt" IS NULL');
  await db.query('CREATE INDEX IF NOT EXISTS wedding_planning_org_idx ON wedding_planning_records ("organizationId",kind) WHERE "deletedAt" IS NULL');
  await db.query(`CREATE UNIQUE INDEX IF NOT EXISTS wedding_planning_template_idx ON wedding_planning_records ("tenantId",(data->>'templateKey')) WHERE kind='task' AND data ? 'templateKey' AND "deletedAt" IS NULL`);
  await db.query(`CREATE TABLE IF NOT EXISTS wedding_planning_responses (
    id uuid PRIMARY KEY, "recordId" uuid NOT NULL, "recordVersion" integer NOT NULL, "userId" uuid NOT NULL,
    action varchar(20) NOT NULL, name varchar(160), comment text, "contentHash" varchar(64) NOT NULL,
    "createdAt" timestamptz NOT NULL DEFAULT now(), UNIQUE ("recordId","recordVersion","userId")
  )`);
  await db.query(`CREATE TABLE IF NOT EXISTS wedding_planning_activity (
    id uuid PRIMARY KEY, "recordId" uuid NOT NULL, "tenantId" uuid, "organizationId" uuid,
    "userId" uuid NOT NULL, action varchar(24) NOT NULL, version integer NOT NULL, snapshot jsonb,
    "createdAt" timestamptz NOT NULL DEFAULT now()
  )`);
  await db.query('ALTER TABLE wedding_planning_activity ADD COLUMN IF NOT EXISTS snapshot jsonb');
}
