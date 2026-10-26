import { DataSource } from 'typeorm';

export async function ensureTeamChatSchema(db: DataSource) {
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
