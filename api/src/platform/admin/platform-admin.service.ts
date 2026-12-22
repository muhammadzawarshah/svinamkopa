import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { AccessCodeEntity, GuestUploadEntity } from '../../database/entities';
import { SubscriptionsService } from '../billing/subscriptions.service';
import {
  LoginEventEntity,
  OrganizationEntity,
  PaymentEntity,
  PlatformUserEntity,
  SubscriptionEntity,
  TenantEntity,
} from '../entities';
import { BillingCycle, PaymentStatus, PlanKey, SubscriptionStatus, TenantStatus } from '../platform.enums';
import { deleteTenantData } from './delete-tenant';

/**
 * Minimal RFC 4180 writer.
 *
 * Quotes every field rather than deciding case by case: a wedding called
 * `Ali, Sara & co` or an address with a newline in it would otherwise split a
 * row in two, and a spreadsheet does not complain — it just shows the wrong
 * data.
 */
function toCsv(headers: string[], rows: Array<Array<string | number | Date | null>>): string {
  const cell = (value: string | number | Date | null) => {
    const text = value instanceof Date ? value.toISOString() : String(value ?? '');
    return `"${text.replace(/"/g, '""')}"`;
  };
  return [headers.map(cell).join(','), ...rows.map((row) => row.map(cell).join(','))].join('\r\n');
}

/** One page of rows plus the total, so a table can say "showing 25 of 340". */
export type Page<T> = { rows: T[]; total: number };

/** Sane ceiling: a page this big is already more than anyone reads at once. */
const MAX_PAGE = 200;

function paging(limit?: number, offset?: number) {
  return {
    take: Math.min(MAX_PAGE, Math.max(1, limit ?? 25)),
    skip: Math.max(0, offset ?? 0),
  };
}

@Injectable()
export class PlatformAdminService {
  constructor(
    @InjectRepository(TenantEntity) private readonly tenants: Repository<TenantEntity>,
    @InjectRepository(OrganizationEntity) private readonly organizations: Repository<OrganizationEntity>,
    @InjectRepository(PlatformUserEntity) private readonly users: Repository<PlatformUserEntity>,
    @InjectRepository(SubscriptionEntity) private readonly subscriptions: Repository<SubscriptionEntity>,
    @InjectRepository(PaymentEntity) private readonly payments: Repository<PaymentEntity>,
    @InjectRepository(LoginEventEntity) private readonly logins: Repository<LoginEventEntity>,
    @InjectRepository(GuestUploadEntity) private readonly uploads: Repository<GuestUploadEntity>,
    @InjectRepository(AccessCodeEntity) private readonly accessCodes: Repository<AccessCodeEntity>,
    private readonly subscriptionsService: SubscriptionsService,
    private readonly dataSource: DataSource,
  ) {}

  /** Headline numbers for the platform dashboard. */
  async overview() {
    const monthAgo = new Date(Date.now() - 30 * 86_400_000);
    const [accounts, users, paidPayments, recentPayments, activeSubscriptions, trials, newAccounts, organizers] =
      await Promise.all([
        this.tenants.count(),
        this.users.count(),
        this.payments.find({ where: { status: PaymentStatus.Paid } }),
        this.payments.count({ where: { status: PaymentStatus.Paid } }),
        this.subscriptions.count({ where: { status: SubscriptionStatus.Active, isTrial: false } }),
        this.subscriptions.count({ where: { status: SubscriptionStatus.Active, isTrial: true } }),
        this.tenants
          .createQueryBuilder('t')
          .where('t."createdAt" >= :monthAgo', { monthAgo })
          .getCount(),
        this.organizations.count(),
      ]);

    // Revenue is summed per currency rather than converted: mixing EUR and USD
    // into one number would be a made-up figure.
    const revenueByCurrency: Record<string, number> = {};
    let revenueLast30Days = 0;
    for (const payment of paidPayments) {
      revenueByCurrency[payment.currency] = (revenueByCurrency[payment.currency] ?? 0) + payment.amount;
      if (payment.paidAt && payment.paidAt >= monthAgo) revenueLast30Days += payment.amount;
    }

    const planCounts = await this.subscriptions
      .createQueryBuilder('s')
      .select('s.planKey', 'planKey')
      .addSelect('COUNT(*)', 'count')
      .where('s.status = :status', { status: SubscriptionStatus.Active })
      .groupBy('s.planKey')
      .getRawMany<{ planKey: PlanKey; count: string }>();

    return {
      accounts,
      users,
      /** Wedding organiser businesses, as distinct from individual weddings. */
      organizers,
      activeSubscriptions,
      trials,
      newAccountsLast30Days: newAccounts,
      paidPayments: recentPayments,
      revenueByCurrency,
      revenueLast30Days,
      byPlan: Object.fromEntries(planCounts.map((row) => [row.planKey, Number(row.count)])),
    };
  }

  /**
   * Every customer account with its live plan and a little usage, in one
   * response. Deliberately built from three batched queries rather than a
   * per-account loop, so the list stays one round trip as the product grows.
   */
  async listAccounts(search?: string, limit?: number, offset?: number) {
    const { take, skip } = paging(limit, offset);
    const query = this.tenants.createQueryBuilder('t').orderBy('t.createdAt', 'DESC');
    if (search?.trim()) {
      query.where('t.name ILIKE :q OR t.slug ILIKE :q OR t."ownerEmail" ILIKE :q', { q: `%${search.trim()}%` });
    }
    // The count comes from the same query, so a filtered list reports the size
    // of the filtered set rather than of everything.
    const [tenants, total] = await query.take(take).skip(skip).getManyAndCount();
    if (!tenants.length) return { rows: [], total };

    const ids = tenants.map((tenant) => tenant.id);
    const organizationIds = [...new Set(tenants.map((tenant) => tenant.organizationId).filter(Boolean))] as string[];
    const [subscriptions, owners, uploadCounts, organizations] = await Promise.all([
      this.subscriptions.find({ where: { tenantId: In(ids) }, order: { createdAt: 'DESC' } }),
      this.users.find({ where: { tenantId: In(ids) } }),
      this.uploads
        .createQueryBuilder('u')
        .select('u.tenantId', 'tenantId')
        .addSelect('COUNT(*)', 'count')
        .where('u.tenantId IN (:...ids)', { ids })
        .groupBy('u.tenantId')
        .getRawMany<{ tenantId: string; count: string }>(),
      organizationIds.length
        ? this.organizations.find({ where: { id: In(organizationIds) } })
        : Promise.resolve([] as OrganizationEntity[]),
    ]);
    const organizationById = new Map(organizations.map((row) => [row.id, row]));

    // Not simply the newest row: an abandoned checkout leaves a `pending` one
    // behind, and this table is read as the truth about what a customer has.
    // Same rule as the API gate, from the same place.
    const rowsByTenant = new Map<string, SubscriptionEntity[]>();
    for (const subscription of subscriptions) {
      rowsByTenant.set(subscription.tenantId, [...(rowsByTenant.get(subscription.tenantId) ?? []), subscription]);
    }
    const liveSubscription = new Map<string, SubscriptionEntity>();
    for (const [id, rows] of rowsByTenant) {
      const live = SubscriptionsService.pickEffective(rows);
      if (live) liveSubscription.set(id, live);
    }
    const ownerByTenant = new Map(owners.map((owner) => [owner.tenantId ?? '', owner]));
    const uploadsByTenant = new Map(uploadCounts.map((row) => [row.tenantId, Number(row.count)]));

    const rows = tenants.map((tenant) => {
      const subscription = liveSubscription.get(tenant.id) ?? null;
      const owner = ownerByTenant.get(tenant.id) ?? null;
      const expired = !!subscription?.expiresAt && new Date(subscription.expiresAt).getTime() <= Date.now();
      return {
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
        status: tenant.status,
        createdAt: tenant.createdAt,
        weddingDate: tenant.weddingDate ?? null,
        /** The agency running this wedding; null for a couple's own signup. */
        organization: tenant.organizationId
          ? {
              id: tenant.organizationId,
              name: organizationById.get(tenant.organizationId)?.name ?? 'Unknown organiser',
            }
          : null,
        owner: owner ? { id: owner.id, email: owner.email, fullName: owner.fullName, lastLoginAt: owner.lastLoginAt ?? null } : null,
        plan: subscription
          ? {
              key: subscription.planKey,
              billingCycle: subscription.billingCycle,
              status: expired ? SubscriptionStatus.Expired : subscription.status,
              isTrial: subscription.isTrial,
              expiresAt: subscription.expiresAt,
              amount: subscription.amount,
              currency: subscription.currency,
            }
          : null,
        memories: uploadsByTenant.get(tenant.id) ?? 0,
      };
    });
    return { rows, total };
  }

  /** Everything the super-admin needs about one account, on one screen. */
  async accountDetail(tenantId: string) {
    const [tenant, owner, subscriptions, payments, logins, siteLogins, entitlement] = await Promise.all([
      this.tenants.findOne({ where: { id: tenantId } }),
      this.users.findOne({ where: { tenantId } }),
      this.subscriptionsService.history(tenantId),
      this.payments.find({ where: { tenantId }, order: { createdAt: 'DESC' }, take: 100 }),
      this.logins.find({ where: { tenantId }, order: { createdAt: 'DESC' }, take: 50 }),
      this.accessCodes.count({ where: { tenantId } }),
      this.subscriptionsService.entitlement(tenantId),
    ]);
    const organization = tenant?.organizationId
      ? await this.organizations.findOne({ where: { id: tenant.organizationId } })
      : null;
    return { tenant, organization, owner, subscriptions, payments, logins, siteLogins, entitlement };
  }

  /** Suspending keeps every photo and every setting — it only closes the door. */
  async setAccountStatus(tenantId: string, status: TenantStatus) {
    await this.tenants.update({ id: tenantId }, { status });
    return this.tenants.findOne({ where: { id: tenantId } });
  }

  /** Comp a package (support fix, sponsorship, refunded customer). */
  grantPlan(tenantId: string, planKey: PlanKey, billingCycle: BillingCycle) {
    return this.subscriptionsService.grant(tenantId, planKey, billingCycle);
  }

  /**
   * Every wedding organiser on the platform, with the size and the value of
   * the business behind them.
   *
   * Built from four batched queries rather than a per-organiser loop: this is
   * the view we open to answer "who are our biggest customers?", and it has to
   * stay one round trip as agencies accumulate weddings.
   */
  async listOrganizations(search?: string, limit?: number, offset?: number) {
    const { take, skip } = paging(limit, offset);
    const query = this.organizations.createQueryBuilder('o').orderBy('o.createdAt', 'DESC');
    if (search?.trim()) {
      query.where('o.name ILIKE :q OR o.slug ILIKE :q OR o."billingEmail" ILIKE :q', { q: `%${search.trim()}%` });
    }
    const [organizations, total] = await query.take(take).skip(skip).getManyAndCount();
    if (!organizations.length) return { rows: [], total };

    const ids = organizations.map((organization) => organization.id);
    const [tenants, owners, payments] = await Promise.all([
      this.tenants.find({ where: { organizationId: In(ids) } }),
      this.users.find({ where: { organizationId: In(ids) } }),
      this.payments
        .createQueryBuilder('p')
        .innerJoin(TenantEntity, 't', 't.id = p."tenantId"')
        .select('t."organizationId"', 'organizationId')
        .addSelect('p.currency', 'currency')
        .addSelect('SUM(p.amount)', 'total')
        .addSelect('SUM(p."commissionAmount")', 'commission')
        .where('t."organizationId" IN (:...ids)', { ids })
        .andWhere('p.status = :status', { status: PaymentStatus.Paid })
        .groupBy('t."organizationId"')
        .addGroupBy('p.currency')
        .getRawMany<{ organizationId: string; currency: string; total: string; commission: string }>(),
    ]);

    const weddingsByOrg = new Map<string, TenantEntity[]>();
    for (const tenant of tenants) {
      const key = tenant.organizationId!;
      weddingsByOrg.set(key, [...(weddingsByOrg.get(key) ?? []), tenant]);
    }
    // Revenue stays split by currency: adding EUR to USD would be a made-up
    // number, and this table is read as a fact about the business.
    const revenueByOrg = new Map<string, Record<string, number>>();
    // Commission is owed in whatever currency it was earned in, for the same
    // reason revenue is: one number mixing EUR and USD would be invented.
    const commissionByOrg = new Map<string, Record<string, number>>();
    for (const row of payments) {
      const current = revenueByOrg.get(row.organizationId) ?? {};
      current[row.currency] = (current[row.currency] ?? 0) + Number(row.total);
      revenueByOrg.set(row.organizationId, current);

      const earned = Number(row.commission ?? 0);
      if (earned > 0) {
        const owed = commissionByOrg.get(row.organizationId) ?? {};
        owed[row.currency] = (owed[row.currency] ?? 0) + earned;
        commissionByOrg.set(row.organizationId, owed);
      }
    }
    const ownerById = new Map(owners.map((owner) => [owner.id, owner]));
    // Converted weddings (a couple paid) and the organiser's own monthly plan.
    const [paidRows, planRows] = await Promise.all([
      this.payments.query(`SELECT p."organizationId", COUNT(DISTINCT p."tenantId")::int AS count FROM platform_payments p
        WHERE p."organizationId" = ANY($1::uuid[]) AND p.status='paid' AND p.amount>0 GROUP BY p."organizationId"`, [ids]),
      this.payments.query(`SELECT DISTINCT ON (s."organizationId") s."organizationId",s."packageName",s.amount,s.currency,s.status,s."cancelAtPeriodEnd",s."currentPeriodEnd",
          COALESCE(p.unlimited,false) AS unlimited, s.credits, s.cycle
        FROM organizer_subscriptions s LEFT JOIN organizer_packages p ON p.id=s."packageId"
        WHERE s."organizationId" = ANY($1::uuid[]) AND s.status IN ('active','past_due','cancelled')
        ORDER BY s."organizationId", (s.status IN ('active','past_due')) DESC, s."createdAt" DESC`, [ids]).catch(() => []),
    ]);
    const paidByOrg = new Map<string, number>(paidRows.map((row: { organizationId: string; count: number }) => [row.organizationId, row.count]));
    type PlanRow = { packageName: string; amount: number; currency: string; status: string; cancelAtPeriodEnd: boolean; currentPeriodEnd: string | null; unlimited: boolean; credits: number; cycle: string };
    const planByOrg = new Map<string, PlanRow>(planRows.map((row: PlanRow & { organizationId: string }) => {
      const { organizationId, ...plan } = row;
      return [organizationId, plan];
    }));

    const rows = organizations.map((organization) => {
      const weddings = weddingsByOrg.get(organization.id) ?? [];
      const owner = ownerById.get(organization.ownerUserId) ?? null;
      return {
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
        status: organization.status,
        billingEmail: organization.billingEmail ?? null,
        createdAt: organization.createdAt,
        owner: owner
          ? { id: owner.id, email: owner.email, fullName: owner.fullName, lastLoginAt: owner.lastLoginAt ?? null }
          : null,
        teamSize: owners.filter((person) => person.organizationId === organization.id).length,
        weddings: weddings.length,
        activeWeddings: weddings.filter((tenant) => tenant.status === TenantStatus.Active).length,
        revenueByCurrency: revenueByOrg.get(organization.id) ?? {},
        /** Percent, as the console shows it — basis points are a storage detail. */
        commissionPercent: organization.commissionRate / 100,
        /** Earned on paid sales so far, per currency. Nothing here is settled:
         *  the platform has no payout record, so this is a running total. */
        commissionByCurrency: commissionByOrg.get(organization.id) ?? {},
        /** Weddings this organiser created whose couple bought a package. */
        paidWeddings: paidByOrg.get(organization.id) ?? 0,
        /** Couple discount override in percent; null = platform default. */
        coupleDiscountPercent: organization.coupleDiscountRate == null ? null : organization.coupleDiscountRate / 100,
        plan: planByOrg.get(organization.id) ?? null,
      };
    });
    return { rows, total };
  }

  /** One organiser, and every wedding they run. */
  async organizationDetail(organizationId: string) {
    const organization = await this.organizations.findOne({ where: { id: organizationId } });
    if (!organization) return null;
    const [weddings, team] = await Promise.all([
      this.tenants.find({ where: { organizationId }, order: { createdAt: 'DESC' } }),
      this.users.find({ where: { organizationId }, order: { createdAt: 'ASC' } }),
    ]);
    const subscriptions = weddings.length
      ? await this.subscriptions.find({
          where: { tenantId: In(weddings.map((tenant) => tenant.id)) },
          order: { createdAt: 'DESC' },
        })
      : [];
    const rowsByTenant = new Map<string, SubscriptionEntity[]>();
    for (const row of subscriptions) {
      rowsByTenant.set(row.tenantId, [...(rowsByTenant.get(row.tenantId) ?? []), row]);
    }
    const live = new Map<string, SubscriptionEntity>();
    for (const [id, rows] of rowsByTenant) {
      const picked = SubscriptionsService.pickEffective(rows);
      if (picked) live.set(id, picked);
    }

    // What this organiser has earned so far, from the snapshot on each paid
    // sale rather than from today's rate — the two differ the moment the rate
    // is changed, and the earned figure is the one that is owed.
    const earned = await this.payments
      .createQueryBuilder('p')
      .select('p.currency', 'currency')
      .addSelect('SUM(p."commissionAmount")', 'commission')
      .where('p."organizationId" = :organizationId', { organizationId })
      .andWhere('p.status = :status', { status: PaymentStatus.Paid })
      .groupBy('p.currency')
      .getRawMany<{ currency: string; commission: string }>();
    // What each couple has paid: this is how a wedding is attributed to the
    // organiser who created it and invited the couple.
    const paidRows = weddings.length ? await this.payments
      .createQueryBuilder('p')
      .select('p."tenantId"', 'tenantId')
      .addSelect('p.currency', 'currency')
      .addSelect('SUM(p.amount)', 'paid')
      .addSelect('SUM(p."discountAmount")', 'discount')
      .addSelect('MIN(p."paidAt")', 'firstPaidAt')
      .where('p."organizationId" = :organizationId', { organizationId })
      .andWhere('p.status = :status', { status: PaymentStatus.Paid })
      .andWhere('p.amount > 0')
      .groupBy('p."tenantId"')
      .addGroupBy('p.currency')
      .getRawMany<{ tenantId: string; currency: string; paid: string; discount: string; firstPaidAt: string }>() : [];
    const paidByTenant = new Map<string, { byCurrency: Record<string, number>; discountByCurrency: Record<string, number>; firstPaidAt: string }>();
    for (const row of paidRows) {
      const entry = paidByTenant.get(row.tenantId) ?? { byCurrency: {}, discountByCurrency: {}, firstPaidAt: row.firstPaidAt };
      entry.byCurrency[row.currency] = Number(row.paid);
      if (Number(row.discount) > 0) entry.discountByCurrency[row.currency] = Number(row.discount);
      if (row.firstPaidAt < entry.firstPaidAt) entry.firstPaidAt = row.firstPaidAt;
      paidByTenant.set(row.tenantId, entry);
    }
    const earnedByCurrency: Record<string, number> = {};
    for (const row of earned) {
      const total = Number(row.commission ?? 0);
      if (total > 0) earnedByCurrency[row.currency] = total;
    }

    return {
      organization,
      commission: { percent: organization.commissionRate / 100, earnedByCurrency },
      team: team.map((person) => ({
        id: person.id,
        email: person.email,
        fullName: person.fullName,
        role: person.role,
        active: person.active,
        lastLoginAt: person.lastLoginAt ?? null,
      })),
      weddings: weddings.map((tenant) => ({
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
        status: tenant.status,
        weddingDate: tenant.weddingDate ?? null,
        createdAt: tenant.createdAt,
        plan: live.get(tenant.id)
          ? {
              key: live.get(tenant.id)!.planKey,
              status: live.get(tenant.id)!.status,
              isTrial: live.get(tenant.id)!.isTrial,
            }
          : null,
        clientEmail: tenant.clientEmail ?? null,
        payments: paidByTenant.get(tenant.id) ?? null,
      })),
      paidWeddings: paidByTenant.size,
    };
  }

  /**
   * Suspending an organiser takes every wedding they run dark with it — the
   * whole point of the action is that one switch reaches all of their clients.
   */
  async setOrganizationStatus(organizationId: string, status: TenantStatus) {
    await this.organizations.update({ id: organizationId }, { status });
    await this.tenants.update({ organizationId }, { status });
    return this.organizations.findOne({ where: { id: organizationId } });
  }

  /**
   * Sets what an organiser earns per package sale.
   *
   * Takes the percentage the console shows and stores basis points, so the
   * conversion lives in one place rather than in every caller. Existing
   * payments keep the rate they were made under.
   */
  async setOrganizationCommission(organizationId: string, commissionPercent: number) {
    const organization = await this.organizations.findOne({ where: { id: organizationId } });
    if (!organization) throw new NotFoundException('Organiser account not found');
    organization.commissionRate = Math.round(commissionPercent * 100);
    return this.organizations.save(organization);
  }

  /** Login attempts across the whole platform, newest first. */
  async listLogins(options?: { onlyFailures?: boolean; search?: string; limit?: number; offset?: number }) {
    const { take, skip } = paging(options?.limit, options?.offset);
    const query = this.logins.createQueryBuilder('l').orderBy('l.createdAt', 'DESC');
    if (options?.onlyFailures) query.andWhere('l.success = false');
    if (options?.search?.trim()) {
      // Email or IP: the two things anyone actually looks a sign-in up by.
      query.andWhere('(l.email ILIKE :q OR l.ip ILIKE :q)', { q: `%${options.search.trim()}%` });
    }
    const [rows, total] = await query.take(take).skip(skip).getManyAndCount();
    return { rows, total };
  }

  /** Every payment, with the account it belongs to resolved for display. */
  async listPayments(status?: PaymentStatus, limit?: number, offset?: number) {
    const { take, skip } = paging(limit, offset);
    const [payments, total] = await this.payments.findAndCount({
      where: status ? { status } : {},
      order: { createdAt: 'DESC' },
      take,
      skip,
    });
    if (!payments.length) return { rows: [], total };
    const tenants = await this.tenants.find({ where: { id: In([...new Set(payments.map((p) => p.tenantId))]) } });
    const byId = new Map(tenants.map((tenant) => [tenant.id, tenant]));
    const orgIds = [...new Set(payments.map((p) => p.organizationId).filter((id): id is string => !!id))];
    const orgs = orgIds.length ? await this.organizations.find({ where: { id: In(orgIds) } }) : [];
    const orgById = new Map(orgs.map((org) => [org.id, org]));
    const rows = payments.map((payment) => ({
      ...payment,
      /** The organiser this sale is attributed to, if the couple came through one. */
      organization: payment.organizationId && orgById.get(payment.organizationId)
        ? { id: payment.organizationId, name: orgById.get(payment.organizationId)!.name }
        : null,
      tenant: byId.get(payment.tenantId)
        ? { id: payment.tenantId, name: byId.get(payment.tenantId)!.name, slug: byId.get(payment.tenantId)!.slug }
        : null,
    }));
    return { rows, total };
  }

  /**
   * The same four lists as CSV, for a spreadsheet.
   *
   * Exports the whole set rather than the current page: someone who asks for a
   * download wants the data, not whatever happened to be on screen. Capped so
   * one click cannot try to serialise an unbounded table.
   */
  async exportCsv(kind: 'accounts' | 'organizations' | 'payments' | 'logins'): Promise<string> {
    const CAP = 5000;
    if (kind === 'accounts') {
      const { rows } = await this.listAccounts(undefined, CAP, 0);
      return toCsv(
        ['Workspace', 'Slug', 'Organiser', 'Owner email', 'Package', 'Trial', 'Status', 'Photos', 'Joined'],
        rows.map((r) => [
          r.name, r.slug, r.organization?.name ?? '', r.owner?.email ?? '',
          r.plan?.key ?? '', r.plan?.isTrial ? 'yes' : 'no', r.status, r.memories, r.createdAt,
        ]),
      );
    }
    if (kind === 'organizations') {
      const { rows } = await this.listOrganizations(undefined, CAP, 0);
      return toCsv(
        ['Business', 'Slug', 'Owner', 'Owner email', 'Team', 'Weddings', 'Live weddings', 'Paid weddings', 'Monthly plan', 'Status', 'Joined'],
        rows.map((r) => [
          r.name, r.slug, r.owner?.fullName ?? '', r.owner?.email ?? '',
          r.teamSize, r.weddings, r.activeWeddings, r.paidWeddings, r.plan ? `${r.plan.packageName} (${r.plan.status})` : '', r.status, r.createdAt,
        ]),
      );
    }
    if (kind === 'payments') {
      const { rows } = await this.listPayments(undefined, CAP, 0);
      return toCsv(
        ['Date', 'Workspace', 'Package', 'Cycle', 'Provider', 'Amount', 'Discount', 'Currency', 'Status', 'Payer', 'Organizer'],
        rows.map((r) => [
          r.createdAt, r.tenant?.name ?? '', r.planKey, r.billingCycle,
          r.provider, (r.amount / 100).toFixed(2), (r.discountAmount / 100).toFixed(2), r.currency, r.status, r.payerEmail ?? '', r.organization?.name ?? '',
        ]),
      );
    }
    const { rows } = await this.listLogins({ limit: CAP, offset: 0 });
    return toCsv(
      ['When', 'Email', 'Result', 'IP', 'Device'],
      rows.map((r) => [r.createdAt, r.email, r.success ? 'success' : 'failed', r.ip ?? '', r.userAgent ?? '']),
    );
  }

  /**
   * Deletes an account and everything it owns. Irreversible, which is why it
   * runs in one transaction over the tenant-scoped tables: a half-deleted
   * account would leave photos visible with no owner to remove them.
   */
  async deleteAccount(tenantId: string) {
    await this.dataSource.transaction((manager) => deleteTenantData(manager, tenantId));
    return { deleted: true };
  }
}
