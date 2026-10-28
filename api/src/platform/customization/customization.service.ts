import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { WeddingConfigEntity } from '../../database/entities';
import { OrganizationEntity, TenantEntity } from '../entities';
import { PlatformRole, TenantStatus } from '../platform.enums';
import { MembershipService } from '../tenancy/membership.service';
import type { PlatformPrincipal } from '../auth/platform-user.decorator';
import type { PageDesign, SiteDesign } from './customization.types';

@Injectable()
export class CustomizationService {
  constructor(@InjectRepository(WeddingConfigEntity) private readonly configs: Repository<WeddingConfigEntity>, @InjectRepository(TenantEntity) private readonly tenants: Repository<TenantEntity>, @InjectRepository(OrganizationEntity) private readonly organizations: Repository<OrganizationEntity>, private readonly membership: MembershipService) {}
  async read(tenantId: string) {
    const tenant = await this.tenants.findOneBy({ id: tenantId });
    if (!tenant || tenant.status !== TenantStatus.Active) throw new NotFoundException('Wedding not available');
    if (tenant.organizationId) {
      const org = await this.organizations.findOneBy({ id: tenant.organizationId });
      if (!org || org.status !== TenantStatus.Active) throw new NotFoundException('Wedding not available');
    }
    const config = await this.configs.findOneBy({ tenantId });
    return { tenantId, ...(config?.siteCustomization ?? { version: 0, pages: {} }) };
  }
  async editor(user: PlatformPrincipal, tenantId: string) {
    if (user.role === PlatformRole.OrganizerOwner || user.role === PlatformRole.OrganizerStaff) {
      throw new ForbiddenException('Organizers can only customize their own organizer dashboard');
    }
    const access = await this.membership.requireAccess(user, tenantId);
    const document = await this.read(tenantId);
    return { ...document, canEdit: access.permissions === null || access.permissions.includes('settings') };
  }
  private validate(value: unknown): PageDesign {
    const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
    if (!plain(value) || Object.keys(value).some(key => !['texts', 'images', 'styles', 'layout'].includes(key))) throw new BadRequestException('Invalid page design');
    const result: PageDesign = { texts: {}, images: {}, styles: {} };
    for (const kind of ['texts', 'images', 'styles'] as const) {
      const entries = value[kind] ?? {};
      if (!plain(entries) || Object.keys(entries).length > (kind === 'texts' ? 200 : 60)) throw new BadRequestException('Too many page changes');
      for (const [key, item] of Object.entries(entries)) {
        if (!/^(?:t|i|r)_[a-f0-9]{8}$/.test(key) && key !== 'page') throw new BadRequestException('Invalid element reference');
        if (kind === 'texts') {
          if (typeof item !== 'string' || item.length > 3000 || /[\u0000-\u0008]/.test(item)) throw new BadRequestException('Text must be under 3,000 characters');
          result.texts[key] = item;
        } else if (kind === 'images') {
          if (typeof item !== 'string' || !/^\/uploads\/[a-zA-Z0-9_-]+\.(?:png|jpe?g|webp|avif|gif)$/i.test(item)) throw new BadRequestException('Upload an image for this wedding');
          result.images[key] = item;
        } else {
          if (!plain(item)) throw new BadRequestException('Invalid colors');
          const colors: PageDesign['styles'][string] = {};
          for (const [property, color] of Object.entries(item)) {
            if (!['background', 'text', 'button', 'buttonText'].includes(property) || typeof color !== 'string' || !/^#[a-fA-F0-9]{6}$/.test(color)) throw new BadRequestException('Choose a valid color');
            colors[property as keyof typeof colors] = color;
          }
          result.styles[key] = colors;
        }
      }
    }
    if (value.layout !== undefined) {
      if (!plain(value.layout) || Object.keys(value.layout).length > 30) throw new BadRequestException('Invalid page layout');
      const layout: Record<string, string[]> = {};
      let count = 0;
      for (const [group, items] of Object.entries(value.layout)) {
        if (!/^g_[a-f0-9]{8}$/.test(group) || !Array.isArray(items) || items.length > 80 ||
          items.some(item => typeof item !== 'string' || !/^b_[a-f0-9]{8}$/.test(item)) || new Set(items).size !== items.length) throw new BadRequestException('Invalid page layout');
        count += items.length;
        layout[group] = items;
      }
      if (count > 400) throw new BadRequestException('Too many layout changes');
      result.layout = layout;
    }
    if (JSON.stringify(result).length > 60000) throw new BadRequestException('Too many page changes');
    return result;
  }
  async save(user: PlatformPrincipal, tenantId: string, page: 'website' | 'memories', expectedVersion: number, content: unknown) {
    if (user.role === PlatformRole.OrganizerOwner || user.role === PlatformRole.OrganizerStaff) {
      throw new ForbiddenException('Organizers can only customize their own organizer dashboard');
    }
    const access = await this.membership.requireAccess(user, tenantId);
    if (access.permissions !== null && !access.permissions.includes('settings')) throw new ForbiddenException('Only wedding owners and authorized editors can customize this page');
    await this.read(tenantId);
    const design = this.validate(content);
    await this.configs.manager.transaction(async manager => {
      await manager.findOneOrFail(TenantEntity, { where: { id: tenantId }, lock: { mode: 'pessimistic_write' } });
      let config = await manager.findOne(WeddingConfigEntity, { where: { tenantId } });
      const current: SiteDesign = config?.siteCustomization ?? { version: 0, pages: {} };
      if (current.version !== expectedVersion) throw new ConflictException('This wedding was updated in another tab. Reload before saving again.');
      for (const url of Object.values(design.images)) {
        const owned = await manager.query('SELECT 1 FROM tenant_storage_files WHERE "tenantId"=$1 AND key=$2 AND "expiresAt" IS NULL LIMIT 1', [tenantId, url]);
        if (!owned.length) throw new ForbiddenException('This image does not belong to this wedding');
      }
      config ??= manager.create(WeddingConfigEntity, { tenantId, brideName: '', groomName: '' });
      config.siteCustomization = { version: current.version + 1, pages: { ...current.pages, [page]: design } };
      await manager.save(config);
    });
    return this.read(tenantId);
  }
}
