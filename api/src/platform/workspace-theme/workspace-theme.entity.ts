import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';
import type { PageDesign } from '../customization/customization.types';
export type WorkspaceColors = { background: string; surface: string; sidebar: string; header: string; accent: string };
/** Personal preferences: never stored on a wedding or organization. */
@Entity('platform_workspace_themes')
export class WorkspaceThemeEntity {
  @PrimaryColumn({ type: 'uuid' }) userId!: string;
  @Column({ type: 'jsonb', nullable: true }) colors!: WorkspaceColors | null;
  @Column({ type: 'jsonb', nullable: true }) design?: PageDesign | null;
  @UpdateDateColumn({ type: 'timestamptz' }) updatedAt!: Date;
}
