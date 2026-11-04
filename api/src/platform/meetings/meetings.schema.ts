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
  // Existing bookings keep their original reminder-only behaviour. New bookings
  // default to a pending confirmation; migrations never email historical guests.
  await db.query(`ALTER TABLE organizer_meetings ADD COLUMN IF NOT EXISTS "confirmationSentAt" timestamptz`);
  await db.query(`ALTER TABLE organizer_meetings ADD COLUMN IF NOT EXISTS "confirmationRequired" boolean NOT NULL DEFAULT false`);
  await db.query(`ALTER TABLE organizer_meetings ALTER COLUMN "confirmationRequired" SET DEFAULT true`);
  await db.query(`ALTER TABLE organizer_meetings ADD COLUMN IF NOT EXISTS "confirmationAttempts" integer NOT NULL DEFAULT 0`);
  await db.query(`ALTER TABLE organizer_meetings ADD COLUMN IF NOT EXISTS "confirmationRetryAt" timestamptz NOT NULL DEFAULT now()`);
  await db.query(`CREATE INDEX IF NOT EXISTS organizer_meetings_due_idx ON organizer_meetings ("startsAt","retryAt") WHERE status='scheduled' AND "reminderSentAt" IS NULL`);
}
