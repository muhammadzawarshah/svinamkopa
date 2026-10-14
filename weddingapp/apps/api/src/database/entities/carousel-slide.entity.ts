import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

/// Home hero carousel slide, managed by organizers from the admin dashboard.
@Entity('carousel_slides')
export class CarouselSlideEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column() imageUrl!: string;
  @Column({ type: 'text', default: '' }) caption!: string;
  @Column({ default: 0 }) sortOrder!: number;
  @Column({ default: true }) active!: boolean;
  @CreateDateColumn() createdAt!: Date;
}
