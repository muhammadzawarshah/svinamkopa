'use client';

import { FormEvent, ReactNode, useState } from 'react';
import { Edit2, GripVertical, Save, Trash2, X } from 'lucide-react';
import { formToValues, type FormValues } from '@/lib/admin-api';
import type { Item } from '@/lib/types';
import { Field } from './Field';
import { RichTextField } from './RichTextField';
import type { RowProps } from './useDragReorder';

export type EditField = {
  name: string;
  label: string;
  hint?: string;
  type?: 'text' | 'number' | 'textarea' | 'select' | 'rich';
  options?: { value: string; label: string }[];
  wide?: boolean;
  placeholder?: string;
};

/**
 * A content record that flips between a read view (title + subtitle + edit/delete)
 * and an inline edit form built from a field schema. Shared by the admin panels
 * so every section supports editing, not just create/delete.
 */
export function EditableRecord({ item, fields, title, subtitle, leading, position, rowProps, onSave, onDelete, children }: {
  item: Item;
  fields: EditField[];
  title: ReactNode;
  subtitle?: ReactNode;
  leading?: ReactNode;
  position?: number;
  rowProps?: RowProps;
  onSave: (id: string, values: FormValues) => void;
  onDelete: (id: string) => void;
  children?: ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const id = String(item.id);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSave(id, formToValues(event.currentTarget));
    setEditing(false);
  }

  if (editing) {
    return (
      <form className="editor-form inline-edit" onSubmit={submit}>
        {fields.map((field) => {
          const raw = item[field.name];
          const value = raw == null ? '' : String(raw);
          const control = field.type === 'rich' ? (
            <RichTextField name={field.name} defaultValue={value} placeholder={field.placeholder} />
          ) : field.type === 'textarea' ? (
            <textarea name={field.name} defaultValue={value} rows={3} placeholder={field.placeholder} />
          ) : field.type === 'select' ? (
            <select name={field.name} defaultValue={value}>
              {field.options?.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          ) : (
            <input name={field.name} type={field.type === 'number' ? 'number' : 'text'} defaultValue={value} placeholder={field.placeholder} />
          );
          return <Field key={field.name} label={field.label} hint={field.hint} wide={field.wide}>{control}</Field>;
        })}
        <div className="edit-actions">
          <button className="primary-button" type="submit"><Save size={15} />Save changes</button>
          <button className="btn-cancel" type="button" onClick={() => setEditing(false)}><X size={15} />Cancel</button>
        </div>
      </form>
    );
  }

  return (
    <article {...rowProps} className={rowProps ? 'reorderable' : undefined}>
      {position != null && (
        <span className="record-pos" title="Drag to change the order shown on the site">
          <GripVertical size={15} />{position}
        </span>
      )}
      {leading}
      <div>
        <strong>{title}</strong>
        {subtitle != null && subtitle !== '' && <span>{subtitle}</span>}
      </div>
      <div className="record-actions">
        {children}
        <button className="btn-edit" onClick={() => setEditing(true)}><Edit2 size={14} />Edit</button>
        <button className="btn-record-delete" aria-label="Delete" onClick={() => onDelete(id)}><Trash2 size={16} /></button>
      </div>
    </article>
  );
}
