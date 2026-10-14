'use client';

import { Fragment, useEffect, useState } from 'react';
import { Bus, Heart, X } from 'lucide-react';

// ─── Transport details — edit this to change the popup text ───────────────────
// Use {date} inside `message` wherever the highlighted date should appear.
const TRANSPORT = {
  buttonLabel: 'Transport',
  title: 'Transport from Riga',
  date: '17/07',
  message: 'On {date}, there will be transport from Riga to the wedding place. Details will follow.',
};
// ─────────────────────────────────────────────────────────────────────────────

/** Renders a line, replacing every `{date}` with a gold highlighted span. */
function withDate(text: string, date: string) {
  return text.split('{date}').map((part, index, parts) => (
    <Fragment key={index}>
      {part}
      {index < parts.length - 1 && <span className="transport-date">{date}</span>}
    </Fragment>
  ));
}

/** Hero pill button that opens a popup with the transport information. */
export function TransportButton() {
  const [open, setOpen] = useState(false);

  // Close on Escape while the popup is open.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <button type="button" className="hero-pill" onClick={() => setOpen(true)}>
        <Bus size={17} />{TRANSPORT.buttonLabel}
      </button>

      {open && (
        <div
          className="transport-modal"
          role="dialog"
          aria-modal="true"
          aria-label={TRANSPORT.title}
          onClick={() => setOpen(false)}
        >
          <div className="transport-card" onClick={(event) => event.stopPropagation()}>
            <button className="transport-close" aria-label="Close" onClick={() => setOpen(false)}>
              <X size={18} />
            </button>
            <div className="transport-head">
              <Bus size={24} />
              <h3>{TRANSPORT.title}</h3>
              <Bus size={24} />
            </div>
            <p className="transport-message">{withDate(TRANSPORT.message, TRANSPORT.date)}</p>
            <Heart size={16} className="transport-heart" />
          </div>
        </div>
      )}
    </>
  );
}
