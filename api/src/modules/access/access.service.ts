import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash } from 'crypto';
import { Repository } from 'typeorm';
import { VisitorPreviewEntity } from '../../database/entities';

const PREVIEW_SECONDS = 30;

@Injectable()
export class AccessService {
  constructor(
    @InjectRepository(VisitorPreviewEntity)
    private readonly previews: Repository<VisitorPreviewEntity>,
  ) {}

  /**
   * The workspace is part of the hash, not just a filter: the same guest
   * visiting two different weddings must get their own preview allowance and
   * their own captured name for each, and `ipHash` is the primary key.
   */
  private hash(tenantId: string, ipAddress: string) {
    return createHash('sha256').update(`${tenantId}:${ipAddress}`).digest('hex');
  }

  async preview(tenantId: string, ipAddress: string) {
    const ipHash = this.hash(tenantId, ipAddress);
    let visit = await this.previews.findOne({ where: { ipHash } });

    if (!visit) {
      visit = await this.previews.save(this.previews.create({ ipHash, tenantId }));
    }

    const elapsedSeconds = Math.floor((Date.now() - visit.firstSeenAt.getTime()) / 1000);
    return {
      previewRemainingSeconds: Math.max(0, PREVIEW_SECONDS - elapsedSeconds),
      previewConsumed: elapsedSeconds >= PREVIEW_SECONDS,
      // The name captured for this IP (null the first time), so the gate knows
      // whether it still needs to ask for it.
      name: visit.name ?? null,
    };
  }

  /** Stores/updates the visitor's name for their IP (captured at the gate). */
  async register(tenantId: string, ipAddress: string, name: string) {
    const ipHash = this.hash(tenantId, ipAddress);
    const clean = name.trim().slice(0, 80);
    const visit = (await this.previews.findOne({ where: { ipHash } }))
      ?? this.previews.create({ ipHash, tenantId });
    visit.name = clean;
    await this.previews.save(visit);
    return { name: clean };
  }
}
