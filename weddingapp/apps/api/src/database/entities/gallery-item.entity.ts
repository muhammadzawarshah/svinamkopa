import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { ModerationStatus } from '../../common/enums';

@Entity('gallery_items')
export class GalleryItemEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column() title!: string;
  @Column({ type: 'text', default: '' }) caption!: string;
  @Column() mediaUrl!: string;
  @Column({ default: 'photo' }) mediaType!: string;
  @Column({ type: 'enum', enum: ModerationStatus, default: ModerationStatus.Approved }) status!: ModerationStatus;
  @CreateDateColumn() createdAt!: Date;
}
