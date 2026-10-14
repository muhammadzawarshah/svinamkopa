'use client';

import { FormEvent } from 'react';
import { NotebookPen, Power, StickyNote } from 'lucide-react';
import type { AiNote, Item } from '@/lib/types';
import { formToValues, type FormValues } from '@/lib/admin-api';
import { plainText } from '@/components/FormattedText';
import { PanelTitle } from './PanelTitle';
import { Field } from './Field';
import { RichTextField } from './RichTextField';
import { FormFlash, useFlash } from './FormFlash';
import { EditableRecord, type EditField } from './EditableRecord';

const NOTE_FIELDS: EditField[] = [
  { name: 'title', label: 'Title (optional)' },
  { name: 'content', label: 'Note for the AI', type: 'rich', wide: true },
];

/**
 * Free-form knowledge admins write for the AI assistant. When a guest's
 * question isn't in the live wedding data or FAQs, the chatbot also reads these
 * notes before forwarding to a human.
 */
export function NotesPanel({ notes, onCreate, onUpdate, onToggleActive, onDelete }: {
  notes: AiNote[];
  onCreate: (values: FormValues) => Promise<boolean>;
  onUpdate: (id: string, values: FormValues) => void;
  onToggleActive: (id: string, active: boolean) => void;
  onDelete: (id: string) => void;
}) {
  const { flashing, flash } = useFlash();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (await onCreate(formToValues(form))) {
      form.reset();
      flash();
    }
  }

  return (
    <section className="admin-panel" id="notes">
      <PanelTitle eyebrow="Manage content" title="AI knowledge notes" icon={StickyNote} />
      <p className="panel-hint">
        Add extra information for the AI to share with guests, such as urgent
        updates, transport, or dress code. If the app, website data, and FAQs do
        not contain the answer, the AI will check these notes as well.
      </p>
      {flashing ? <FormFlash /> : (
      <form className="editor-form" onSubmit={submit}>
        <Field label="Title (optional)" hint="A short label to group this note, e.g. Transport.">
          <input name="title" placeholder="e.g. Transport" />
        </Field>
        <Field label="Note for the AI" hint="The information the assistant can share with guests. Use the toolbar to add headings, bold, links, or bullets." wide>
          <RichTextField name="content" placeholder="e.g. Bus leaves Riga at 9am on 17 July" rows={3} />
        </Field>
        <button className="primary-button"><NotebookPen size={17} />Add note</button>
      </form>
      )}
      <div className="content-records">
        {notes.length === 0 && <p className="admin-empty">No notes yet.</p>}
        {notes.map((note) => (
          <EditableRecord
            key={note.id}
            item={note as unknown as Item}
            fields={NOTE_FIELDS}
            title={`${note.title || 'Note'}${note.active ? '' : ' · disabled'}`}
            subtitle={plainText(note.content)}
            onSave={onUpdate}
            onDelete={onDelete}
          >
            <button
              aria-label={note.active ? 'Disable note' : 'Enable note'}
              title={note.active ? 'Disable' : 'Enable'}
              onClick={() => onToggleActive(note.id, !note.active)}
            >
              <Power size={17} />
            </button>
          </EditableRecord>
        ))}
      </div>
    </section>
  );
}
