import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('family_members')
export class FamilyMemberEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column() name!: string;
  @Column() relation!: string;
  @Column() side!: string;
  @Column({ nullable: true }) imageUrl?: string;
  @Column({ default: 0 }) sortOrder!: number;
}
