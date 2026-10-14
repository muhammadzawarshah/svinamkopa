'use client';

import { FormEvent } from 'react';
import { MessageCircleQuestion, Trash2 } from 'lucide-react';
import type { Item } from '@/lib/types';
import { PanelTitle } from './PanelTitle';

/** Keyword → answer pairs the AI assistant uses to reply to guests. */
export function FaqsPanel({ faqs, onCreate, onDelete }: {
  faqs: Item[];
  onCreate: (event: FormEvent<HTMLFormElement>) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <section className="admin-panel" id="faqs">
      <PanelTitle eyebrow="Manage content" title="🤖 AI assistant FAQs" />
      <form className="editor-form" onSubmit={onCreate}>
        <input name="keyword" placeholder="Keyword e.g. parking, dress code" required />
        <input className="wide" name="answer" placeholder="Assistant ka jawab" required />
        <button className="primary-button"><MessageCircleQuestion size={17} />Add FAQ</button>
      </form>
      <div className="content-records">
        {faqs.map((item) => (
          <article key={String(item.id)}>
            <div>
              <strong>{String(item.keyword)}</strong>
              <span>{String(item.answer)}</span>
            </div>
            <button aria-label="Delete" onClick={() => onDelete(String(item.id))}><Trash2 size={17} /></button>
          </article>
        ))}
      </div>
    </section>
  );
}
