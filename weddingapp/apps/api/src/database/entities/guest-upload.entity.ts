import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { ModerationStatus } from '../../common/enums';

@Entity('guest_uploads')
export class GuestUploadEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column() guestName!: string;
  @Column({ type: 'text' }) caption!: string;
  @Column() fileName!: string;
  @Column({ nullable: true }) fileUrl?: string;
  @Column({ default: 'photo' }) mediaType!: string;
  @Column({ type: 'bigint', default: 0 }) fileSizeBytes!: number;
  @Column({ type: 'enum', enum: ModerationStatus, default: ModerationStatus.Pending }) status!: ModerationStatus;
  @Column({ nullable: true }) moderatedBy?: string;
  @CreateDateColumn() createdAt!: Date;
  @UpdateDateColumn() updatedAt!: Date;
}
