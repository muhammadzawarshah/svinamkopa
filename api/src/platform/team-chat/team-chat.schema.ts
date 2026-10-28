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

  await db.query(`CREATE TABLE IF NOT EXISTS team_chat_groups (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    "organizationId" uuid NOT NULL,
    "organizerId" uuid NOT NULL,
    name varchar(120) NOT NULL,
    "createdAt" timestamptz NOT NULL DEFAULT now(),
    "updatedAt" timestamptz NOT NULL DEFAULT now()
  )`);
  await db.query('CREATE INDEX IF NOT EXISTS team_chat_groups_org_idx ON team_chat_groups ("organizationId", "createdAt", id)');
  await db.query(`CREATE TABLE IF NOT EXISTS team_chat_group_members (
    "groupId" uuid NOT NULL,
    "userId" uuid NOT NULL,
    "lastReadAt" timestamptz,
    "joinedAt" timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY ("groupId", "userId")
  )`);
  await db.query('CREATE INDEX IF NOT EXISTS team_chat_group_members_user_idx ON team_chat_group_members ("userId", "groupId")');
  await db.query(`CREATE TABLE IF NOT EXISTS team_chat_group_messages (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    "groupId" uuid NOT NULL,
    "organizationId" uuid NOT NULL,
    "senderId" uuid NOT NULL,
    "senderName" varchar(120) NOT NULL,
    "senderRole" varchar(120) NOT NULL DEFAULT 'other',
    "clientMessageId" uuid NOT NULL,
    body text NOT NULL,
    "createdAt" timestamptz NOT NULL DEFAULT now()
  )`);
  await db.query('ALTER TABLE team_chat_group_messages ALTER COLUMN "senderRole" TYPE varchar(120)');
  await db.query('CREATE UNIQUE INDEX IF NOT EXISTS team_chat_group_messages_retry_idx ON team_chat_group_messages ("senderId", "clientMessageId")');
  await db.query('CREATE INDEX IF NOT EXISTS team_chat_group_messages_thread_idx ON team_chat_group_messages ("groupId", "createdAt", id)');

  await db.query(`CREATE TABLE IF NOT EXISTS team_chat_group_tasks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    "groupId" uuid NOT NULL,
    "organizationId" uuid NOT NULL,
    "organizerId" uuid NOT NULL,
    "clientTaskId" uuid NOT NULL,
    "tenantId" uuid,
    "weddingName" text,
    title text NOT NULL,
    "dueAt" timestamptz,
    "overdueNotifiedAt" timestamptz,
    "createdAt" timestamptz NOT NULL DEFAULT now(),
    "completedAt" timestamptz,
    "completedByUserId" uuid,
    "completedByName" varchar(120)
  )`);
  await db.query('CREATE UNIQUE INDEX IF NOT EXISTS team_chat_group_tasks_retry_idx ON team_chat_group_tasks ("organizerId", "clientTaskId")');
  await db.query('CREATE INDEX IF NOT EXISTS team_chat_group_tasks_group_idx ON team_chat_group_tasks ("groupId", "createdAt" DESC, id DESC)');
  await db.query('CREATE INDEX IF NOT EXISTS team_chat_group_tasks_deadline_idx ON team_chat_group_tasks ("dueAt", id) WHERE "dueAt" IS NOT NULL AND "overdueNotifiedAt" IS NULL');
}
