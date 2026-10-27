import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OrganizationEntity } from '../entities';
import { PlatformRole, TenantStatus } from '../platform.enums';
import type { PlatformPrincipal } from '../auth/platform-user.decorator';
import { WorkspaceThemeEntity, type WorkspaceColors } from './workspace-theme.entity';

const KEYS = ['background', 'surface', 'sidebar', 'header', 'accent'] as const;
@Injectable()
export class WorkspaceThemeService {
  constructor(
    @InjectRepository(WorkspaceThemeEntity) private readonly themes: Repository<WorkspaceThemeEntity>,
    @InjectRepository(OrganizationEntity) private readonly organizations: Repository<OrganizationEntity>,
  ) {}
  private async owner(user: PlatformPrincipal) {
    if (user.role !== PlatformRole.OrganizerOwner || !user.organizationId) {
      throw new ForbiddenException('Only the organizer can customize their dashboard');
    }
    const organization = await this.organizations.findOneBy({ id: user.organizationId, ownerUserId: user.id, status: TenantStatus.Active });
    if (!organization) throw new ForbiddenException('Your organizer workspace is not available');
  }
  async get(user: PlatformPrincipal) {
    await this.owner(user);
    return { colors: (await this.themes.findOneBy({ userId: user.id }))?.colors ?? null };
  }
  async save(user: PlatformPrincipal, value: unknown) {
    await this.owner(user);
    if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== KEYS.length || Object.keys(value).some(key => !KEYS.includes(key as typeof KEYS[number]))) {
      throw new BadRequestException('Choose the five dashboard colors');
    }
    const input = value as Record<string, unknown>;
    const colors = {} as WorkspaceColors;
    for (const key of KEYS) {
      if (typeof input[key] !== 'string' || !/^#[0-9a-f]{6}$/i.test(input[key] as string)) {
        throw new BadRequestException('Choose a valid six-digit hex color for each dashboard area');
      }
      colors[key] = (input[key] as string).toLowerCase();
    }
    await this.themes.upsert({ userId: user.id, colors }, ['userId']);
    return { colors };
  }
  async reset(user: PlatformPrincipal) {
    await this.owner(user);
    await this.themes.delete({ userId: user.id });
    return { colors: null };
  }
}
