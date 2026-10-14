import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity('support_questions')
export class SupportQuestionEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ default: 'Guest' }) askedBy!: string;
  @Column({ type: 'text' }) question!: string;
  @Column({ type: 'text', nullable: true }) answer?: string;
  @Column({ nullable: true }) answeredBy?: string;
  @CreateDateColumn() createdAt!: Date;
  @UpdateDateColumn() updatedAt!: Date;
}

@Entity('faq_entries')
export class FaqEntryEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ unique: true }) keyword!: string;
  @Column({ type: 'text' }) answer!: string;
  @Column({ default: true }) active!: boolean;
}
