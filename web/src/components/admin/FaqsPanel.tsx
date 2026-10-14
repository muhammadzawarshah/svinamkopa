'use client';

import { FormEvent } from 'react';
import { Bot, MessageCircleQuestion } from 'lucide-react';
import { formToValues, type FormValues } from '@/lib/admin-api';
import type { Item } from '@/lib/types';
import { plainText } from '@/components/FormattedText';
import { PanelTitle } from './PanelTitle';
import { Field } from './Field';
import { RichTextField } from './RichTextField';
import { FormFlash, useFlash } from './FormFlash';
import { EditableRecord, type EditField } from './EditableRecord';

const FAQ_FIELDS: EditField[] = [
  { name: 'keyword', label: 'Keyword' },
  { name: 'answer', label: 'Answer', type: 'rich', wide: true },
];

/** Keyword → answer pairs the AI assistant uses to reply to guests. */
export function FaqsPanel({ faqs, onCreate, onUpdate, onDelete }: {
  faqs: Item[];
  onCreate: (values: FormValues) => Promise<boolean>;
  onUpdate: (id: string, values: FormValues) => void;
  onDelete: (id: string) => void;
}) {
  const { flashing, flash } = useFlash();

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (await onCreate(formToValues(form))) {
      form.reset();
      flash();
    }
  }

  return (
    <section className="admin-panel" id="faqs">
      <PanelTitle eyebrow="Manage content" title="AI assistant FAQs" icon={Bot} />
      {flashing ? <FormFlash /> : (
      <form className="editor-form" onSubmit={add}>
        <Field label="Keyword" hint="A word guests might ask about — the assistant matches on this.">
          <input name="keyword" placeholder="e.g. parking, dress code" required />
        </Field>
        <Field label="Answer" hint="What the AI assistant should reply when asked. Use the toolbar to add headings, bold, links, or bullets." wide>
          <RichTextField name="answer" placeholder="e.g. Free parking is available next to the venue." rows={3} />
        </Field>
        <button className="primary-button"><MessageCircleQuestion size={17} />Add FAQ</button>
      </form>
      )}
      <div className="content-records">
        {faqs.map((item) => (
          <EditableRecord
            key={String(item.id)}
            item={item}
            fields={FAQ_FIELDS}
            title={String(item.keyword)}
            subtitle={plainText(String(item.answer ?? ''))}
            onSave={onUpdate}
            onDelete={onDelete}
          />
        ))}
      </div>
    </section>
  );
}
