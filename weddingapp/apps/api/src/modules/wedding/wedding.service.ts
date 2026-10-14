import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ModerationStatus } from '../../common/enums';
import { FamilyMemberEntity, GalleryItemEntity, WeddingConfigEntity, WeddingEventEntity } from '../../database/entities';
@Injectable()
export class WeddingService {
  constructor(
    @InjectRepository(WeddingConfigEntity) private readonly configRepo: Repository<WeddingConfigEntity>,
    @InjectRepository(WeddingEventEntity) private readonly eventsRepo: Repository<WeddingEventEntity>,
    @InjectRepository(FamilyMemberEntity) private readonly familyRepo: Repository<FamilyMemberEntity>,
    @InjectRepository(GalleryItemEntity) private readonly galleryRepo: Repository<GalleryItemEntity>,
  ) {}
  async overview() {
    const rows = await this.configRepo.find({ take: 1 }).catch(() => []);
    return rows[0] ?? { brideName: 'Aija', groomName: 'Abhi', weddingDate: 'Coming soon', venueName: 'Grand Wedding Hall', venueAddress: 'Main Boulevard, Wedding District', mapUrl: 'https://maps.google.com', streamUrl: 'https://example.com/live-stream', giftUrl: 'https://paypal.me/aijaabhiwedding', themeName: 'Passport Invitation' };
  }
  async events() {
    const rows = await this.eventsRepo.find({ order: { sortOrder: 'ASC' } }).catch(() => []);
    return rows.length ? rows : [
      { id: 'welcome', title: 'Welcome Dinner', eventDate: 'Day 1', eventTime: '7:30 PM', venue: 'Main Hall', description: 'A warm arrival evening for family and close friends.' },
      { id: 'nikkah', title: 'Nikkah Ceremony', eventDate: 'Day 2', eventTime: '4:00 PM', venue: 'Garden Pavilion', description: 'The main ceremony with live stream access for remote guests.' },
      { id: 'reception', title: 'Reception', eventDate: 'Day 2', eventTime: '8:00 PM', venue: 'Grand Ballroom', description: 'Dinner, speeches, family photos, and celebration.' },
    ];
  }
  async family() {
    const rows = await this.familyRepo.find({ order: { sortOrder: 'ASC' } }).catch(() => []);
    return rows.length ? rows : [
      { id: 'aija', name: 'Aija', relation: 'Bride', side: 'Couple', imageUrl: '/images/couple_login.jpg' },
      { id: 'abhi', name: 'Abhi', relation: 'Groom', side: 'Couple', imageUrl: '/images/couple_login.jpg' },
      { id: 'bride-parents', name: 'Bride Parents', relation: 'Mom & Dad', side: 'Aija Family', imageUrl: '/images/passport_invitation.jpeg' },
      { id: 'groom-parents', name: 'Groom Parents', relation: 'Mom & Dad', side: 'Abhi Family', imageUrl: '/images/passport_invitation.jpeg' },
    ];
  }
  async gallery() {
    const rows = await this.galleryRepo.find({ where: { status: ModerationStatus.Approved }, order: { createdAt: 'DESC' } }).catch(() => []);
    return rows.length ? rows : [
      { id: 'passport', title: 'Passport Invitation', caption: 'Aija & Abhi wedding identity.', mediaUrl: '/images/passport_invitation.jpeg', mediaType: 'photo' },
      { id: 'itinerary', title: 'Wedding Itinerary', caption: 'The journey begins here.', mediaUrl: '/images/itinerary_slide_1.png', mediaType: 'photo' },
    ];
  }
}
