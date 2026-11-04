import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Not, Repository } from 'typeorm';
import { ModerationStatus } from '../../common/enums';
import { TranslationService } from '../translation/translation.service';
import { GuestUploadEntity, MemoryReactionEntity, SupportQuestionEntity, WeddingEventEntity } from '../../database/entities';
import { StorageService } from '../../platform/customer-data/storage.service';
import { localMedia } from '../../platform/customer-data/data-files';
import { CreateUploadDto, ReportContentDto } from './dto/upload.dto';
import { colorSeedFor, normalizeName, tidy } from './post-grouping';
import { MediaOptimizationService } from './media-optimization.service';

/** The emoji reactions guests may leave on a memory. */
export const ALLOWED_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '👏', '🎉', '🔥'];

type ReactionSummary = { counts: Record<string, number>; mine: string[] };

export type PublicComment = {
  id: string;
  postId: string;
  guest: { displayName: string; colorSeed: number };
  body: string;
  createdAt: string;
};

@Injectable()
export class UploadsService {
  constructor(
    private readonly storage: StorageService,
    @InjectRepository(GuestUploadEntity) private readonly repo: Repository<GuestUploadEntity>,
    @InjectRepository(MemoryReactionEntity) private readonly reactions: Repository<MemoryReactionEntity>,
    @InjectRepository(WeddingEventEntity) private readonly events: Repository<WeddingEventEntity>,
    private readonly dataSource: DataSource,
    private readonly mediaOptimization: MediaOptimizationService,
    private readonly translation: TranslationService,
  ) {}

  async commentsForPosts(tenantId: string, postIds: string[]): Promise<Record<string, PublicComment[]>> {
    const result: Record<string, PublicComment[]> = {};
    for (const postId of postIds) result[postId] = [];
    if (!postIds.length) return result;

    const rows = await this.dataSource.query<{
      id: string;
      postId: string;
      body: string;
      createdAt: Date | string;
      displayName: string;
      colorSeed: number;
    }[]>(
      'SELECT c.id, c."postId" AS "postId", c.body, c."createdAt" AS "createdAt", ' +
        'g."displayName" AS "displayName", g."colorSeed" AS "colorSeed" ' +
        'FROM comments c INNER JOIN guests g ON g.id = c."guestId" ' +
        'WHERE c.status = $1 AND c."tenantId" = $2 AND c."postId" = ANY($3::uuid[]) ' +
        'ORDER BY c."createdAt" ASC',
      ['visible', tenantId, postIds],
    );

    for (const row of rows) {
      const bucket = result[row.postId];
      if (!bucket) continue;
      bucket.push({
        id: row.id,
        postId: row.postId,
        guest: { displayName: row.displayName, colorSeed: Number(row.colorSeed) || 0 },
        body: row.body,
        createdAt: new Date(row.createdAt).toISOString(),
      });
    }
    return result;
  }

  async commentsForPost(tenantId: string, postId: string): Promise<PublicComment[]> {
    const post = await this.repo.findOne({ where: { id: postId, tenantId, status: Not(ModerationStatus.Rejected) } });
    if (!post) throw new NotFoundException('Post not found');
    const grouped = await this.commentsForPosts(tenantId, [postId]);
    return grouped[postId] ?? [];
  }

  /**
   * Records a guest's report against a post (or one of its comments) in the
   * admin inbox, where the couple can remove it. Reports are what App Store
   * guideline 1.2 asks of any app showing user-generated content.
   */
  async report(tenantId: string, postId: string, dto: ReportContentDto) {
    const post = await this.repo.findOne({ where: { id: postId, tenantId } });
    if (!post) throw new NotFoundException('Post not found');
    const target = dto.commentId ? `a comment (${dto.commentId}) on the post by ${post.guestName}` : `the post by ${post.guestName}`;
    await this.dataSource.getRepository(SupportQuestionEntity).save({
      tenantId,
      askedBy: `Content report${dto.reporterName?.trim() ? ` from ${tidy(dto.reporterName)}` : ''}`,
      question: `Reported ${target} (upload ${post.id}). Reason: ${dto.reason.trim()}`,
    });
    return { reported: true };
  }

  async createComment(tenantId: string, postId: string, input: { guestName: string; body: string; reactorId: string }): Promise<PublicComment> {
    const post = await this.repo.findOne({ where: { id: postId, tenantId, status: Not(ModerationStatus.Rejected) } });
    if (!post) throw new NotFoundException('Post not found');

    const displayName = tidy(input.guestName);
    const body = input.body.trim();
    if (displayName.length < 2) throw new BadRequestException('Please enter your name');
    if (!body) throw new BadRequestException('Comment cannot be empty');

    return this.dataSource.transaction(async (manager) => {
      // The same device attending two different weddings is two guests, so
      // the workspace is part of the lookup as well as of the insert.
      const existing = await manager.query<{ id: string }[]>(
        'SELECT id FROM guests WHERE "deviceToken" = $1 AND "tenantId" = $2 ORDER BY "createdAt" ASC LIMIT 1',
        [input.reactorId, tenantId],
      );
      let guestId = existing[0]?.id;
      const normalizedName = normalizeName(displayName);
      const colorSeed = colorSeedFor(normalizedName);

      if (guestId) {
        await manager.query(
          'UPDATE guests SET "displayName" = $1, "normalizedName" = $2, "colorSeed" = $3 WHERE id = $4',
          [displayName, normalizedName, colorSeed, guestId],
        );
      } else {
        const inserted = await manager.query<{ id: string }[]>(
          'INSERT INTO guests ("displayName", "normalizedName", "deviceToken", "colorSeed", "tenantId") ' +
            'VALUES ($1, $2, $3, $4, $5) RETURNING id',
          [displayName, normalizedName, input.reactorId, colorSeed, tenantId],
        );
        guestId = inserted[0].id;
      }

      const rows = await manager.query<{ id: string; createdAt: Date | string }[]>(
        'INSERT INTO comments ("postId", "guestId", body, status, "tenantId") ' +
          'VALUES ($1, $2, $3, $4, $5) RETURNING id, "createdAt" AS "createdAt"',
        [postId, guestId, body, 'visible', tenantId],
      );
      return {
        id: rows[0].id,
        postId,
        guest: { displayName, colorSeed },
        body,
        createdAt: new Date(rows[0].createdAt).toISOString(),
      };
    });
  }

  /** Reaction counts (and this device's own reactions) for a set of memories. */
  async reactionsFor(tenantId: string, ids: string[], reactorId?: string): Promise<Record<string, ReactionSummary>> {
    const result: Record<string, ReactionSummary> = {};
    for (const id of ids) result[id] = { counts: {}, mine: [] };
    if (!ids.length) return result;
    // memory_reactions has no tenant column of its own — the memory it points
    // at owns the workspace, so the join is what scopes this query. Doing it
    // in SQL keeps it to one round trip instead of a pre-check per request.
    const rows = await this.reactions
      .createQueryBuilder('r')
      .innerJoin(GuestUploadEntity, 'u', 'u.id = r.uploadId AND u.tenantId = :tenantId', { tenantId })
      .where('r.uploadId IN (:...ids)', { ids })
      .getMany()
      .catch(() => []);
    for (const row of rows) {
      const bucket = result[row.uploadId];
      if (!bucket) continue;
      bucket.counts[row.emoji] = (bucket.counts[row.emoji] ?? 0) + 1;
      if (reactorId && row.reactorId === reactorId) bucket.mine.push(row.emoji);
    }
    return result;
  }

  /**
   * Adds the reaction if the device hasn't used it, otherwise removes it. A
   * reactor may only have one active reaction per memory — picking a new one
   * replaces whichever they had before.
   */
  async toggleReaction(tenantId: string, uploadId: string, emoji: string, reactorId: string): Promise<ReactionSummary> {
    if (!ALLOWED_REACTIONS.includes(emoji)) throw new BadRequestException('Unsupported reaction');
    const memory = await this.repo.findOne({ where: { id: uploadId, tenantId } });
    if (!memory) throw new NotFoundException('Memory not found');
    const existing = await this.reactions.findOne({ where: { uploadId, emoji, reactorId } });
    if (existing) {
      await this.reactions.remove(existing);
    } else {
      await this.reactions.delete({ uploadId, reactorId });
      await this.reactions.save(this.reactions.create({ uploadId, emoji, reactorId }));
    }
    return (await this.reactionsFor(tenantId, [uploadId], reactorId))[uploadId];
  }
  /**
   * Translates the one field on a guest's upload that carries words.
   *
   * `guestName` is deliberately left alone — a person's name is not a phrase
   * to be translated, and turning "Anna" into something else would be wrong in
   * every language. English passes straight through; anything else comes from
   * the same cache the couple's own content uses, so each caption is
   * translated once and then read from the database.
   */
  private async localizeUploads<T extends { caption?: string | null }>(rows: T[], lang: string): Promise<T[]> {
    if (!TranslationService.isSupported(lang) || !rows.length) return rows;
    const captions = rows.map((row) => row.caption ?? '');
    const translated = await this.translation.translateMany(captions, lang).catch(() => captions);
    return rows.map((row, index) => ({ ...row, caption: translated[index] ?? row.caption }));
  }

  list(tenantId: string) { return this.repo.find({ where: { tenantId }, order: { createdAt: 'DESC' } }); }
  /**
   * `order`/`limit`/`offset` default to the historical unbounded newest-first
   * behavior (used by the by-event swipe gallery) — the memories album page
   * opts into oldest-first pagination explicitly via its own query params.
   */
  async listApproved(
    tenantId: string,
    eventId?: string,
    options?: { limit?: number; offset?: number; order?: 'ASC' | 'DESC'; lang?: string },
  ) {
    const { limit, offset, order = 'DESC', lang = 'en' } = options ?? {};
    const rows = await this.repo.find({
      where: eventId
        ? { tenantId, status: Not(ModerationStatus.Rejected), eventId }
        : { tenantId, status: Not(ModerationStatus.Rejected) },
      order: { createdAt: order },
      ...(limit !== undefined ? { take: limit } : {}),
      ...(offset !== undefined ? { skip: offset } : {}),
    });
    // The rows were fetched and then dropped on the floor: this method lost
    // its `return` when it was rewritten for tenants and translation, so the
    // endpoint answered 200 with an empty body and the by-event gallery showed
    // "0 events, 0 memories" to every guest of every wedding.
    return this.localizeUploads(rows, lang);
  }
  /** Public Stories contain explicit Story uploads plus every visible video.
   *  Rejected legacy rows stay hidden; new uploads publish immediately. */
  async listApprovedStories(tenantId: string, options?: { limit?: number; offset?: number; lang?: string }) {
    const requestedLimit = options?.limit;
    const requestedOffset = options?.offset;
    const limit = requestedLimit !== undefined && Number.isFinite(requestedLimit)
      ? Math.min(50, Math.max(1, Math.trunc(requestedLimit)))
      : undefined;
    const offset = requestedOffset !== undefined && Number.isFinite(requestedOffset)
      ? Math.max(0, Math.trunc(requestedOffset))
      : undefined;
    const rows = await this.repo.find({
      where: [
        { tenantId, status: Not(ModerationStatus.Rejected), contentType: 'story' },
        { tenantId, status: Not(ModerationStatus.Rejected), mediaType: 'video' },
      ],
      order: { createdAt: 'DESC' },
      ...(limit !== undefined ? { take: limit } : {}),
      ...(offset !== undefined ? { skip: offset } : {}),
    });
    return this.localizeUploads(rows, options?.lang ?? 'en');
  }
  /** Site-wide totals for the memories page hero — computed server-side so a
   *  lazily-paginated grid never makes the number tick upward while scrolling. */
  async approvedSummary(tenantId: string): Promise<{ totalMemories: number; totalGuests: number }> {
    const totalMemories = await this.repo.count({ where: { tenantId, status: Not(ModerationStatus.Rejected) } });
    const distinct = await this.repo
      .createQueryBuilder('u')
      .select('COUNT(DISTINCT u.guestName)', 'count')
      .where('u.tenantId = :tenantId', { tenantId })
      .andWhere('u.status != :status', { status: ModerationStatus.Rejected })
      .getRawOne<{ count: string }>();
    return { totalMemories, totalGuests: Number(distinct?.count ?? 0) };
  }
  findOne(tenantId: string, id: string) { return this.repo.findOne({ where: { id, tenantId } }); }
  /** Event tagging is optional. A supplied id is checked against a real row
   *  rather than trusted from the client. */
  async create(tenantId: string, dto: CreateUploadDto) {
    await this.storage.assertReferences(tenantId,dto);
    const actualSize=dto.fileUrl?.startsWith('/uploads/') ? (await localMedia(dto.fileUrl)).size : 0;
    if (dto.eventId) {
      const event = await this.events.findOne({ where: { id: dto.eventId, tenantId } });
      if (!event) throw new BadRequestException('Unknown eventId');
    }
    const upload = await this.repo.save(this.repo.create({
      ...dto,
      tenantId,
      fileSizeBytes: actualSize,
      originalFileUrl: dto.fileUrl,
      contentType: dto.contentType ?? 'post',
      eventId: dto.eventId ?? null,
      status: ModerationStatus.Approved,
    }));
    return this.mediaOptimization.afterUpload(upload);
  }
  async remove(tenantId: string, id: string) {
    const upload = await this.repo.findOne({ where: { id, tenantId } });
    if (!upload) throw new NotFoundException('Upload not found');
    await this.reactions.delete({ uploadId: id }).catch(() => undefined);
    await this.repo.remove(upload);
    return { deleted: true };
  }
}
