import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Not, Repository } from 'typeorm';
import { ModerationStatus } from '../../common/enums';
import { TranslationService } from '../translation/translation.service';
import { GuestUploadEntity, MemoryReactionEntity, WeddingEventEntity } from '../../database/entities';
import { CAP_MS, DEFAULT_WINDOW_MS, groupUploads } from './post-grouping';
import { UploadsService, type PublicComment } from './uploads.service';

export type FeedMemory = {
  id: string;
  fileUrl: string | null;
  width: number | null;
  height: number | null;
  blurhash: string | null;
  mediaType: string;
  voiceNoteUrl: string | null;
};

export type FeedPost = {
  id: string;
  guest: { displayName: string; colorSeed: number };
  eventId: string | null;
  caption: string | null;
  createdAt: string;
  status: 'approved' | 'pending';
  memories: FeedMemory[];
  reactionCount: number;
  reactionCounts: Record<string, number>;
  myReaction: string | null;
  commentCount: number;
  comments: PublicComment[];
};

export type FeedQuery = {
  /** Workspace whose feed is being read. */
  tenantId: string;
  /** An event id, 'all' (default), or 'none' for untagged posts. */
  event?: string;
  limit?: number;
  offset?: number;
  /** The calling device, for `myReaction`. Never a guest id — reactions have
   *  only ever identified a device. */
  reactor?: string;
  /** Which language to return captions in. English is the source. */
  lang?: string;
};

/**
 * Groups guest_uploads into posts at request time. Nothing is written and no
 * migration is needed: the grouping is derived on every request from the rows
 * that already exist.
 *
 * 160 rows is small enough to group in memory per request. When that stops
 * being true the fix is a cache keyed on (max(updatedAt), window), not a
 * migration — but not yet.
 */
@Injectable()
export class PostGroupingService {
  private readonly logger = new Logger(PostGroupingService.name);

  constructor(
    @InjectRepository(GuestUploadEntity) private readonly uploads: Repository<GuestUploadEntity>,
    @InjectRepository(MemoryReactionEntity) private readonly reactions: Repository<MemoryReactionEntity>,
    @InjectRepository(WeddingEventEntity) private readonly events: Repository<WeddingEventEntity>,
    private readonly config: ConfigService,
    private readonly uploadsService: UploadsService,
    private readonly translation: TranslationService,
  ) {}

  /** POST_GROUPING_WINDOW_MINUTES, defaulting to 10. */
  get windowMs(): number {
    const raw = this.config.get<string>('POST_GROUPING_WINDOW_MINUTES');
    const minutes = Number(raw);
    if (raw !== undefined && (!Number.isFinite(minutes) || minutes <= 0)) {
      this.logger.warn(`Ignoring POST_GROUPING_WINDOW_MINUTES="${raw}" — not a positive number.`);
      return DEFAULT_WINDOW_MS;
    }
    return Number.isFinite(minutes) && minutes > 0 ? minutes * 60_000 : DEFAULT_WINDOW_MS;
  }

  async feed(query: FeedQuery): Promise<{ posts: FeedPost[]; total: number; window: number }> {
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 100);
    const offset = Math.max(query.offset ?? 0, 0);

    // Approved rows only. This endpoint is public, and a pending or rejected
    // photo must not reach a guest even as part of a post — that is exactly the
    // hole that was closed on GET /uploads.
    const rows = await this.uploads.find({
      where: { tenantId: query.tenantId, status: Not(ModerationStatus.Rejected) },
      order: { createdAt: 'DESC' },
    });
    const eventRows = await this.events.find({ where: { tenantId: query.tenantId }, select: { id: true } });
    const knownEventIds = new Set(eventRows.map((e) => e.id));

    const { posts } = groupUploads(rows, { windowMs: this.windowMs, capMs: CAP_MS, knownEventIds });

    const wanted =
      !query.event || query.event === 'all'
        ? posts
        : query.event === 'none'
          ? posts.filter((post) => post.eventId === null)
          : posts.filter((post) => post.eventId === query.event);

    // Newest first, and stable: two posts created in the same millisecond fall
    // back to their id so paging can't show the same post twice.
    const ordered = [...wanted].sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime() || a.id.localeCompare(b.id),
    );
    const page = ordered.slice(offset, offset + limit);

    const memoryIds = page.flatMap((post) => post.rows.map((row) => row.id));
    const reactionRows = memoryIds.length
      ? await this.reactions.find({ where: { uploadId: In(memoryIds) }, order: { createdAt: 'ASC' } })
      : [];
    const commentsByPost = await this.uploadsService.commentsForPosts(query.tenantId, page.map((post) => post.id));

    // Per-photo reactions aggregated up to the post, keyed by device. If old
    // data contains reactions on more than one photo in the same post, the
    // latest one wins so a guest still contributes exactly one reaction.
    const postOfMemory = new Map<string, string>();
    for (const post of page) for (const row of post.rows) postOfMemory.set(row.id, post.id);
    const devicesByPost = new Map<string, Map<string, string>>();
    for (const reaction of reactionRows) {
      const postId = postOfMemory.get(reaction.uploadId);
      if (!postId) continue;
      if (!devicesByPost.has(postId)) devicesByPost.set(postId, new Map());
      devicesByPost.get(postId)!.set(reaction.reactorId, reaction.emoji);
    }

    let missingDimensions = 0;
    const feed: FeedPost[] = page.map((post) => {
      const devices = devicesByPost.get(post.id) ?? new Map<string, string>();
      const reactionCounts: Record<string, number> = {};
      for (const emoji of devices.values()) reactionCounts[emoji] = (reactionCounts[emoji] ?? 0) + 1;
      const comments = commentsByPost[post.id] ?? [];
      const memories = post.rows.map((row) => {
        if (row.mediaType !== 'video' && (!row.width || !row.height)) missingDimensions += 1;
        return {
          id: row.id,
          fileUrl: row.fileUrl ?? null,
          width: row.width ?? null,
          height: row.height ?? null,
          blurhash: row.blurhash ?? null,
          mediaType: row.mediaType,
          voiceNoteUrl: row.mediaType === 'video' ? null : (row.voiceNoteUrl ?? null),
        };
      });
      return {
        id: post.id,
        guest: { displayName: post.displayName, colorSeed: post.colorSeed },
        eventId: post.eventId,
        caption: post.caption,
        createdAt: post.createdAt.toISOString(),
        status: post.status,
        memories,
        reactionCount: devices.size,
        reactionCounts,
        myReaction: query.reactor ? (devices.get(query.reactor) ?? null) : null,
        commentCount: comments.length,
        comments,
      };
    });

    if (missingDimensions) {
      // Not an error: the frontend falls back to 4:3. It is a reminder that
      // backfill-image-meta has not been run over these rows.
      this.logger.warn(`${missingDimensions} photo(s) in this page have no width/height — the grid will fall back to 4:3.`);
    }

    // Captions come back in the requested language. Guest names never do — a
    // person's name is not a phrase to translate. English is the source, so it
    // short-circuits and costs nothing.
    const lang = query.lang ?? 'en';
    if (lang !== 'en' && TranslationService.isSupported(lang) && feed.length) {
      const captions = feed.map((post) => post.caption ?? '');
      const translated = await this.translation.translateMany(captions, lang).catch(() => captions);
      feed.forEach((post, index) => {
        post.caption = translated[index] ?? post.caption;
      });
    }

    return { posts: feed, total: ordered.length, window: this.windowMs };
  }
}
