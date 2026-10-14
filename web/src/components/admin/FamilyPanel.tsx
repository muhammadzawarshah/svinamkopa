'use client';

import { Users } from 'lucide-react';
import type { FormValues } from '@/lib/admin-api';
import type { Item } from '@/lib/types';
import { PanelTitle } from './PanelTitle';
import { FamilyForm } from './FamilyForm';
import { FamilyRow } from './FamilyRow';
import { useDragReorder } from './useDragReorder';

/** Couple & family members: add with photos + styled description, edit any
 *  field, drag to reorder, and show/hide each member's relationship tag. */
export function FamilyPanel({ family, onUpload, onCreate, onUpdate, onDelete, onReorder }: {
  family: Item[];
  onUpload: (file: File) => Promise<{ url: string }>;
  onCreate: (values: FormValues) => Promise<boolean>;
  onUpdate: (id: string, values: FormValues) => Promise<boolean>;
  onDelete: (id: string) => void;
  onReorder: (ids: string[]) => void;
}) {
  const { order, rowProps } = useDragReorder(family, onReorder);
  return (
    <section className="admin-panel" id="family">
      <PanelTitle
        eyebrow="Manage content"
        title="Family members & photos"
        description="The Family section of your website. Members are grouped by the side you choose — the couple, the bride's family, the groom's — and a guest can tap anyone to browse their photos."
        icon={Users}
      />
      <p className="panel-note">
        Add each member with one or more photos (guests browse them like a gallery). Choose a{' '}
        <strong>side</strong> (Groom&apos;s / Bride&apos;s / Couple), and drag rows to reorder.
      </p>
      <FamilyForm mode="create" onUpload={onUpload} onSubmit={onCreate} />
      <div className="content-records">
        {order.map((item, index) => (
          <FamilyRow
            key={String(item.id)}
            item={item}
            position={index + 1}
            rowProps={rowProps(index)}
            onUpdate={onUpdate}
            onDelete={onDelete}
            onUpload={onUpload}
          />
        ))}
      </div>
    </section>
  );
}
