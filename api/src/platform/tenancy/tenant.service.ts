import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { WeddingConfigEntity } from '../../database/entities';
import { OrganizationEntity, TenantEntity } from '../entities';
import { TenantStatus } from '../platform.enums';
import { WeddingDateService } from '../customer-data/wedding-date.service';
import { DEFAULT_TENANT_SLUG } from './tenant.constants';

@Injectable()
export class TenantService {
  /**
   * Slug/id -> tenant id. Resolution happens on essentially every public
   * request, and tenants change far less often than they are read, so the
   * lookup is memoised for the process lifetime and invalidated on write.
   */
  private readonly cache = new Map<string, string>();

  constructor(
    private readonly dates: WeddingDateService,
    @InjectRepository(TenantEntity) private readonly tenants: Repository<TenantEntity>,
    @InjectRepository(OrganizationEntity) private readonly organizations: Repository<OrganizationEntity>,
  ) {}

  /** Resolves a slug or uuid to a tenant id, or null when there is no match. */
  async resolve(slugOrId: string | undefined | null): Promise<string | null> {
    const key = slugOrId?.trim().toLowerCase();
    if (!key) return null;
    const cached = this.cache.get(key);
    if (cached) return cached;
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key);
    const tenant = await this.tenants
      .findOne({ where: isUuid ? { id: key } : { slug: key } })
      .catch(() => null);
    if (!tenant) return null;
    this.cache.set(key, tenant.id);
    return tenant.id;
  }

  /** The workspace every legacy row belongs to; created at boot if missing. */
  async defaultTenantId(): Promise<string> {
    const resolved = await this.resolve(DEFAULT_TENANT_SLUG);
    if (resolved) return resolved;
    const created = await this.tenants.save(
      this.tenants.create({ name: 'Aija & Abhi', slug: DEFAULT_TENANT_SLUG, status: TenantStatus.Active }),
    );
    this.cache.set(DEFAULT_TENANT_SLUG, created.id);
    return created.id;
  }

  async byId(id: string): Promise<TenantEntity> {
    const tenant = await this.tenants.findOne({ where: { id } });
    if (!tenant) throw new NotFoundException('Workspace not found');
    return tenant;
  }

  /** Resolve branding only from this wedding and its owning organisation. */
  async branding(tenantId: string): Promise<string | null> {
    const tenant = await this.byId(tenantId);
    const config = await this.tenants.manager.findOne(WeddingConfigEntity, { where: { tenantId } });
    if (config?.logoUrl) return config.logoUrl;
    if (!tenant.organizationId) return null;
    const organization = await this.organizations.findOne({ where: { id: tenant.organizationId } });
    return organization?.status === TenantStatus.Active ? organization.logoUrl || null : null;
  }

  /** Resolve organization info for a wedding workspace. */
  async organizationForTenant(tenantId: string): Promise<{ id: string; name: string; logoUrl: string | null } | null> {
    const tenant = await this.byId(tenantId);
    if (!tenant.organizationId) return null;
    const organization = await this.organizations.findOne({ where: { id: tenant.organizationId } });
    if (!organization || organization.status !== TenantStatus.Active) return null;
    return { id: organization.id, name: organization.name, logoUrl: organization.logoUrl ?? null };
  }

  /**
   * Turns a name into a URL-safe slug, appending a counter when the obvious one
   * is taken. Reserved words are prefixed rather than rejected so signup never
   * dead-ends on a name the customer cannot change.
   *
   * Weddings and organiser businesses share one namespace, and both tables are
   * checked: they are handed out from the same `/s/<slug>` URL space, and
   * checking only one of them means the second "Karachi Weddings" to sign up
   * is offered a slug that then fails its unique constraint on insert.
   */
  async uniqueSlug(name: string): Promise<string> {
    const reserved = new Set(['admin', 'api', 'app', 'dashboard', 'login', 'signup', 'pricing', 'superadmin', 'www']);
    let base = name
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48);
    if (!base) base = 'wedding';
    if (reserved.has(base)) base = `${base}-site`;
    for (let attempt = 0; ; attempt += 1) {
      const candidate = attempt === 0 ? base : `${base}-${attempt + 1}`;
      const [tenantClash, organizationClash] = await Promise.all([
        this.tenants.findOne({ where: { slug: candidate } }),
        this.organizations.findOne({ where: { slug: candidate } }),
      ]);
      if (!tenantClash && !organizationClash) return candidate;
    }
  }

  /**
   * A new workspace. `organizationId` is what separates a wedding an organiser
   * runs for a client from a couple's own direct signup; the rest of the
   * product treats the two identically.
   */
  create(input: {
    name: string;
    slug: string;
    ownerEmail: string;
    organizationId?: string | null;
    clientEmail?: string | null;
    weddingDate?: string | null;
  }, manager?: EntityManager) {
    this.cache.delete(input.slug);
    const repository = manager?.getRepository(TenantEntity) ?? this.tenants;
    return repository.save(
      repository.create({
        name: input.name,
        slug: input.slug,
        ownerEmail: input.ownerEmail,
        organizationId: input.organizationId ?? null,
        clientEmail: input.clientEmail ?? null,
        weddingDate: input.weddingDate ?? null,
        status: TenantStatus.Active,
      }),
    );
  }

  /** Every wedding one organisation owns, newest first. */
  listForOrganization(organizationId: string) {
    return this.tenants.find({ where: { organizationId }, order: { createdAt: 'DESC' }, take: 500 });
  }

  async update(id: string, patch: Partial<Pick<TenantEntity, 'name' | 'clientEmail' | 'weddingDate'>>) {
    return (await this.dates.update(id,patch)).tenant;
  }

  async setStatus(id: string, status: TenantStatus) {
    const tenant = await this.byId(id);
    tenant.status = status;
    return this.tenants.save(tenant);
  }
}
