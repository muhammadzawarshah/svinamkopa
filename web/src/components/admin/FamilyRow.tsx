'use client';

import { useState } from 'react';
import { Edit2, GripVertical, Trash2 } from 'lucide-react';
import { resolveMedia } from '@/lib/config';
import { plainText } from '@/components/FormattedText';
import type { FormValues } from '@/lib/admin-api';
import type { Item } from '@/lib/types';
import { FamilyForm } from './FamilyForm';
import type { RowProps } from './useDragReorder';

/** One family member: read view (photo, name, relation) that flips to the full
 *  edit form, with a position badge and drag handle for reordering. */
export function FamilyRow({ item, position, rowProps, onUpdate, onDelete, onUpload }: {
  item: Item;
  position: number;
  rowProps: RowProps;
  onUpdate: (id: string, values: FormValues) => Promise<boolean>;
  onUpload: (file: File) => Promise<{ url: string }>;
  onDelete: (id: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const id = String(item.id);

  if (editing) {
    return (
      <div className="family-edit">
        <FamilyForm
          mode="edit"
          initial={item}
          onUpload={onUpload}
          onSubmit={(values) => onUpdate(id, values)}
          onDone={() => setEditing(false)}
        />
      </div>
    );
  }

  const relation = String(item.relation ?? '');
  const side = String(item.side ?? '');
  const description = plainText(String(item.description ?? ''));
  const subtitle = [relation, side, description, String(item.showRelation) === 'false' ? 'tag hidden' : '']
    .filter(Boolean).join(' · ');

  return (
    <article className="reorderable" {...rowProps}>
      <span className="record-pos" title="Drag to change the order shown on the site">
        <GripVertical size={15} />{position}
      </span>
      {item.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="carousel-thumb" src={resolveMedia(String(item.imageUrl))} alt={String(item.name)} />
      ) : null}
      <div>
        <strong>{String(item.name)}</strong>
        {subtitle && <span>{subtitle}</span>}
      </div>
      <div className="record-actions">
        <button className="btn-edit" onClick={() => setEditing(true)}><Edit2 size={14} />Edit</button>
        <button className="btn-record-delete" aria-label="Delete" onClick={() => onDelete(id)}><Trash2 size={16} /></button>
      </div>
    </article>
  );
}
