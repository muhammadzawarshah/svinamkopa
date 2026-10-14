'use client';

import { FormEvent, useState } from 'react';
import { Save, UserPlus, X } from 'lucide-react';
import { FAMILY_SIDES } from '@/lib/family';
import { formToValues, type FormValues } from '@/lib/admin-api';
import type { Item } from '@/lib/types';
import { Field } from './Field';
import { RichTextField } from './RichTextField';
import { ImageListField } from './ImageListField';
import { FormFlash, useFlash } from './FormFlash';

/** Reads a member's stored photos (simple-array can arrive as string[] or CSV). */
function initialImages(initial?: Item): string[] {
  const imgs = initial?.images;
  if (Array.isArray(imgs)) return imgs.map(String).filter(Boolean);
  if (typeof imgs === 'string' && imgs) return imgs.split(',').filter(Boolean);
  if (initial?.imageUrl) return [String(initial.imageUrl)];
  return [];
}

/** Full family-member form used for both adding and editing. Handles multiple
 *  photos, a styled description, and the show/hide relationship-tag toggle. */
export function FamilyForm({ mode, initial, onSubmit, onUpload, onDone }: {
  mode: 'create' | 'edit';
  initial?: Item;
  onSubmit: (values: FormValues) => Promise<boolean>;
  onUpload: (file: File) => Promise<{ url: string }>;
  onDone?: () => void;
}) {
  const [images, setImages] = useState<string[]>(initialImages(initial));
  const [showRelation, setShowRelation] = useState<boolean>(initial ? String(initial.showRelation) !== 'false' : true);
  const { flashing, flash } = useFlash();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values: FormValues = {
      ...formToValues(form), // name, relation, side, description, sortOrder
      images,
      imageUrl: images[0] ?? '',
      showRelation,
    };
    if (!(await onSubmit(values))) return;
    if (mode === 'create') {
      form.reset();
      setImages([]);
      setShowRelation(true);
      flash();
    } else {
      onDone?.();
    }
  }

  if (flashing) return <FormFlash message="Family member added" />;

  return (
    <form className="editor-form" onSubmit={submit}>
      <Field label="Full name" hint="Member's name as guests should see it.">
        <input name="name" defaultValue={initial ? String(initial.name ?? '') : ''} placeholder="e.g. John Smith" required />
      </Field>
      <Field label="Relation" hint="e.g. Father, Sister, Uncle.">
        <input name="relation" defaultValue={initial ? String(initial.relation ?? '') : ''} placeholder="e.g. Father" />
      </Field>
      <Field label="Family side" hint="Groom's, Bride's, or Couple — sets which section they appear in.">
        <select name="side" defaultValue={initial ? String(initial.side ?? '') : ''} required>
          <option value="" disabled>Select family side…</option>
          {FAMILY_SIDES.map((side) => <option key={side} value={side}>{side}</option>)}
        </select>
      </Field>
      <Field label="Relationship tag" hint="Show or hide the small relation label (e.g. hide it for the couple).">
        <select value={showRelation ? 'true' : 'false'} onChange={(event) => setShowRelation(event.target.value === 'true')}>
          <option value="true">Show tag</option>
          <option value="false">Hide tag</option>
        </select>
      </Field>

      {/* Plain div (not a <label>) so the inner upload control isn't nested in one. */}
      <div className="field wide">
        <span className="field-label">Photos</span>
        <span className="field-hint">Shown on this person&apos;s card in the Family section of your website. The first photo is the cover guests see; they can tap it to browse the rest.</span>
        <ImageListField value={images} onChange={setImages} onUpload={onUpload} />
      </div>

      <Field label="Description (optional)" hint="Shown beside the photos when a guest opens them — style it with the toolbar." wide>
        <RichTextField name="description" defaultValue={initial ? String(initial.description ?? '') : ''} placeholder="e.g. Emma's grandmother, the heart of every family gathering." rows={3} />
      </Field>
      <Field label="Display order" hint="Lower numbers show first.">
        <input name="sortOrder" type="number" defaultValue={initial ? Number(initial.sortOrder ?? 0) : 0} placeholder="0" />
      </Field>

      <div className="edit-actions">
        <button className="primary-button" type="submit">
          {mode === 'edit' ? <><Save size={15} />Save changes</> : <><UserPlus size={16} />Add member</>}
        </button>
        {mode === 'edit' && <button className="btn-cancel" type="button" onClick={onDone}><X size={15} />Cancel</button>}
      </div>
    </form>
  );
}
