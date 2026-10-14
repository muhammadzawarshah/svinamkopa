CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'access_codes_role_enum') THEN
    CREATE TYPE access_codes_role_enum AS ENUM ('guest', 'organizer', 'super_admin');
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'gallery_items_status_enum') THEN
    CREATE TYPE gallery_items_status_enum AS ENUM ('pending', 'approved', 'rejected');
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'guest_uploads_status_enum') THEN
    CREATE TYPE guest_uploads_status_enum AS ENUM ('pending', 'approved', 'rejected');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS access_codes (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  label varchar(64) NOT NULL UNIQUE,
  code varchar(4) NOT NULL UNIQUE,
  role access_codes_role_enum NOT NULL DEFAULT 'guest',
  attending boolean NOT NULL DEFAULT true,
  designation varchar(64),
  permissions text,
  active boolean NOT NULL DEFAULT true,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE access_codes
  ADD COLUMN IF NOT EXISTS attending boolean NOT NULL DEFAULT true;

ALTER TABLE access_codes
  ADD COLUMN IF NOT EXISTS designation varchar(64);

ALTER TABLE access_codes
  ADD COLUMN IF NOT EXISTS permissions text;

-- Argon2id/bcrypt hash for organiser/super-admin logins. Never plaintext.
-- Null for guest rows (unchanged numeric-code login) and for admin rows not
-- yet migrated off the numeric code by scripts/set-admin-password.ts.
ALTER TABLE access_codes
  ADD COLUMN IF NOT EXISTS "passwordHash" varchar;

-- Bumped whenever passwordHash is (re)set; carried in the JWT and checked by
-- AdminGuard so a password change revokes every token issued before it.
ALTER TABLE access_codes
  ADD COLUMN IF NOT EXISTS "tokenVersion" integer NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS wedding_config (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  "brideName" varchar NOT NULL DEFAULT 'Aija',
  "groomName" varchar NOT NULL DEFAULT 'Abhi',
  "weddingDate" varchar,
  "venueName" varchar,
  "venueAddress" varchar,
  "venueUrl" varchar,
  "transportDescription" text,
  "mapUrl" varchar,
  "streamUrl" varchar,
  "liveTitle" varchar,
  "liveIsActive" boolean NOT NULL DEFAULT false,
  "giftUrl" varchar,
  "themeName" varchar NOT NULL DEFAULT 'Passport Invitation'
);

ALTER TABLE wedding_config
  ADD COLUMN IF NOT EXISTS "transportDescription" text;

ALTER TABLE wedding_config
  ADD COLUMN IF NOT EXISTS "venueUrl" varchar;

CREATE TABLE IF NOT EXISTS events (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  title varchar NOT NULL,
  "eventDate" varchar NOT NULL,
  "eventTime" varchar NOT NULL,
  venue varchar NOT NULL,
  description text NOT NULL DEFAULT '',
  "sortOrder" integer NOT NULL DEFAULT 0,
  "streamUrl" varchar,
  "recordingUrl" varchar,
  "isLive" boolean NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS family_members (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  name varchar NOT NULL,
  relation varchar NOT NULL,
  side varchar NOT NULL,
  description text,
  "imageUrl" varchar,
  images text,
  "showRelation" boolean NOT NULL DEFAULT true,
  "sortOrder" integer NOT NULL DEFAULT 0
);

ALTER TABLE family_members
  ADD COLUMN IF NOT EXISTS description text;

ALTER TABLE family_members
  ADD COLUMN IF NOT EXISTS images text;

ALTER TABLE family_members
  ADD COLUMN IF NOT EXISTS "showRelation" boolean NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS gallery_items (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  title varchar NOT NULL,
  caption text NOT NULL DEFAULT '',
  "mediaUrl" varchar NOT NULL,
  "mediaType" varchar NOT NULL DEFAULT 'photo',
  status gallery_items_status_enum NOT NULL DEFAULT 'approved',
  "createdAt" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS guest_uploads (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  "guestName" varchar NOT NULL,
  caption text NOT NULL,
  "fileName" varchar NOT NULL,
  "fileUrl" varchar,
  "mediaType" varchar NOT NULL DEFAULT 'photo',
  "fileSizeBytes" bigint NOT NULL DEFAULT 0,
  status guest_uploads_status_enum NOT NULL DEFAULT 'pending',
  "moderatedBy" varchar,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS support_questions (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  "askedBy" varchar NOT NULL DEFAULT 'Guest',
  question text NOT NULL,
  answer text,
  "answeredBy" varchar,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS faq_entries (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  keyword varchar NOT NULL UNIQUE,
  answer text NOT NULL,
  active boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS visitor_previews (
  "ipHash" varchar(64) PRIMARY KEY,
  name varchar,
  "firstSeenAt" timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE visitor_previews
  ADD COLUMN IF NOT EXISTS name varchar;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payment_methods_type_enum') THEN
    CREATE TYPE payment_methods_type_enum AS ENUM ('link', 'qr', 'account');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS payment_methods (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  currency varchar(8) NOT NULL,
  type payment_methods_type_enum NOT NULL DEFAULT 'link',
  link varchar,
  "qrUrl" varchar,
  "accountDetails" text,
  description text,
  active boolean NOT NULL DEFAULT true,
  "sortOrder" integer NOT NULL DEFAULT 0,
  "createdAt" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS carousel_slides (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  "imageUrl" varchar NOT NULL,
  caption text NOT NULL DEFAULT '',
  "sortOrder" integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  "createdAt" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS translation_cache (
  hash varchar(64) PRIMARY KEY,
  lang varchar(8) NOT NULL,
  translated text NOT NULL,
  "createdAt" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS memory_reactions (
  "uploadId" varchar NOT NULL,
  emoji varchar(16) NOT NULL,
  "reactorId" varchar(64) NOT NULL,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY ("uploadId", emoji, "reactorId")
);

CREATE TABLE IF NOT EXISTS ai_notes (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  title varchar NOT NULL DEFAULT '',
  content text NOT NULL,
  "createdBy" varchar NOT NULL DEFAULT '',
  active boolean NOT NULL DEFAULT true,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);

-- Editable home hero section content (added after the initial schema).
ALTER TABLE wedding_config
  ADD COLUMN IF NOT EXISTS "heroEyebrow" varchar;

ALTER TABLE wedding_config
  ADD COLUMN IF NOT EXISTS "heroTagline" text;

ALTER TABLE wedding_config
  ADD COLUMN IF NOT EXISTS "heroCtaLabel" varchar;

ALTER TABLE wedding_config
  ADD COLUMN IF NOT EXISTS "heroBackgroundUrl" varchar;

ALTER TABLE wedding_config
  ADD COLUMN IF NOT EXISTS "heroPhotoUrl" varchar;

-- ---------------------------------------------------------------------------
-- Post grouping (build-order step 4). Tables only — nothing writes to them
-- until the grouping of existing guest_uploads is reviewed and run, and no
-- existing column changes. `status` is varchar, not an enum, because the
-- values are still being settled and a Postgres enum is hard to change later.
-- No foreign keys, matching the rest of this schema (see memory_reactions).
-- ---------------------------------------------------------------------------

-- One row per person who has ever uploaded. Rows created by the grouping
-- migration are historical identities: deviceToken is null, so nothing can
-- act as that guest until a real device claims the name.
CREATE TABLE IF NOT EXISTS guests (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  "displayName" varchar NOT NULL,
  "normalizedName" varchar NOT NULL,
  "deviceToken" varchar,
  "colorSeed" integer NOT NULL DEFAULT 0,
  "createdAt" timestamptz NOT NULL DEFAULT now()
);

-- What one guest sent in one go. `caption` is the post-level caption; the
-- per-photo captions stay on guest_uploads and are never discarded.
CREATE TABLE IF NOT EXISTS posts (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  "guestId" uuid NOT NULL,
  "eventId" uuid,
  caption text,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  status varchar NOT NULL DEFAULT 'pending',
  "reactionCount" integer NOT NULL DEFAULT 0,
  "commentCount" integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS comments (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  "postId" uuid NOT NULL,
  "guestId" uuid NOT NULL,
  body text NOT NULL,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "editedAt" timestamptz,
  status varchar NOT NULL DEFAULT 'visible'
);

CREATE INDEX IF NOT EXISTS comments_post_idx ON comments ("postId");
CREATE INDEX IF NOT EXISTS comments_created_idx ON comments ("createdAt");

-- Filled in by the grouping step, null until then. An upload with a null
-- postId is simply a row that has not been grouped yet.
ALTER TABLE guest_uploads
  ADD COLUMN IF NOT EXISTS "postId" uuid;

ALTER TABLE guest_uploads
  ADD COLUMN IF NOT EXISTS "guestId" uuid;



