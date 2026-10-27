import { DataSource } from 'typeorm';

export async function ensureTeamChatSchema(db: DataSource) {
  await db.query(`CREATE TABLE IF NOT EXISTS team_tasks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    "organizationId" uuid NOT NULL, "organizerId" uuid NOT NULL, "assigneeId" uuid NOT NULL,
    "clientTaskId" uuid NOT NULL, title text NOT NULL,
    "createdAt" timestamptz NOT NULL DEFAULT now(), "completedAt" timestamptz
  )`);
  await db.query('ALTER TABLE team_tasks ADD COLUMN IF NOT EXISTS "tenantId" uuid');
  await db.query('ALTER TABLE team_tasks ADD COLUMN IF NOT EXISTS "weddingName" text');
  await db.query('ALTER TABLE team_tasks ADD COLUMN IF NOT EXISTS "dueAt" timestamptz');
  await db.query('ALTER TABLE team_tasks ADD COLUMN IF NOT EXISTS "overdueNotifiedAt" timestamptz');
  await db.query('CREATE INDEX IF NOT EXISTS team_tasks_deadline_idx ON team_tasks ("dueAt", id) WHERE "dueAt" IS NOT NULL AND "overdueNotifiedAt" IS NULL');
  await db.query('CREATE UNIQUE INDEX IF NOT EXISTS team_tasks_retry_idx ON team_tasks ("organizerId", "clientTaskId")');
  await db.query('CREATE INDEX IF NOT EXISTS team_tasks_member_idx ON team_tasks ("organizationId", "organizerId", "assigneeId", "createdAt", id)');
  await db.query(`CREATE TABLE IF NOT EXISTS team_messages (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    "organizationId" uuid NOT NULL, "senderId" uuid NOT NULL, "recipientId" uuid NOT NULL,
    "clientMessageId" uuid NOT NULL, body text NOT NULL,
    "createdAt" timestamptz NOT NULL DEFAULT now(), "readAt" timestamptz
  )`);
  await db.query('CREATE UNIQUE INDEX IF NOT EXISTS team_messages_retry_idx ON team_messages ("senderId", "clientMessageId")');
  await db.query('CREATE INDEX IF NOT EXISTS team_messages_thread_idx ON team_messages ("organizationId", "senderId", "recipientId", "createdAt", id)');
  await db.query('CREATE INDEX IF NOT EXISTS team_messages_unread_idx ON team_messages ("organizationId", "recipientId", "readAt")');
}
