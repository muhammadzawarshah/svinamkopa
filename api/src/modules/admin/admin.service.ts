import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, In, IsNull, Not, Repository } from 'typeorm';
import { ModerationStatus } from '../../common/enums';
import { AiNoteEntity, CarouselSlideEntity, FaqEntryEntity, FamilyMemberEntity, GalleryItemEntity, GuestUploadEntity, PaymentMethodEntity, SupportQuestionEntity, VisitorPreviewEntity, WeddingConfigEntity, WeddingEventEntity } from '../../database/entities';
import { WeddingDateService } from '../../platform/customer-data/wedding-date.service';
import { StorageService } from '../../platform/customer-data/storage.service';
import { AssignUploadsDto, CarouselDto, EventDto, FamilyDto, FaqDto, GalleryDto, NoteDto, PaymentDto, UpdateNoteDto, UpdateWeddingDto } from './admin.dto';

/** Every row this service touches carries the workspace it belongs to. */
type Scoped = { id: string; tenantId?: string | null };

@Injectable()
export class AdminService {
  constructor(
    private readonly dates: WeddingDateService,
    private readonly storage: StorageService,
    @InjectRepository(WeddingConfigEntity) private readonly weddings: Repository<WeddingConfigEntity>,
    @InjectRepository(WeddingEventEntity) private readonly events: Repository<WeddingEventEntity>,
    @InjectRepository(FamilyMemberEntity) private readonly family: Repository<FamilyMemberEntity>,
    @InjectRepository(GalleryItemEntity) private readonly gallery: Repository<GalleryItemEntity>,
    @InjectRepository(FaqEntryEntity) private readonly faqs: Repository<FaqEntryEntity>,
    @InjectRepository(GuestUploadEntity) private readonly uploads: Repository<GuestUploadEntity>,
    @InjectRepository(SupportQuestionEntity) private readonly questions: Repository<SupportQuestionEntity>,
    @InjectRepository(CarouselSlideEntity) private readonly carousel: Repository<CarouselSlideEntity>,
    @InjectRepository(AiNoteEntity) private readonly notes: Repository<AiNoteEntity>,
    @InjectRepository(PaymentMethodEntity) private readonly payments: Repository<PaymentMethodEntity>,
    @InjectRepository(VisitorPreviewEntity) private readonly visitors: Repository<VisitorPreviewEntity>,
  ) {}

  /**
   * Guests/organisers who gave their name at the access gate (one per IP).
   * Newest first; rows without a name (preview-only visitors) are excluded.
   */
  async listVisitors(tenantId: string) {
    const rows = await this.visitors.find({
      where: { tenantId, name: Not(IsNull()) },
      order: { firstSeenAt: 'DESC' },
      take: 1000,
    });
    return rows.map((v) => ({ name: v.name ?? '', firstSeenAt: v.firstSeenAt }));
  }

  async dashboard(tenantId: string) {
    const [pendingUploads, unansweredQuestions, totalUploads] = await Promise.all([
      this.uploads.count({ where: { tenantId, status: ModerationStatus.Pending } }),
      this.questions.count({ where: { tenantId, answer: IsNull() } }),
      this.uploads.count({ where: { tenantId } }),
    ]);
    return { pendingUploads, unansweredQuestions, totalUploads };
  }

  async content(tenantId: string) {
    const [wedding, events, family, gallery, faqs, carousel, payments] = await Promise.all([
      this.weddings.find({ where: { tenantId }, take: 1 }),
      this.events.find({ where: { tenantId }, order: { sortOrder: 'ASC' } }),
      this.family.find({ where: { tenantId }, order: { sortOrder: 'ASC' } }),
      this.gallery.find({ where: { tenantId }, order: { createdAt: 'DESC' } }),
      this.faqs.find({ where: { tenantId }, order: { keyword: 'ASC' } }),
      this.carousel.find({ where: { tenantId }, order: { sortOrder: 'ASC' } }),
      this.payments.find({ where: { tenantId }, order: { sortOrder: 'ASC' } }),
    ]);
    return { wedding: wedding[0] ?? null, events, family, gallery, faqs, carousel, payments };
  }

  /** One config row per workspace, created on first save. */
  async updateWedding(tenantId: string, dto: UpdateWeddingDto) {
    await this.storage.assertReferences(tenantId,dto);
    return (await this.dates.update(tenantId,{},dto)).config;
  }

  async createEvent(tenantId: string, dto: EventDto) { await this.storage.assertReferences(tenantId,dto); return this.events.save(this.events.create({ ...dto, tenantId })); }
  updateEvent(tenantId: string, id: string, dto: EventDto) { return this.update(this.events, tenantId, id, dto); }
  deleteEvent(tenantId: string, id: string) { return this.remove(this.events, tenantId, id); }

  async createFamily(tenantId: string, dto: FamilyDto) { await this.storage.assertReferences(tenantId,dto); return this.family.save(this.family.create({ ...dto, tenantId })); }
  updateFamily(tenantId: string, id: string, dto: FamilyDto) { return this.update(this.family, tenantId, id, dto); }
  deleteFamily(tenantId: string, id: string) { return this.remove(this.family, tenantId, id); }

  async createGallery(tenantId: string, dto: GalleryDto) { await this.storage.assertReferences(tenantId,dto); return this.gallery.save(this.gallery.create({ ...dto, tenantId, status: ModerationStatus.Approved })); }
  updateGallery(tenantId: string, id: string, dto: GalleryDto) { return this.update(this.gallery, tenantId, id, dto); }
  deleteGallery(tenantId: string, id: string) { return this.remove(this.gallery, tenantId, id); }

  createFaq(tenantId: string, dto: FaqDto) { return this.faqs.save(this.faqs.create({ ...dto, tenantId, active: true })); }
  updateFaq(tenantId: string, id: string, dto: FaqDto) { return this.update(this.faqs, tenantId, id, dto); }
  deleteFaq(tenantId: string, id: string) { return this.remove(this.faqs, tenantId, id); }

  async createCarousel(tenantId: string, dto: CarouselDto) { await this.storage.assertReferences(tenantId,dto); return this.carousel.save(this.carousel.create({ ...dto, tenantId, active: true })); }
  updateCarousel(tenantId: string, id: string, dto: CarouselDto) { return this.update(this.carousel, tenantId, id, dto); }
  deleteCarousel(tenantId: string, id: string) { return this.remove(this.carousel, tenantId, id); }

  async createPayment(tenantId: string, dto: PaymentDto) { await this.storage.assertReferences(tenantId,dto); return this.payments.save(this.payments.create({ ...dto, tenantId, active: dto.active ?? true })); }
  updatePayment(tenantId: string, id: string, dto: PaymentDto) { return this.update(this.payments, tenantId, id, dto); }
  deletePayment(tenantId: string, id: string) { return this.remove(this.payments, tenantId, id); }

  // Drag-reorder: persist the new display order (sortOrder = position in list).
  reorderEvents(tenantId: string, ids: string[]) { return this.reorder(this.events, tenantId, ids); }
  reorderFamily(tenantId: string, ids: string[]) { return this.reorder(this.family, tenantId, ids); }
  reorderCarousel(tenantId: string, ids: string[]) { return this.reorder(this.carousel, tenantId, ids); }
  reorderPayments(tenantId: string, ids: string[]) { return this.reorder(this.payments, tenantId, ids); }

  private async reorder<T extends Scoped & { sortOrder: number }>(repo: Repository<T>, tenantId: string, ids: string[]) {
    // The tenant filter is part of the WHERE, not a pre-check: an id from
    // another workspace simply matches nothing instead of being reordered.
    await Promise.all(
      ids.map((id, index) => repo.update({ id, tenantId } as FindOptionsWhere<T>, { sortOrder: index } as never)),
    );
    return { reordered: ids.length };
  }

  // Bulk-tag guest uploads that were submitted without an event, or re-tag
  // any selection at once — used by the admin "assign to event" page. A null
  // `eventId` clears the tag, so a wrongly assigned batch is one call to undo.
  async assignUploadsToEvent(tenantId: string, dto: AssignUploadsDto) {
    // Same check POST /uploads makes: a tag pointing at no event is an orphan
    // that reads as "assigned" everywhere but resolves to nothing.
    if (dto.eventId !== null && !(await this.events.findOne({ where: { id: dto.eventId, tenantId } }))) {
      throw new BadRequestException('Unknown eventId');
    }
    await this.uploads.update({ id: In(dto.uploadIds), tenantId }, { eventId: dto.eventId });
    return { assigned: dto.uploadIds.length };
  }

  // AI knowledge notes — free-form info admins write for the chatbot to use.
  listNotes(tenantId: string) { return this.notes.find({ where: { tenantId }, order: { createdAt: 'DESC' } }); }
  createNote(tenantId: string, dto: NoteDto) { return this.notes.save(this.notes.create({ tenantId, title: dto.title?.trim() ?? '', content: dto.content, createdBy: dto.createdBy?.trim() ?? '', active: true })); }
  updateNote(tenantId: string, id: string, dto: UpdateNoteDto) { return this.update(this.notes, tenantId, id, dto); }
  deleteNote(tenantId: string, id: string) { return this.remove(this.notes, tenantId, id); }

  /**
   * Loads by id *and* workspace. A row belonging to another customer is a 404
   * rather than a 403 — an admin has no business learning that it exists.
   */
  private async update<T extends Scoped>(repo: Repository<T>, tenantId: string, id: string, dto: Partial<T>) {
    await this.storage.assertReferences(tenantId,dto);
    const item = await repo.findOne({ where: { id, tenantId } as FindOptionsWhere<T> });
    if (!item) throw new NotFoundException('Content item not found');
    // `tenantId` is never taken from the payload, so a crafted body cannot
    // move a row into (or out of) somebody else's workspace.
    return repo.save(Object.assign(item, dto, { tenantId }));
  }

  private async remove<T extends Scoped>(repo: Repository<T>, tenantId: string, id: string) {
    const result = await repo.delete({ id, tenantId } as FindOptionsWhere<T>);
    if (!result.affected) throw new NotFoundException('Content item not found');
    return { deleted: true };
  }
}
