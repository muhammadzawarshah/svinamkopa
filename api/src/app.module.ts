import { ensureBudgetsSchema } from './platform/budgets/budgets.schema';
import { ensureMeetingsSchema } from './platform/meetings/meetings.schema';
import { MeetingsService } from './platform/meetings/meetings.service';
import { PlanningRemindersService } from './platform/planning/planning-reminders.service';
import { ensurePlanningSchema } from './platform/planning/planning.schema';
import { ensurePartnerSchema } from './platform/partners/schema';
import { ensureWorkspaceThemeSchema } from './platform/workspace-theme/workspace-theme.schema';
import { TaskDeadlineService } from './platform/team-chat/task-deadline.service';
import { ensureTeamChatSchema } from './platform/team-chat/team-chat.schema';
import { Logger, Module, OnApplicationBootstrap } from '@nestjs/common';
import { APP_GUARD, ModuleRef } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AdminModule } from './modules/admin/admin.module';
import { AccessModule } from './modules/access/access.module';
import { AccessCodesModule } from './modules/access-codes/access-codes.module';
import { AuthModule } from './modules/auth/auth.module';
import { ChatbotModule } from './modules/chatbot/chatbot.module';
import { TranslationModule } from './modules/translation/translation.module';
import { UploadsModule } from './modules/uploads/uploads.module';
import { WeddingModule } from './modules/wedding/wedding.module';
import { PlatformModule } from './platform/platform.module';
import { DEFAULT_TENANT_SLUG, TENANT_SCOPED_TABLES } from './platform/tenancy/tenant.constants';
import { PlansService } from './platform/plans/plans.service';
import { ensureCustomerDataSchema } from './platform/customer-data/schema';
import { PlatformAuthService } from './platform/auth/platform-auth.service';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        url: config.get('DATABASE_URL', 'postgres://wedding:wedding@localhost:5432/wedding'),
        autoLoadEntities: true,
        synchronize: config.get('NODE_ENV') !== 'production',
        retryAttempts: 2,
        retryDelay: 1000,
      }),
    }),
    // Baseline rate limit for every route; sensitive routes (login, uploads,
    // reactions) apply a tighter @Throttle override on top of this.
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    AccessModule,
    AuthModule,
    WeddingModule,
    UploadsModule,
    ChatbotModule,
    TranslationModule,
    AdminModule,
    AccessCodesModule,
    // Accounts, packages, payments and the platform dashboard. Also installs
    // the middleware that resolves a workspace for every request above.
    PlatformModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule implements OnApplicationBootstrap {
  private readonly logger = new Logger(AppModule.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly config: ConfigService,
    private readonly moduleRef: ModuleRef,
  ) {}

  async onApplicationBootstrap() {
    // A guessable or missing JWT secret in production lets anyone forge an
    // admin session — fail loudly at boot instead of shipping it silently.
    const jwtSecret = this.config.get<string>('JWT_SECRET');
    const isProd = this.config.get('NODE_ENV') === 'production';
    if (isProd && (!jwtSecret || jwtSecret === 'dev-secret' || jwtSecret === 'replace-with-a-long-random-development-secret' || jwtSecret.length < 32)) {
      throw new Error('JWT_SECRET must be set to a random string of at least 32 characters in production.');
    }

    // Argon2id/bcrypt hash for organiser/super-admin logins — replaces the
    // 4-digit numeric code for those two roles (guests are unaffected).
    // Null until scripts/set-admin-password.ts sets it for a given login.
    await this.dataSource.query(
      'ALTER TABLE IF EXISTS access_codes ADD COLUMN IF NOT EXISTS "passwordHash" varchar',
    );
    // Revocation counter for admin sessions — see AccessCodeEntity.tokenVersion.
    await this.dataSource.query(
      'ALTER TABLE IF EXISTS access_codes ADD COLUMN IF NOT EXISTS "tokenVersion" integer NOT NULL DEFAULT 0',
    );
    await this.dataSource.query(
      'ALTER TABLE IF EXISTS wedding_config ADD COLUMN IF NOT EXISTS "transportDescription" text',
    );
    await this.dataSource.query('ALTER TABLE IF EXISTS wedding_config ADD COLUMN IF NOT EXISTS "venueUrl" varchar');
    // Editable home hero section content.
    await this.dataSource.query('ALTER TABLE IF EXISTS wedding_config ADD COLUMN IF NOT EXISTS "heroEyebrow" varchar');
    await this.dataSource.query('ALTER TABLE IF EXISTS wedding_config ADD COLUMN IF NOT EXISTS "heroTagline" text');
    await this.dataSource.query('ALTER TABLE IF EXISTS wedding_config ADD COLUMN IF NOT EXISTS "heroCtaLabel" varchar');
    await this.dataSource.query('ALTER TABLE IF EXISTS wedding_config ADD COLUMN IF NOT EXISTS "heroBackgroundUrl" varchar');
    await this.dataSource.query('ALTER TABLE IF EXISTS wedding_config ADD COLUMN IF NOT EXISTS "heroPhotoUrl" varchar');
    // Memories cover is intentionally separate from the main website hero.
    await this.dataSource.query('ALTER TABLE IF EXISTS wedding_config ADD COLUMN IF NOT EXISTS "memoriesCoverUrl" varchar');
    // Visitor name captured once per IP at the access gate.
    await this.dataSource.query('ALTER TABLE IF EXISTS visitor_previews ADD COLUMN IF NOT EXISTS name varchar');
    // AI translation cache (one row per string per language).
    await this.dataSource.query(
      'CREATE TABLE IF NOT EXISTS translation_cache (' +
        'hash varchar(64) PRIMARY KEY, ' +
        'lang varchar(8) NOT NULL, ' +
        'translated text NOT NULL, ' +
        '"createdAt" timestamptz NOT NULL DEFAULT now())',
    );
    // Stored translations with their source text, so a super admin can see and
    // correct them. Corrections (origin = 'admin') are never overwritten by the AI.
    await this.dataSource.query(
      'CREATE TABLE IF NOT EXISTS translation_entries (' +
        'hash varchar(64) PRIMARY KEY, ' +
        'lang varchar(8) NOT NULL, ' +
        'source text NOT NULL, ' +
        'translated text NOT NULL, ' +
        "origin varchar(16) NOT NULL DEFAULT 'ai', " +
        '"updatedBy" varchar(160), ' +
        '"createdAt" timestamptz NOT NULL DEFAULT now(), ' +
        '"updatedAt" timestamptz NOT NULL DEFAULT now())',
    );
    await this.dataSource.query(
      'CREATE INDEX IF NOT EXISTS translation_entries_lang_origin ON translation_entries (lang, origin)',
    );
    // Emoji reactions on guest memories (per memory, emoji, device).
    await this.dataSource.query(
      'CREATE TABLE IF NOT EXISTS memory_reactions (' +
        '"uploadId" varchar NOT NULL, ' +
        'emoji varchar(16) NOT NULL, ' +
        '"reactorId" varchar(64) NOT NULL, ' +
        '"createdAt" timestamptz NOT NULL DEFAULT now(), ' +
        'PRIMARY KEY ("uploadId", emoji, "reactorId"))',
    );
    // Multiple photos + relationship-tag toggle for family members.
    await this.dataSource.query('ALTER TABLE IF EXISTS family_members ADD COLUMN IF NOT EXISTS images text');
    await this.dataSource.query('ALTER TABLE IF EXISTS family_members ADD COLUMN IF NOT EXISTS "showRelation" boolean NOT NULL DEFAULT true');
    // Optional event tag on a guest upload, set at submission time or later by an admin bulk-assign action.
    await this.dataSource.query('ALTER TABLE IF EXISTS guest_uploads ADD COLUMN IF NOT EXISTS "eventId" uuid');
    // Upload destination: existing rows remain feed posts; story uploads are
    // queried separately and still pass through the same moderation status.
    await this.dataSource.query(
      `ALTER TABLE IF EXISTS guest_uploads ADD COLUMN IF NOT EXISTS "contentType" varchar NOT NULL DEFAULT 'post'`,
    );
    // Real dimensions + a tiny blur placeholder, computed at upload time for photos (memories album grid).
    await this.dataSource.query('ALTER TABLE IF EXISTS guest_uploads ADD COLUMN IF NOT EXISTS width integer');
    await this.dataSource.query('ALTER TABLE IF EXISTS guest_uploads ADD COLUMN IF NOT EXISTS height integer');
    await this.dataSource.query('ALTER TABLE IF EXISTS guest_uploads ADD COLUMN IF NOT EXISTS blurhash varchar');
    // --- Post grouping (build-order step 4) ---
    // Tables only. Nothing writes to them yet: the grouping of existing
    // guest_uploads into posts is a separate, reviewed step, and until it runs
    // these stay empty and guest_uploads keeps working exactly as before.
    // No entities are mapped to them, so TypeORM synchronize leaves them alone.
    //
    // `status` on posts/comments is varchar rather than an enum: the eventual
    // values ('pending'/'approved'/'hidden', 'visible'/'hidden') are still
    // being settled, and a Postgres enum is far harder to change later than a
    // check on the way in.
    await this.dataSource.query(
      'CREATE TABLE IF NOT EXISTS guests (' +
        'id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), ' +
        '"displayName" varchar NOT NULL, ' +
        '"normalizedName" varchar NOT NULL, ' +
        '"deviceToken" varchar, ' +
        '"colorSeed" integer NOT NULL DEFAULT 0, ' +
        '"createdAt" timestamptz NOT NULL DEFAULT now())',
    );
    await this.dataSource.query(
      'CREATE TABLE IF NOT EXISTS posts (' +
        'id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), ' +
        '"guestId" uuid NOT NULL, ' +
        '"eventId" uuid, ' +
        'caption text, ' +
        '"createdAt" timestamptz NOT NULL DEFAULT now(), ' +
        "status varchar NOT NULL DEFAULT 'pending', " +
        '"reactionCount" integer NOT NULL DEFAULT 0, ' +
        '"commentCount" integer NOT NULL DEFAULT 0)',
    );
    await this.dataSource.query(
      'CREATE TABLE IF NOT EXISTS comments (' +
        'id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), ' +
        '"postId" uuid NOT NULL, ' +
        '"guestId" uuid NOT NULL, ' +
        'body text NOT NULL, ' +
        '"createdAt" timestamptz NOT NULL DEFAULT now(), ' +
        '"editedAt" timestamptz, ' +
        "status varchar NOT NULL DEFAULT 'visible')",
    );
    await this.dataSource.query('CREATE INDEX IF NOT EXISTS comments_post_idx ON comments ("postId")');
    await this.dataSource.query('CREATE INDEX IF NOT EXISTS comments_created_idx ON comments ("createdAt")');
    // Both nullable and both unset: a row keeps working untouched until the
    // grouping step fills them in.
    await this.dataSource.query('ALTER TABLE IF EXISTS guest_uploads ADD COLUMN IF NOT EXISTS "postId" uuid');
    await this.dataSource.query('ALTER TABLE IF EXISTS guest_uploads ADD COLUMN IF NOT EXISTS "guestId" uuid');
    // Optional voice notes belong only to image uploads. Existing rows remain
    // untouched, and video responses deliberately ignore this nullable field.
    await this.dataSource.query('ALTER TABLE IF EXISTS guest_uploads ADD COLUMN IF NOT EXISTS voice_note_url varchar');
    // Admin-curated gallery photos can also be tagged to an event, so they show
    // up in that event's memories chapter alongside guest uploads.
    await this.dataSource.query('ALTER TABLE IF EXISTS gallery_items ADD COLUMN IF NOT EXISTS "eventId" uuid');
    await this.dataSource.query('ALTER TABLE IF EXISTS gallery_items ADD COLUMN IF NOT EXISTS width integer');
    await this.dataSource.query('ALTER TABLE IF EXISTS gallery_items ADD COLUMN IF NOT EXISTS height integer');
    await this.dataSource.query('ALTER TABLE IF EXISTS gallery_items ADD COLUMN IF NOT EXISTS blurhash varchar');
    // Gift/payment methods — ensure the enum type + table exist in production,
    // where TypeORM synchronize is off.
    await this.dataSource.query(
      "DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payment_methods_type_enum') THEN CREATE TYPE payment_methods_type_enum AS ENUM ('link','qr','account'); END IF; END $$;",
    );
    await this.dataSource.query(
      'CREATE TABLE IF NOT EXISTS payment_methods (' +
        'id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), ' +
        'name varchar, "logoUrl" varchar, ' +
        'currency varchar(8) NOT NULL, ' +
        "type payment_methods_type_enum NOT NULL DEFAULT 'link', " +
        'link varchar, "qrUrl" varchar, "accountDetails" text, description text, ' +
        'active boolean NOT NULL DEFAULT true, "sortOrder" integer NOT NULL DEFAULT 0, ' +
        '"createdAt" timestamptz NOT NULL DEFAULT now())',
    );
    await this.dataSource.query('ALTER TABLE IF EXISTS payment_methods ADD COLUMN IF NOT EXISTS name varchar');
    await this.dataSource.query('ALTER TABLE IF EXISTS payment_methods ADD COLUMN IF NOT EXISTS "logoUrl" varchar');
    await this.ensurePlatformSchema();
    await this.dataSource.query('ALTER TABLE IF EXISTS platform_users ADD COLUMN IF NOT EXISTS "contactNumber" varchar(25)');
    // Order matters: the organiser layer indexes and alters `tenants`, and
    // `CREATE INDEX IF NOT EXISTS` does not tolerate a missing table the way
    // `ALTER TABLE IF EXISTS` does. On a database still on the original
    // single-wedding schema, `tenants` does not exist until the line above it.
    await this.ensureMultiTenantSchema();
    await this.ensureOrganizerSchema();
    await ensurePartnerSchema(this.dataSource);
    await ensureTeamChatSchema(this.dataSource);
    await ensurePlanningSchema(this.dataSource);
    await ensureMeetingsSchema(this.dataSource);
    await ensureBudgetsSchema(this.dataSource);
    await ensureWorkspaceThemeSchema(this.dataSource);
    await this.dataSource.query('ALTER TABLE IF EXISTS platform_users ADD COLUMN IF NOT EXISTS "jobRole" varchar');
    await this.dataSource.query('ALTER TABLE IF EXISTS tenant_invites ADD COLUMN IF NOT EXISTS "jobRole" varchar');
    await this.dataSource.query('ALTER TABLE IF EXISTS organizations ADD COLUMN IF NOT EXISTS "logoUrl" varchar');
    await this.dataSource.query('ALTER TABLE IF EXISTS wedding_config ADD COLUMN IF NOT EXISTS "logoUrl" varchar');
    await this.dataSource.query('ALTER TABLE IF EXISTS wedding_config ADD COLUMN IF NOT EXISTS "siteCustomization" jsonb');

    // AI knowledge notes — ensure the table exists in production, where TypeORM
    // synchronize is off (this table was added after the initial schema).
    await this.dataSource.query(
      'CREATE TABLE IF NOT EXISTS ai_notes (' +
        'id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), ' +
        "title varchar NOT NULL DEFAULT '', " +
        'content text NOT NULL, ' +
        "\"createdBy\" varchar NOT NULL DEFAULT '', " +
        'active boolean NOT NULL DEFAULT true, ' +
        '"createdAt" timestamptz NOT NULL DEFAULT now(), ' +
        '"updatedAt" timestamptz NOT NULL DEFAULT now())',
    );

    await ensureCustomerDataSchema(this.dataSource);
    await this.seedPlatform();
    this.moduleRef.get(TaskDeadlineService, { strict: false }).start();
    this.moduleRef.get(PlanningRemindersService, { strict: false }).start();
    this.moduleRef.get(MeetingsService, { strict: false }).start();
  }

  /**
   * Packages and the platform owner's login, seeded once the tables above
   * exist. Failures are logged rather than thrown: a missing
   * PLATFORM_SUPERADMIN_* pair is a normal single-site deployment, not a
   * reason to refuse to start.
   */
  private async seedPlatform() {
    try {
      await this.moduleRef.get(PlansService, { strict: false }).seed();
      await this.moduleRef.get(PlatformAuthService, { strict: false }).ensurePlatformSuperAdmin();
      await this.moduleRef.get(PlatformAuthService, { strict: false }).ensurePlatformSupport();
      await this.moduleRef.get(PlatformAuthService, { strict: false }).ensurePlatformDeveloper();
      await this.moduleRef.get(PlatformAuthService, { strict: false }).ensureBusinessAccounts();
    } catch (error) {
      this.logger.warn(`Platform seeding skipped: ${(error as Error).message}`);
    }
  }

  /**
   * Creates the SaaS-layer tables. Like the statements above, this is the
   * migration in production, where TypeORM synchronize is off.
   */
  private async ensurePlatformSchema() {
    await this.dataSource.query(
      'CREATE TABLE IF NOT EXISTS platform_users (' +
        'id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), ' +
        'email varchar(160) NOT NULL UNIQUE, ' +
        '"passwordHash" varchar NOT NULL, ' +
        '"fullName" varchar(120) NOT NULL, ' +
        "role varchar NOT NULL DEFAULT 'owner', " +
        '"tenantId" uuid, ' +
        'active boolean NOT NULL DEFAULT true, ' +
        '"tokenVersion" integer NOT NULL DEFAULT 0, ' +
        '"lastLoginAt" timestamptz, ' +
        '"createdAt" timestamptz NOT NULL DEFAULT now(), ' +
        '"updatedAt" timestamptz NOT NULL DEFAULT now())',
    );
    await this.dataSource.query(
      'CREATE TABLE IF NOT EXISTS plans (' +
        'id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), ' +
        'key varchar(32) NOT NULL UNIQUE, ' +
        'name varchar(80) NOT NULL, ' +
        'tagline varchar, description text, highlights text, ' +
        '"priceMonthly" integer NOT NULL DEFAULT 0, ' +
        '"priceYearly" integer NOT NULL DEFAULT 0, ' +
        '"priceLifetime" integer NOT NULL DEFAULT 0, ' +
        "currency varchar(8) NOT NULL DEFAULT 'EUR', " +
        'featured boolean NOT NULL DEFAULT false, ' +
        'active boolean NOT NULL DEFAULT true, ' +
        '"sortOrder" integer NOT NULL DEFAULT 0, ' +
        '"createdAt" timestamptz NOT NULL DEFAULT now(), ' +
        '"updatedAt" timestamptz NOT NULL DEFAULT now())',
    );
    // `highlights` originally used TypeORM's comma-delimited simple-array.
    // Convert legacy text rows once to JSON arrays without dropping or
    // rewriting any customer-entered bullets; future edits can safely contain
    // commas. The column stays `text`, which is what simple-json stores.
    await this.dataSource.query(
      "UPDATE plans SET highlights = array_to_json(string_to_array(highlights, ','))::text " +
        "WHERE highlights IS NOT NULL AND highlights NOT LIKE '[%'",
    );
    await this.dataSource.query(
      'CREATE TABLE IF NOT EXISTS subscriptions (' +
        'id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), ' +
        '"tenantId" uuid NOT NULL, ' +
        '"planKey" varchar(32) NOT NULL, ' +
        '"billingCycle" varchar(16) NOT NULL, ' +
        "status varchar NOT NULL DEFAULT 'pending', " +
        'provider varchar, "providerRef" varchar, ' +
        'amount integer NOT NULL DEFAULT 0, ' +
        "currency varchar(8) NOT NULL DEFAULT 'EUR', " +
        '"startedAt" timestamptz, "expiresAt" timestamptz, ' +
        '"isTrial" boolean NOT NULL DEFAULT false, ' +
        '"createdAt" timestamptz NOT NULL DEFAULT now(), ' +
        '"updatedAt" timestamptz NOT NULL DEFAULT now())',
    );
    await this.dataSource.query('CREATE INDEX IF NOT EXISTS subscriptions_tenant_idx ON subscriptions ("tenantId")');
    await this.dataSource.query(
      'CREATE TABLE IF NOT EXISTS platform_payments (' +
        'id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), ' +
        '"tenantId" uuid NOT NULL, "subscriptionId" uuid, ' +
        'provider varchar(16) NOT NULL, ' +
        // Unique so a webhook delivered twice cannot be counted twice.
        '"providerRef" varchar(160) NOT NULL UNIQUE, ' +
        "status varchar NOT NULL DEFAULT 'pending', " +
        '"planKey" varchar(32) NOT NULL, ' +
        '"billingCycle" varchar(16) NOT NULL, ' +
        'amount integer NOT NULL, ' +
        "currency varchar(8) NOT NULL DEFAULT 'EUR', " +
        '"payerEmail" varchar, "paidAt" timestamptz, ' +
        '"createdAt" timestamptz NOT NULL DEFAULT now())',
    );
    await this.dataSource.query('CREATE INDEX IF NOT EXISTS platform_payments_tenant_idx ON platform_payments ("tenantId")');
    await this.dataSource.query(
      'CREATE TABLE IF NOT EXISTS platform_login_events (' +
        'id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), ' +
        '"userId" uuid, email varchar(160) NOT NULL, "tenantId" uuid, ' +
        'success boolean NOT NULL DEFAULT false, ' +
        'ip varchar, "userAgent" varchar, ' +
        '"createdAt" timestamptz NOT NULL DEFAULT now())',
    );
    await this.dataSource.query('CREATE INDEX IF NOT EXISTS platform_login_events_email_idx ON platform_login_events (email)');
    // Marketing images the platform owner has replaced. Only overrides are
    // stored; an absent row means the page uses the image it ships with.
    await this.dataSource.query(
      'CREATE TABLE IF NOT EXISTS site_assets (' +
        'id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), ' +
        'key varchar(32) NOT NULL UNIQUE, ' +
        'url varchar NOT NULL, ' +
        '"updatedBy" varchar, ' +
        '"updatedAt" timestamptz NOT NULL DEFAULT now())',
    );
    // Landing page text changed by the platform owner; absent rows use the shipped text.
    await this.dataSource.query(
      'CREATE TABLE IF NOT EXISTS landing_copy (' +
        'id varchar(120) PRIMARY KEY, ' +
        'lang varchar(8) NOT NULL, ' +
        'key varchar(100) NOT NULL, ' +
        'value text NOT NULL, ' +
        '"updatedBy" varchar, ' +
        '"updatedAt" timestamptz NOT NULL DEFAULT now())',
    );
    // Password reset links. Only hashes are stored; see PasswordResetEntity.
    await this.dataSource.query(
      'CREATE TABLE IF NOT EXISTS password_resets (' +
        'id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), ' +
        '"userId" uuid NOT NULL, ' +
        '"tokenHash" varchar(64) NOT NULL UNIQUE, ' +
        '"expiresAt" timestamptz NOT NULL, ' +
        '"usedAt" timestamptz, ' +
        '"createdAt" timestamptz NOT NULL DEFAULT now())',
    );
    await this.dataSource.query('CREATE INDEX IF NOT EXISTS password_resets_user_idx ON password_resets ("userId")');
    // Emailed one-time codes for sign-up, sign-in and password reset. Only
    // hashes are stored; see AuthCodeEntity.
    await this.dataSource.query(
      'CREATE TABLE IF NOT EXISTS platform_auth_codes (' +
        'id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), ' +
        '"challengeHash" varchar(64) NOT NULL UNIQUE, ' +
        '"userId" uuid NOT NULL, ' +
        'purpose varchar(16) NOT NULL, ' +
        '"codeHash" varchar(64) NOT NULL, ' +
        'attempts int NOT NULL DEFAULT 0, ' +
        '"sentAt" timestamptz NOT NULL, ' +
        '"expiresAt" timestamptz NOT NULL, ' +
        '"usedAt" timestamptz, ' +
        '"createdAt" timestamptz NOT NULL DEFAULT now())',
    );
    await this.dataSource.query('CREATE INDEX IF NOT EXISTS platform_auth_codes_user_idx ON platform_auth_codes ("userId")');
  }

  /**
   * The organiser layer: one business owning many weddings, each wedding with
   * its own client account. Additive only — every column is nullable and every
   * existing direct-signup couple keeps working with `organizationId` null.
   */
  private async ensureOrganizerSchema() {
    await this.dataSource.query(
      'CREATE TABLE IF NOT EXISTS organizations (' +
        'id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), ' +
        'name varchar(120) NOT NULL, ' +
        'slug varchar(64) NOT NULL UNIQUE, ' +
        '"ownerUserId" uuid NOT NULL, ' +
        '"billingEmail" varchar, ' +
        "status varchar NOT NULL DEFAULT 'active', " +
        '"createdAt" timestamptz NOT NULL DEFAULT now(), ' +
        '"updatedAt" timestamptz NOT NULL DEFAULT now())',
    );
    await this.dataSource.query('CREATE INDEX IF NOT EXISTS organizations_owner_idx ON organizations ("ownerUserId")');
    await this.dataSource.query('ALTER TABLE IF EXISTS organizations ADD COLUMN IF NOT EXISTS "trialStartedAt" timestamptz');
    await this.dataSource.query('ALTER TABLE IF EXISTS organizations ADD COLUMN IF NOT EXISTS "trialExpiresAt" timestamptz');

    await this.dataSource.query('ALTER TABLE IF EXISTS tenants ADD COLUMN IF NOT EXISTS "organizationId" uuid');
    await this.dataSource.query('ALTER TABLE IF EXISTS tenants ADD COLUMN IF NOT EXISTS "clientEmail" varchar');
    await this.dataSource.query('ALTER TABLE IF EXISTS tenants ADD COLUMN IF NOT EXISTS "weddingDate" date');
    await this.dataSource.query('CREATE INDEX IF NOT EXISTS tenants_organization_idx ON tenants ("organizationId")');
    await this.dataSource.query('ALTER TABLE IF EXISTS platform_users ADD COLUMN IF NOT EXISTS "organizationId" uuid');
    await this.dataSource.query('ALTER TABLE IF EXISTS platform_users ADD COLUMN IF NOT EXISTS "trialWelcomeSeenAt" timestamptz');
    await this.dataSource.query(
      'CREATE TABLE IF NOT EXISTS newsletter_contacts (' +
        'email varchar(160) PRIMARY KEY, ' +
        '"fullName" varchar(120), ' +
        "source varchar(32) NOT NULL DEFAULT 'deleted_account', " +
        'subscribed boolean NOT NULL DEFAULT true, ' +
        '"deletedAt" timestamptz, ' +
        '"rejoinedAt" timestamptz, ' +
        '"createdAt" timestamptz NOT NULL DEFAULT now(), ' +
        '"updatedAt" timestamptz NOT NULL DEFAULT now())',
    );
    await this.dataSource.query(
      'CREATE INDEX IF NOT EXISTS platform_users_organization_idx ON platform_users ("organizationId")',
    );

    await this.dataSource.query(
      'CREATE TABLE IF NOT EXISTS tenant_members (' +
        'id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), ' +
        '"tenantId" uuid NOT NULL, ' +
        '"userId" uuid NOT NULL, ' +
        "role varchar NOT NULL DEFAULT 'client_owner', " +
        'permissions text, ' +
        '"invitedByUserId" uuid, ' +
        '"createdAt" timestamptz NOT NULL DEFAULT now(), ' +
        '"updatedAt" timestamptz NOT NULL DEFAULT now())',
    );
    // One membership per person per wedding: re-inviting an existing client
    // has to update their access, never silently create a second grant.
    await this.dataSource.query(
      'CREATE UNIQUE INDEX IF NOT EXISTS tenant_members_tenant_user_idx ON tenant_members ("tenantId", "userId")',
    );
    await this.dataSource.query('CREATE INDEX IF NOT EXISTS tenant_members_user_idx ON tenant_members ("userId")');

    await this.dataSource.query(
      'CREATE TABLE IF NOT EXISTS tenant_invites (' +
        'id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), ' +
        '"tenantId" uuid NOT NULL, ' +
        'email varchar(160) NOT NULL, ' +
        '"tokenHash" varchar(64) NOT NULL UNIQUE, ' +
        "role varchar NOT NULL DEFAULT 'client_owner', " +
        'permissions text, ' +
        '"invitedByUserId" uuid, ' +
        '"expiresAt" timestamptz NOT NULL, ' +
        '"acceptedAt" timestamptz, ' +
        '"createdAt" timestamptz NOT NULL DEFAULT now())',
    );
    await this.dataSource.query('CREATE INDEX IF NOT EXISTS tenant_invites_tenant_idx ON tenant_invites ("tenantId")');
    // An invitation is either to one wedding or to the organiser's business.
    // `tenantId` was required when only the first kind existed.
    await this.dataSource.query('ALTER TABLE IF EXISTS tenant_invites ALTER COLUMN "tenantId" DROP NOT NULL');
    await this.dataSource.query('ALTER TABLE IF EXISTS tenant_invites ADD COLUMN IF NOT EXISTS "organizationId" uuid');
    await this.dataSource.query(
      'CREATE INDEX IF NOT EXISTS tenant_invites_organization_idx ON tenant_invites ("organizationId")',
    );

    // Links a wedding-site login back to the platform account that owns it,
    // so one password change updates every site that person administers.
    await this.dataSource.query('ALTER TABLE IF EXISTS access_codes ADD COLUMN IF NOT EXISTS "platformUserId" uuid');
    await this.dataSource.query(
      'CREATE INDEX IF NOT EXISTS access_codes_platform_user_idx ON access_codes ("platformUserId")',
    );
  }

  /**
   * Turns the original single-wedding schema into a multi-workspace one.
   *
   * Every step is idempotent and safe to re-run, because in production
   * (`synchronize: false`) this method *is* the migration. The order matters:
   * add the columns, create the workspace that owns the existing data,
   * backfill, and only then replace the global unique constraints with
   * per-workspace ones — swapping them first would reject the backfill.
   */
  private async ensureMultiTenantSchema() {
    for (const table of TENANT_SCOPED_TABLES) {
      await this.dataSource.query(
        `ALTER TABLE IF EXISTS ${table} ADD COLUMN IF NOT EXISTS "tenantId" uuid`,
      );
      await this.dataSource.query(
        `CREATE INDEX IF NOT EXISTS ${table}_tenant_idx ON ${table} ("tenantId")`,
      );
    }

    // The workspace that owns everything created before the product became
    // multi-tenant. Inserted directly so this runs before any service starts.
    await this.dataSource.query(
      'CREATE TABLE IF NOT EXISTS tenants (' +
        'id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), ' +
        'name varchar(120) NOT NULL, ' +
        'slug varchar(64) NOT NULL UNIQUE, ' +
        "status varchar NOT NULL DEFAULT 'active', " +
        '"ownerEmail" varchar, ' +
        '"createdAt" timestamptz NOT NULL DEFAULT now(), ' +
        '"updatedAt" timestamptz NOT NULL DEFAULT now())',
    );
    await this.dataSource.query(
      'INSERT INTO tenants (name, slug) VALUES ($1, $2) ON CONFLICT (slug) DO NOTHING',
      ['Aija & Abhi', DEFAULT_TENANT_SLUG],
    );
    const [defaultTenant] = await this.dataSource.query<{ id: string }[]>(
      'SELECT id FROM tenants WHERE slug = $1',
      [DEFAULT_TENANT_SLUG],
    );
    if (defaultTenant) {
      for (const table of TENANT_SCOPED_TABLES) {
        await this.dataSource.query(
          `UPDATE ${table} SET "tenantId" = $1 WHERE "tenantId" IS NULL`,
          [defaultTenant.id],
        );
      }
    }

    // A 4-digit guest code and a login label only have to be unique inside one
    // workspace. Leaving the original global constraints in place would mean
    // the 9,001st customer could not be given a guest code at all.
    await this.dataSource.query('ALTER TABLE IF EXISTS access_codes DROP CONSTRAINT IF EXISTS "UQ_access_codes_code"');
    for (const constraint of await this.dataSource.query<{ conname: string }[]>(
      "SELECT conname FROM pg_constraint WHERE conrelid = 'access_codes'::regclass AND contype = 'u'",
    ).catch(() => [])) {
      await this.dataSource.query(`ALTER TABLE access_codes DROP CONSTRAINT IF EXISTS "${constraint.conname}"`);
    }
    for (const constraint of await this.dataSource.query<{ conname: string }[]>(
      "SELECT conname FROM pg_constraint WHERE conrelid = 'faq_entries'::regclass AND contype = 'u'",
    ).catch(() => [])) {
      await this.dataSource.query(`ALTER TABLE faq_entries DROP CONSTRAINT IF EXISTS "${constraint.conname}"`);
    }
    await this.dataSource.query(
      'CREATE UNIQUE INDEX IF NOT EXISTS access_codes_tenant_code_idx ON access_codes ("tenantId", code)',
    );
    await this.dataSource.query(
      'CREATE UNIQUE INDEX IF NOT EXISTS access_codes_tenant_label_idx ON access_codes ("tenantId", label)',
    );
    await this.dataSource.query(
      'CREATE UNIQUE INDEX IF NOT EXISTS faq_entries_tenant_keyword_idx ON faq_entries ("tenantId", keyword)',
    );
  }
}
