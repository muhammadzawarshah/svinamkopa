'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, ChevronDown, List } from 'lucide-react';

export function PolicyContents({
  sections,
  relatedHref,
  relatedTitle,
}: {
  sections: Array<{ id: string; title: string }>;
  relatedHref: string;
  relatedTitle: string;
}) {
  const [open, setOpen] = useState(false);
  const [activeId, setActiveId] = useState('');

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const marker = (document.querySelector('.policy-header')?.getBoundingClientRect().bottom ?? 0) + 70;
      let current = '';
      for (const item of sections) {
        const node = document.getElementById(item.id);
        if (node && node.getBoundingClientRect().top <= marker) current = item.id;
      }
      setActiveId(current);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    window.addEventListener('hashchange', schedule);
    schedule();
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('hashchange', schedule);
    };
  }, [sections]);

  return (
    <aside className="policy-contents" aria-label="Document navigation">
      <p className="policy-contents-title">IN THIS DOCUMENT</p>
      <button type="button" className="policy-contents-toggle" aria-expanded={open} aria-controls="policy-contents-links" onClick={() => setOpen(!open)}>
        <List aria-hidden="true" /><span>On this page</span><small>{sections.length} sections</small><ChevronDown aria-hidden="true" />
      </button>
      <nav id="policy-contents-links" className="policy-contents-links" aria-label="On this page" data-open={open}>
        {sections.map((section, index) => (
          <a key={section.id} href={`#${section.id}`} aria-current={activeId === section.id ? 'location' : undefined} onClick={() => setOpen(false)}>
            <span aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
            <span>{section.title.replace(/^\d+\.\s*/, '')}</span>
          </a>
        ))}
      </nav>
      <Link className="policy-related" href={relatedHref}>
        <span>ALSO READ</span><strong>{relatedTitle}</strong><ArrowUpRight aria-hidden="true" />
      </Link>
    </aside>
  );
}
