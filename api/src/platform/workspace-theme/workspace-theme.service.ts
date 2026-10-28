import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { mkdir, writeFile } from 'fs/promises';
import { join } from 'path';
import sharp from 'sharp';
import { Repository } from 'typeorm';
import { OrganizationEntity } from '../entities';
import { PlatformRole, TenantStatus } from '../platform.enums';
import type { PlatformPrincipal } from '../auth/platform-user.decorator';
import type { PageDesign } from '../customization/customization.types';
import { WorkspaceThemeEntity, type WorkspaceColors } from './workspace-theme.entity';

const KEYS = ['background', 'surface', 'sidebar', 'header', 'accent'] as const;
const emptyDesign = (): PageDesign => ({ texts: {}, images: {}, styles: {} });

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
    const existing = await this.themes.findOneBy({ userId: user.id });
    await this.themes.save({ userId: user.id, colors, design: existing?.design ?? null });
    return { colors };
  }
  async reset(user: PlatformPrincipal) {
    await this.owner(user);
    const existing = await this.themes.findOneBy({ userId: user.id });
    if (existing?.design) {
      await this.themes.save({ userId: user.id, colors: null, design: existing.design });
    } else {
      await this.themes.delete({ userId: user.id });
    }
    return { colors: null };
  }
  private validateDesign(userId: string, value: unknown): PageDesign {
    const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
    if (!plain(value) || Object.keys(value).some(key => !['texts', 'images', 'styles', 'layout'].includes(key))) {
      throw new BadRequestException('Invalid dashboard design');
    }
    const result: PageDesign = { texts: {}, images: {}, styles: {} };
    const imagePattern = new RegExp(`^/uploads/\\d+-[a-f0-9-]+-org-${userId.replace(/[^a-f0-9-]/gi, '')}\\.webp$`, 'i');
    for (const kind of ['texts', 'images', 'styles'] as const) {
      const entries = value[kind] ?? {};
      if (!plain(entries) || Object.keys(entries).length > (kind === 'texts' ? 200 : 60)) {
        throw new BadRequestException('Too many dashboard changes');
      }
      for (const [key, item] of Object.entries(entries)) {
        if (!/^(?:t|i|r)_[a-f0-9]{8}$/.test(key) && key !== 'page') {
          throw new BadRequestException('Invalid element reference');
        }
        if (kind === 'texts') {
          if (typeof item !== 'string' || item.length > 3000 || /[\u0000-\u0008]/.test(item)) {
            throw new BadRequestException('Text must be under 3,000 characters');
          }
          result.texts[key] = item;
        } else if (kind === 'images') {
          if (typeof item !== 'string' || !imagePattern.test(item)) {
            throw new BadRequestException('Upload an image from your organizer dashboard');
          }
          result.images[key] = item;
        } else {
          if (!plain(item)) throw new BadRequestException('Invalid colors');
          const colors: PageDesign['styles'][string] = {};
          for (const [property, color] of Object.entries(item)) {
            if (!['background', 'text', 'button', 'buttonText'].includes(property) || typeof color !== 'string' || !/^#[a-fA-F0-9]{6}$/.test(color)) {
              throw new BadRequestException('Choose a valid color');
            }
            colors[property as keyof typeof colors] = color.toLowerCase();
          }
          result.styles[key] = colors;
        }
      }
    }
    if (value.layout !== undefined) {
      if (!plain(value.layout) || Object.keys(value.layout).length > 30) {
        throw new BadRequestException('Invalid dashboard layout');
      }
      const layout: Record<string, string[]> = {};
      let count = 0;
      for (const [group, items] of Object.entries(value.layout)) {
        if (!/^g_[a-f0-9]{8}$/.test(group) || !Array.isArray(items) || items.length > 80 ||
          items.some(item => typeof item !== 'string' || !/^b_[a-f0-9]{8}$/.test(item)) || new Set(items).size !== items.length) {
          throw new BadRequestException('Invalid dashboard layout');
        }
        count += items.length;
        layout[group] = items;
      }
      if (count > 400) throw new BadRequestException('Too many layout changes');
      result.layout = layout;
    }
    if (JSON.stringify(result).length > 60000) throw new BadRequestException('Too many dashboard changes');
    return result;
  }
  async getDesign(user: PlatformPrincipal) {
    await this.owner(user);
    const row = await this.themes.findOneBy({ userId: user.id });
    return { userId: user.id, canEdit: true, design: row?.design ?? emptyDesign() };
  }
  async saveDesign(user: PlatformPrincipal, value: unknown) {
    await this.owner(user);
    const design = this.validateDesign(user.id, value);
    const existing = await this.themes.findOneBy({ userId: user.id });
    await this.themes.save({ userId: user.id, colors: existing?.colors ?? null, design });
    return { userId: user.id, canEdit: true, design };
  }
  async resetDesign(user: PlatformPrincipal) {
    await this.owner(user);
    const existing = await this.themes.findOneBy({ userId: user.id });
    if (existing?.colors) {
      await this.themes.save({ userId: user.id, colors: existing.colors, design: null });
    } else {
      await this.themes.delete({ userId: user.id });
    }
    return { userId: user.id, canEdit: true, design: emptyDesign() };
  }
  async uploadImage(user: PlatformPrincipal, file?: Express.Multer.File) {
    await this.owner(user);
    if (!file || !['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif'].includes(file.mimetype) || file.size > 10 * 1024 * 1024) {
      throw new BadRequestException('Choose a JPG, PNG, WebP, AVIF or GIF image under 10 MB');
    }
    let image: Buffer;
    try {
      image = await sharp(file.buffer, { limitInputPixels: 25_000_000 })
        .rotate()
        .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 85 })
        .toBuffer();
    } catch {
      throw new BadRequestException('That image could not be read. Choose a valid image file.');
    }
    const filename = `${Date.now()}-${randomUUID()}-org-${user.id}.webp`;
    const dir = join(process.cwd(), 'uploads');
    const filePath = join(dir, filename);
    await mkdir(dir, { recursive: true });
    await writeFile(filePath, image);
    return { url: `/uploads/${filename}` };
  }
}
