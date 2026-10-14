import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('wedding_config')
export class WeddingConfigEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ default: 'Aija' }) brideName!: string;
  @Column({ default: 'Abhi' }) groomName!: string;
  @Column({ nullable: true }) weddingDate?: string;
  @Column({ nullable: true }) venueName?: string;
  @Column({ nullable: true }) venueAddress?: string;
  @Column({ nullable: true }) mapUrl?: string;
  @Column({ nullable: true }) streamUrl?: string;
  @Column({ nullable: true }) liveTitle?: string;
  @Column({ default: false }) liveIsActive!: boolean;
  @Column({ nullable: true }) giftUrl?: string;
  @Column({ default: 'Passport Invitation' }) themeName!: string;
}
