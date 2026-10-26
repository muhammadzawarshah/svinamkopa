import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('team_messages')
@Index('team_messages_retry_idx', ['senderId', 'clientMessageId'], { unique: true })
@Index('team_messages_thread_idx', ['organizationId', 'senderId', 'recipientId', 'createdAt', 'id'])
@Index('team_messages_unread_idx', ['organizationId', 'recipientId', 'readAt'])
export class TeamMessageEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'uuid' }) organizationId!: string;
  @Column({ type: 'uuid' }) senderId!: string;
  @Column({ type: 'uuid' }) recipientId!: string;
  @Column({ type: 'uuid' }) clientMessageId!: string;
  @Column({ type: 'text' }) body!: string;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt!: Date;
  @Column({ type: 'timestamptz', nullable: true }) readAt!: Date | null;
}
