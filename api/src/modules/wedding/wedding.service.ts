import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ModerationStatus } from '../../common/enums';
import { CarouselSlideEntity, FamilyMemberEntity, GalleryItemEntity, GuestUploadEntity, PaymentMethodEntity, WeddingConfigEntity, WeddingEventEntity } from '../../database/entities';
import { TenantService } from '../../platform/tenancy/tenant.service';
import { TranslationService } from '../translation/translation.service';
@Injectable()
export class WeddingService {
  constructor(
    @InjectRepository(WeddingConfigEntity) private readonly configRepo: Repository<WeddingConfigEntity>,
    @InjectRepository(WeddingEventEntity) private readonly eventsRepo: Repository<WeddingEventEntity>,
    @InjectRepository(FamilyMemberEntity) private readonly familyRepo: Repository<FamilyMemberEntity>,
    @InjectRepository(GalleryItemEntity) private readonly galleryRepo: Repository<GalleryItemEntity>,
    @InjectRepository(CarouselSlideEntity) private readonly carouselRepo: Repository<CarouselSlideEntity>,
    @InjectRepository(PaymentMethodEntity) private readonly paymentsRepo: Repository<PaymentMethodEntity>,
    @InjectRepository(GuestUploadEntity) private readonly guestUploadsRepo: Repository<GuestUploadEntity>,
    private readonly translation: TranslationService,
    private readonly tenants: TenantService,
  ) {}

  /**
   * Whether this request is for the original single-wedding deployment.
   *
   * It decides who sees the sample content below. Those samples exist so the
   * first deployment had something to render before anything was configured;
   * on a workspace an organiser just created for a client they would be
   * somebody else's names, family and photos on that client's own site, which
   * is the one thing a wedding site must never show. Every other workspace
   * gets an empty section instead — "nothing added yet" is the truth.
   */
  private async isLegacyWorkspace(tenantId: string): Promise<boolean> {
    // TenantService memoises the lookup for the process lifetime, so this is
    // a map read rather than a query on the hot public path.
    return tenantId === (await this.tenants.defaultTenantId());
  }

  /**
   * Translates the given [fields] of each item into [lang] (one batched AI call
   * per payload, cached). English passes through untouched. Returns plain
   * objects so the JSON response is unaffected.
   */
  private async localize<T extends Record<string, unknown>>(items: T[], fields: string[], lang: string): Promise<T[]> {
    if (!items.length || !TranslationService.isSupported(lang)) return items;
    const texts: string[] = [];
    const positions: Array<[number, string]> = [];
    items.forEach((item, i) => {
      for (const field of fields) {
        const value = item[field];
        if (typeof value === 'string' && value.trim()) {
          positions.push([i, field]);
          texts.push(value);
        }
      }
    });
    if (!texts.length) return items;
    const translated = await this.translation.translateMany(texts, lang).catch(() => texts);
    const clones = items.map((item) => ({ ...item })) as T[];
    positions.forEach(([i, field], idx) => {
      (clones[i] as Record<string, unknown>)[field] = translated[idx];
    });
    return clones;
  }

  async overview(tenantId: string, lang = 'en') {
    const rows = await this.configRepo.find({ where: { tenantId }, take: 1 }).catch(() => []);
    const sample = { brideName: 'Aija', groomName: 'Abhi', weddingDate: 'Coming soon', venueName: 'Grand Wedding Hall', venueAddress: 'Main Boulevard, Wedding District', transportDescription: 'On 17/07, there will be transport from Riga to the wedding place. Details will follow.', mapUrl: 'https://maps.google.com', streamUrl: 'https://example.com/live-stream', giftUrl: 'https://paypal.me/aijaabhiwedding', themeName: 'Passport Invitation' };
    // A workspace with no details yet renders as blank, not as another
    // couple's wedding. The shape is kept so clients need no null handling.
    const blank = { brideName: '', groomName: '', themeName: 'Passport Invitation' };
    const overview = rows[0] ?? ((await this.isLegacyWorkspace(tenantId)) ? sample : blank);
    const [localized] = await this.localize([overview as unknown as Record<string, unknown>], ['transportDescription', 'heroTagline', 'heroEyebrow', 'heroCtaLabel', 'liveTitle'], lang);
    return localized;
  }
  async events(tenantId: string, lang = 'en') {
    const rows = await this.eventsRepo.find({ where: { tenantId }, order: { sortOrder: 'ASC' } }).catch(() => []);
    const list = rows.length || !(await this.isLegacyWorkspace(tenantId)) ? rows : [
      { id: 'welcome', title: 'Welcome Dinner', eventDate: 'Day 1', eventTime: '7:30 PM', venue: 'Main Hall', description: 'A warm arrival evening for family and close friends.' },
      { id: 'ceremony', title: 'Wedding Ceremony', eventDate: 'Day 2', eventTime: '4:00 PM', venue: 'Garden Pavilion', description: 'The main ceremony with live stream access for remote guests.' },
      { id: 'reception', title: 'Reception', eventDate: 'Day 2', eventTime: '8:00 PM', venue: 'Grand Ballroom', description: 'Dinner, speeches, family photos, and celebration.' },
    ];
    // Approved-memory counts per event, for the memories album's chapter rail —
    // computed here so the rail never has to load every photo just to count
    // them. Combines guest uploads and admin-curated gallery photos tagged to
    // the same event.
    const [uploadCounts, galleryCounts] = await Promise.all([
      this.guestUploadsRepo
        .createQueryBuilder('u')
        .select('u.eventId', 'eventId')
        .addSelect('COUNT(*)', 'count')
        .where('u.tenantId = :tenantId', { tenantId })
        .andWhere('u.status = :status', { status: ModerationStatus.Approved })
        .andWhere('u.contentType = :contentType', { contentType: 'post' })
        .andWhere('u.eventId IS NOT NULL')
        .groupBy('u.eventId')
        .getRawMany<{ eventId: string; count: string }>()
        .catch(() => []),
      this.galleryRepo
        .createQueryBuilder('g')
        .select('g.eventId', 'eventId')
        .addSelect('COUNT(*)', 'count')
        .where('g.tenantId = :tenantId', { tenantId })
        .andWhere('g.status = :status', { status: ModerationStatus.Approved })
        .andWhere('g.eventId IS NOT NULL')
        .groupBy('g.eventId')
        .getRawMany<{ eventId: string; count: string }>()
        .catch(() => []),
    ]);
    const countByEventId = new Map<string, number>();
    for (const row of [...uploadCounts, ...galleryCounts]) {
      countByEventId.set(row.eventId, (countByEventId.get(row.eventId) ?? 0) + Number(row.count));
    }
    const withCounts = list.map((event) => ({ ...event, count: countByEventId.get(event.id) ?? 0 }));
    return this.localize(withCounts as unknown as Record<string, unknown>[], ['title', 'description', 'eventDate', 'venue'], lang);
  }
  async family(tenantId: string, lang = 'en') {
    const rows = await this.familyRepo.find({ where: { tenantId }, order: { sortOrder: 'ASC' } }).catch(() => []);
    const list = rows.length || !(await this.isLegacyWorkspace(tenantId)) ? rows : [
      { id: 'aija', name: 'Aija', relation: 'Bride', side: 'Couple', imageUrl: '/images/couple_login.jpg' },
      { id: 'abhi', name: 'Abhi', relation: 'Groom', side: 'Couple', imageUrl: '/images/couple_login.jpg' },
      { id: 'bride-parents', name: 'Bride Parents', relation: 'Mom & Dad', side: 'Aija Family', imageUrl: '/images/passport_invitation.jpeg' },
      { id: 'groom-parents', name: 'Groom Parents', relation: 'Mom & Dad', side: 'Abhi Family', imageUrl: '/images/passport_invitation.jpeg' },
    ];
    return this.localize(list as unknown as Record<string, unknown>[], ['relation', 'side', 'description'], lang);
  }
  async gallery(tenantId: string, lang = 'en', eventId?: string) {
    const where = eventId
      ? { tenantId, status: ModerationStatus.Approved, eventId }
      : { tenantId, status: ModerationStatus.Approved };
    const rows = await this.galleryRepo.find({ where, order: { createdAt: 'DESC' } }).catch(() => []);
    // The generic fallback images only make sense for the unfiltered gallery
    // (nothing configured yet) — an event-filtered query with zero rows just
    // means that event has no gallery photos, not "show the placeholders".
    const list = rows.length || eventId || !(await this.isLegacyWorkspace(tenantId)) ? rows : [
      { id: 'passport', title: 'Passport Invitation', caption: 'Aija & Abhi wedding identity.', mediaUrl: '/images/passport_invitation.jpeg', mediaType: 'photo' },
      { id: 'itinerary', title: 'Wedding Itinerary', caption: 'The journey begins here.', mediaUrl: '/images/itinerary_slide_1.png', mediaType: 'photo' },
    ];
    return this.localize(list as unknown as Record<string, unknown>[], ['title', 'caption'], lang);
  }
  async carousel(tenantId: string, lang = 'en') {
    const rows = await this.carouselRepo
      .find({ where: { tenantId, active: true }, order: { sortOrder: 'ASC' } })
      .catch(() => []);
    return this.localize(rows as unknown as Record<string, unknown>[], ['caption'], lang);
  }
  async paymentMethods(tenantId: string, lang = 'en') {
    const rows = await this.paymentsRepo
      .find({ where: { tenantId, active: true }, order: { sortOrder: 'ASC' } })
      .catch(() => []);
    return this.localize(rows as unknown as Record<string, unknown>[], ['description'], lang);
  }
}
