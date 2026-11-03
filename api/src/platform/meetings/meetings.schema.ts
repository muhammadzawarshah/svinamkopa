import type { DataSource } from 'typeorm';
export async function ensureMeetingsSchema(db: Pick<DataSource, 'query'>) {
  await db.query(`CREATE TABLE IF NOT EXISTS organizer_meetings (
    id uuid PRIMARY KEY, "organizationId" uuid NOT NULL, "createdBy" uuid NOT NULL,
    "requestId" uuid NOT NULL, email varchar(160) NOT NULL, title varchar(160) NOT NULL,
    "startsAt" timestamptz NOT NULL, "timeZone" varchar(80) NOT NULL, language varchar(2) NOT NULL,
    status varchar(16) NOT NULL DEFAULT 'scheduled', "reminderSentAt" timestamptz,
    attempts integer NOT NULL DEFAULT 0, "retryAt" timestamptz NOT NULL DEFAULT now(),
    "createdAt" timestamptz NOT NULL DEFAULT now(), UNIQUE ("organizationId","requestId")
  )`);
  await db.query(`CREATE INDEX IF NOT EXISTS organizer_meetings_due_idx ON organizer_meetings ("startsAt","retryAt") WHERE status='scheduled' AND "reminderSentAt" IS NULL`);
}
