import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { ModerationStatus } from '../../common/enums';
import { CarouselSlideEntity, FaqEntryEntity, FamilyMemberEntity, GalleryItemEntity, GuestUploadEntity, SupportQuestionEntity, WeddingConfigEntity, WeddingEventEntity } from '../../database/entities';
import { CarouselDto, EventDto, FamilyDto, FaqDto, GalleryDto, UpdateWeddingDto } from './admin.dto';

@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(WeddingConfigEntity) private readonly weddings: Repository<WeddingConfigEntity>,
    @InjectRepository(WeddingEventEntity) private readonly events: Repository<WeddingEventEntity>,
    @InjectRepository(FamilyMemberEntity) private readonly family: Repository<FamilyMemberEntity>,
    @InjectRepository(GalleryItemEntity) private readonly gallery: Repository<GalleryItemEntity>,
    @InjectRepository(FaqEntryEntity) private readonly faqs: Repository<FaqEntryEntity>,
    @InjectRepository(GuestUploadEntity) private readonly uploads: Repository<GuestUploadEntity>,
    @InjectRepository(SupportQuestionEntity) private readonly questions: Repository<SupportQuestionEntity>,
    @InjectRepository(CarouselSlideEntity) private readonly carousel: Repository<CarouselSlideEntity>,
  ) {}

  async dashboard() {
    const [pendingUploads, unansweredQuestions, totalUploads] = await Promise.all([this.uploads.count({ where: { status: ModerationStatus.Pending } }), this.questions.count({ where: { answer: IsNull() } }), this.uploads.count()]);
    return { pendingUploads, unansweredQuestions, totalUploads, admins: [{ name: 'Wedding Organizer', role: 'organizer' }, { name: 'Aija', role: 'super_admin' }, { name: 'Abhi', role: 'super_admin' }] };
  }

  async content() {
    const [wedding, events, family, gallery, faqs, carousel] = await Promise.all([this.weddings.find({ take: 1 }), this.events.find({ order: { sortOrder: 'ASC' } }), this.family.find({ order: { sortOrder: 'ASC' } }), this.gallery.find({ order: { createdAt: 'DESC' } }), this.faqs.find({ order: { keyword: 'ASC' } }), this.carousel.find({ order: { sortOrder: 'ASC' } })]);
    return { wedding: wedding[0] ?? null, events, family, gallery, faqs, carousel };
  }

  async updateWedding(dto: UpdateWeddingDto) { const current = (await this.weddings.find({ take: 1 }))[0]; return this.weddings.save(this.weddings.create({ ...(current ?? {}), ...dto })); }
  createEvent(dto: EventDto) { return this.events.save(this.events.create(dto)); }
  async updateEvent(id: string, dto: EventDto) { return this.update(this.events, id, dto); }
  deleteEvent(id: string) { return this.events.delete(id); }
  createFamily(dto: FamilyDto) { return this.family.save(this.family.create(dto)); }
  async updateFamily(id: string, dto: FamilyDto) { return this.update(this.family, id, dto); }
  deleteFamily(id: string) { return this.family.delete(id); }
  createGallery(dto: GalleryDto) { return this.gallery.save(this.gallery.create({ ...dto, status: ModerationStatus.Approved })); }
  async updateGallery(id: string, dto: GalleryDto) { return this.update(this.gallery, id, dto); }
  deleteGallery(id: string) { return this.gallery.delete(id); }
  createFaq(dto: FaqDto) { return this.faqs.save(this.faqs.create({ ...dto, active: true })); }
  async updateFaq(id: string, dto: FaqDto) { return this.update(this.faqs, id, dto); }
  deleteFaq(id: string) { return this.faqs.delete(id); }
  createCarousel(dto: CarouselDto) { return this.carousel.save(this.carousel.create({ ...dto, active: true })); }
  async updateCarousel(id: string, dto: CarouselDto) { return this.update(this.carousel, id, dto); }
  deleteCarousel(id: string) { return this.carousel.delete(id); }

  private async update<T extends { id: string }>(repo: Repository<T>, id: string, dto: Partial<T>) {
    const item = await repo.findOne({ where: { id } as never });
    if (!item) throw new NotFoundException('Content item not found');
    return repo.save(Object.assign(item, dto));
  }
}
