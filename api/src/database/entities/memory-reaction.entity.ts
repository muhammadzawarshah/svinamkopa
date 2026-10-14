import { CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

/**
 * One emoji reaction a guest left on a memory. Identified per device by a
 * random `reactorId` stored in the browser, so a device can toggle its own
 * reactions without accounts. Composite key keeps each (memory, emoji, device)
 * unique, so counts stay honest.
 */
@Entity('memory_reactions')
export class MemoryReactionEntity {
  @PrimaryColumn()
  uploadId!: string;

  @PrimaryColumn({ length: 16 })
  emoji!: string;

  @PrimaryColumn({ length: 64 })
  reactorId!: string;

  @CreateDateColumn()
  createdAt!: Date;
}
