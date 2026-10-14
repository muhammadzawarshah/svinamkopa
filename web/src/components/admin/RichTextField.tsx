'use client';

import { useRef, useState } from 'react';
import { Bold, Heading, Italic, Link2, List } from 'lucide-react';
import { FormattedText } from '@/components/FormattedText';

/**
 * Friendly formatting editor for descriptions. Non-technical admins click the
 * toolbar to add a heading, bold, italic, or bullets, press Enter for new lines,
 * and see a live preview of exactly how it will look on the website. The value
 * is a simple, safe text format (see FormattedText) stored in a normal textarea
 * so it submits with the form like any other field.
 */
export function RichTextField({ name, defaultValue = '', placeholder, rows = 4 }: {
  name: string;
  defaultValue?: string;
  placeholder?: string;
  rows?: number;
}) {
  const [value, setValue] = useState(defaultValue);
  const ref = useRef<HTMLTextAreaElement>(null);

  /** Wraps the current selection with markers (e.g. **bold**). */
  function wrap(marker: string) {
    const el = ref.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = value.slice(start, end) || 'text';
    const next = value.slice(0, start) + marker + selected + marker + value.slice(end);
    setValue(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + marker.length, start + marker.length + selected.length);
    });
  }

  /** Inserts a [text](url) link, asking for the address the guest should open. */
  function insertLink() {
    const el = ref.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = value.slice(start, end);
    const url = window.prompt('Link address (e.g. https://example.com)', 'https://');
    if (!url || url.trim() === '' || url.trim() === 'https://') return;
    const label = selected || window.prompt('Text to show for the link', url) || url;
    const snippet = `[${label}](${url.trim()})`;
    const next = value.slice(0, start) + snippet + value.slice(end);
    setValue(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + snippet.length, start + snippet.length);
    });
  }

  /** Adds a prefix (e.g. "## " or "- ") to the start of the current line. */
  function prefixLine(prefix: string) {
    const el = ref.current;
    if (!el) return;
    const lineStart = value.lastIndexOf('\n', el.selectionStart - 1) + 1;
    const next = value.slice(0, lineStart) + prefix + value.slice(lineStart);
    setValue(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(el.selectionStart + prefix.length, el.selectionStart + prefix.length);
    });
  }

  return (
    <div className="rich-field">
      <div className="rich-toolbar">
        <button type="button" onClick={() => prefixLine('## ')} title="Heading">
          <Heading size={15} /><span>Heading</span>
        </button>
        <button type="button" onClick={() => wrap('**')} title="Bold"><Bold size={15} /></button>
        <button type="button" onClick={() => wrap('*')} title="Italic"><Italic size={15} /></button>
        <button type="button" onClick={insertLink} title="Add a link">
          <Link2 size={15} /><span>Link</span>
        </button>
        <button type="button" onClick={() => prefixLine('- ')} title="Bullet point">
          <List size={15} /><span>Bullet</span>
        </button>
        <span className="rich-hint">Press Enter for a new line</span>
      </div>
      <textarea
        ref={ref}
        name={name}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder={placeholder}
        rows={rows}
      />
      {value.trim() && (
        <div className="rich-preview">
          <span className="rich-preview-label">Live preview</span>
          <FormattedText text={value} className="rich-preview-body" />
        </div>
      )}
    </div>
  );
}
