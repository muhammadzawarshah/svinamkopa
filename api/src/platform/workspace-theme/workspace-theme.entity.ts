import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';
export type WorkspaceColors = { background: string; surface: string; sidebar: string; header: string; accent: string };
/** Personal preferences: never stored on a wedding or organization. */
@Entity('platform_workspace_themes')
export class WorkspaceThemeEntity {
  @PrimaryColumn({ type: 'uuid' }) userId!: string;
  @Column({ type: 'jsonb' }) colors!: WorkspaceColors;
  @UpdateDateColumn({ type: 'timestamptz' }) updatedAt!: Date;
}
