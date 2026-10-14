'use client';

import { FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import { FAMILY_SIDES } from '@/lib/family';
import type { FormValues } from '@/lib/admin-api';
import type { Item } from '@/lib/types';
import { PanelTitle } from './PanelTitle';
import { MediaForm } from './MediaForm';

/** Couple & family members, grouped on the public site by their "side". */
export function FamilyPanel({ family, onUpload, onCreate, onUpdate, onDelete }: {
  family: Item[];
  onUpload: (file: File) => Promise<{ url: string }>;
  onCreate: (event: FormEvent<HTMLFormElement>) => void;
  onUpdate: (id: string, values: FormValues) => void;
  onDelete: (id: string) => void;
}) {
  // Sends the whole member back with a new side (the API needs all fields).
  function changeSide(item: Item, side: string) {
    onUpdate(String(item.id), {
      name: String(item.name ?? ''),
      relation: String(item.relation ?? ''),
      side,
      imageUrl: String(item.imageUrl ?? ''),
      sortOrder: Number(item.sortOrder ?? 0),
    });
  }

  return (
    <section className="admin-panel" id="family">
      <PanelTitle eyebrow="Manage content" title="👨‍👩‍👧 Family members & photos" />
      <p className="panel-note">
        Har member ke liye <strong>side</strong> chunein (Groom&apos;s / Bride&apos;s / Couple) — website par isi se do alag sections bante hain.
      </p>
      <MediaForm type="family" onUpload={onUpload} onSubmit={onCreate} />
      <div className="content-records">
        {family.map((item) => {
          const side = String(item.side ?? '');
          const known = (FAMILY_SIDES as readonly string[]).includes(side);
          return (
            <article key={String(item.id)}>
              <div>
                <strong>{String(item.name)}</strong>
                <span>{String(item.relation)}</span>
              </div>
              <div className="family-row-actions">
                <select
                  className="family-side-select"
                  value={known ? side : ''}
                  onChange={(event) => changeSide(item, event.target.value)}
                >
                  {!known && <option value="" disabled>{side || 'Set side…'}</option>}
                  {FAMILY_SIDES.map((option) => <option key={option} value={option}>{option}</option>)}
                </select>
                <button aria-label="Delete" onClick={() => onDelete(String(item.id))}><Trash2 size={17} /></button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
