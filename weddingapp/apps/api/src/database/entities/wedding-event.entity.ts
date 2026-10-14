import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('events')
export class WeddingEventEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column() title!: string;
  @Column() eventDate!: string;
  @Column() eventTime!: string;
  @Column() venue!: string;
  @Column({ type: 'text', default: '' }) description!: string;
  @Column({ default: 0 }) sortOrder!: number;
  @Column({ nullable: true }) streamUrl?: string;
  @Column({ nullable: true }) recordingUrl?: string;
  @Column({ default: false }) isLive!: boolean;
}
