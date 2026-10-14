import { Column, CreateDateColumn, Entity, Index, PrimaryColumn } from 'typeorm';

@Entity('visitor_previews')
export class VisitorPreviewEntity {
  @PrimaryColumn({ length: 64 })
  ipHash!: string;

  /**
   * Workspace this visitor belongs to. Part of the identity of a row: the same
   * person visiting two different weddings is two visitors.
   */
  @Index()
  @Column({ type: 'uuid', nullable: true })
  tenantId?: string | null;

  /**
   * Name the visitor gave at the access gate. Captured once per IP: on the
   * first visit we ask for it alongside the code; on later visits from the same
   * IP the gate only asks for the code and reuses this name.
   */
  @Column({ nullable: true })
  name?: string;

  @CreateDateColumn()
  firstSeenAt!: Date;
}
