'use client';

import { UserCheck } from 'lucide-react';
import type { Visitor } from '@/lib/types';
import { PanelTitle } from './PanelTitle';

/** Human-readable timestamp, e.g. "12 Jul 2026, 14:30". */
function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

/**
 * Read-only list of everyone who entered their name at the invitation gate.
 * Names are captured once per network (IP), newest first. Super-admin only.
 */
export function VisitorsPanel({ visitors }: { visitors: Visitor[] }) {
  return (
    <section className="admin-panel" id="visitors">
      <PanelTitle eyebrow="Access log" title={`Guest logins (${visitors.length})`} icon={UserCheck} />
      <p className="panel-hint">
        Everyone who entered their name at the invitation gate, newest first. Each name is captured
        once per network (IP address); the same network is only asked again if its saved entry is cleared.
      </p>
      {visitors.length === 0 ? (
        <p className="admin-empty">No one has entered their name yet.</p>
      ) : (
        <div className="visitor-list">
          <div className="visitor-row visitor-head">
            <span>#</span><span>Name</span><span>First seen</span>
          </div>
          {visitors.map((visitor, index) => (
            <div className="visitor-row" key={`${visitor.name}-${index}`}>
              <span>{index + 1}</span>
              <strong>{visitor.name}</strong>
              <span>{formatWhen(visitor.firstSeenAt)}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
