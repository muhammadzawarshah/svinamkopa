import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash } from 'crypto';
import { Repository } from 'typeorm';
import { VisitorPreviewEntity } from '../../database/entities';

const PREVIEW_SECONDS = 15;

@Injectable()
export class AccessService {
  constructor(
    @InjectRepository(VisitorPreviewEntity)
    private readonly previews: Repository<VisitorPreviewEntity>,
  ) {}

  async preview(ipAddress: string) {
    const ipHash = createHash('sha256').update(ipAddress).digest('hex');
    let visit = await this.previews.findOne({ where: { ipHash } });

    if (!visit) {
      visit = await this.previews.save(this.previews.create({ ipHash }));
    }

    const elapsedSeconds = Math.floor((Date.now() - visit.firstSeenAt.getTime()) / 1000);
    return {
      previewRemainingSeconds: Math.max(0, PREVIEW_SECONDS - elapsedSeconds),
      previewConsumed: elapsedSeconds >= PREVIEW_SECONDS,
    };
  }
}
