import { CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

@Entity('visitor_previews')
export class VisitorPreviewEntity {
  @PrimaryColumn({ length: 64 })
  ipHash!: string;

  @CreateDateColumn()
  firstSeenAt!: Date;
}
