import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { UserRole } from '../../common/enums';

@Entity('access_codes')
export class AccessCodeEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ unique: true, length: 64 }) label!: string;
  @Column({ unique: true, length: 4 }) code!: string;
  @Column({ type: 'enum', enum: UserRole, default: UserRole.Guest }) role!: UserRole;
  @Column({ default: true }) active!: boolean;
  @CreateDateColumn() createdAt!: Date;
  @UpdateDateColumn() updatedAt!: Date;
}
