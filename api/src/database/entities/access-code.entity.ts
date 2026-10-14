import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { UserRole } from '../../common/enums';

// Labels and codes are unique per workspace. Globally unique 4-digit codes
// would mean the product runs out of guest codes after 9,000 customers.
@Index(['tenantId', 'code'], { unique: true })
@Index(['tenantId', 'label'], { unique: true })
@Entity('access_codes')
export class AccessCodeEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  /**
   * Workspace this row belongs to. Nullable so the column could be added to a
   * live database without a blocking backfill; every row is backfilled to the
   * default workspace at boot and every query filters on it.
   */
  @Index()
  @Column({ type: 'uuid', nullable: true }) tenantId?: string | null;
  /**
   * The platform account this login belongs to, when it was provisioned from
   * one (an organiser's own login on a wedding they run, or a client's).
   * Null for guest codes and for team logins created inside the dashboard.
   * It is what lets a single password change reach every site this person can
   * administer, without matching on editable labels.
   */
  @Index()
  @Column({ type: 'uuid', nullable: true }) platformUserId?: string | null;
  @Column({ length: 64 }) label!: string;
  @Column({ length: 4 }) code!: string;
  @Column({ type: 'enum', enum: UserRole, default: UserRole.Guest }) role!: UserRole;
  /**
   * Only meaningful for guest codes: distinguishes an attending guest (sees the
   * "Upload memories" form) from a non-attending guest (everything except that
   * form). Always true for organiser/super-admin codes.
   */
  @Column({ default: true }) attending!: boolean;
  /** Optional job title for a team-member login, e.g. "Photographer". */
  @Column({ type: 'varchar', length: 64, nullable: true }) designation?: string | null;
  /**
   * Section keys an organiser login may manage (e.g. ['gallery','events']).
   * `null` = legacy/full organiser (all sections). Ignored for super-admin
   * (always full) and guests (no admin). See ADMIN_SECTIONS in common/enums.
   */
  @Column({ type: 'simple-array', nullable: true }) permissions?: string[] | null;
  /**
   * Organiser/super-admin logins only. Argon2id/bcrypt hash of the admin's
   * password — never the plaintext. Null for guest rows (guests still use
   * `code` alone) and legacy organiser rows until they are saved again; the
   * auth service keeps those legacy rows compatible without changing data.
   */
  @Column({ type: 'varchar', nullable: true }) passwordHash?: string | null;
  /**
   * Bumped every time `passwordHash` is (re)set. Carried in the JWT payload at
   * login and checked by AdminGuard on every request — a token whose
   * `tokenVersion` doesn't match the row's current value was issued before
   * the password was last changed, so it's rejected even though the
   * signature is still valid and it hasn't expired. This is what makes
   * setting a new password actually end every existing session.
   */
  @Column({ type: 'int', default: 0 }) tokenVersion!: number;
  @Column({ default: true }) active!: boolean;
  @CreateDateColumn() createdAt!: Date;
  @UpdateDateColumn() updatedAt!: Date;
}
