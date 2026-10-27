import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('team_tasks')
@Index('team_tasks_retry_idx', ['organizerId', 'clientTaskId'], { unique: true })
@Index('team_tasks_member_idx', ['organizationId', 'organizerId', 'assigneeId', 'createdAt', 'id'])
export class TeamTaskEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'uuid' }) organizationId!: string;
  @Column({ type: 'uuid' }) organizerId!: string;
  @Column({ type: 'uuid' }) assigneeId!: string;
  @Column({ type: 'uuid' }) clientTaskId!: string;
  @Column({ type: 'uuid', nullable: true }) tenantId!: string | null;
  @Column({ type: 'text', nullable: true }) weddingName!: string | null;
  @Column({ type: 'text' }) title!: string;
  @Column({ type: 'timestamptz', nullable: true }) dueAt!: Date | null;
  @Column({ type: 'timestamptz', nullable: true }) overdueNotifiedAt!: Date | null;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt!: Date;
  @Column({ type: 'timestamptz', nullable: true }) completedAt!: Date | null;
}
