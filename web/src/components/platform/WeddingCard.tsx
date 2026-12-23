'use client';

import Link from 'next/link';
import { formatDate } from '@/lib/format-date';
import type { Wedding } from '@/lib/platform-api';

/** Short, plain-English state of a wedding's package. */
export function planSummary(plan: Wedding['plan']): { label: string; tone: string } {
  if (!plan) return { label: 'No package', tone: 'pf-tag-bad' };
  if (plan.status === 'expired') return { label: 'Expired', tone: 'pf-tag-bad' };
  if (plan.isTrial) {
    const days = plan.expiresAt
      ? Math.max(0, Math.ceil((new Date(plan.expiresAt).getTime() - Date.now()) / 86_400_000))
      : 0;
    return { label: `Trial · ${days}d left`, tone: 'pf-tag-accent' };
  }
  if (plan.status === 'cancelled') return { label: 'Cancelled', tone: '' };
  if (plan.status === 'pending') return { label: 'Awaiting payment', tone: '' };
  return { label: `${plan.key} · ${plan.billingCycle}`, tone: 'pf-tag-good' };
}

/**
 * One client's wedding in the organiser's list. Links carry `?tenant=` so the
 * organiser opens that workspace's content without a separate deployment.
 */
export function WeddingCard({ wedding }: { wedding: Wedding }) {
  const plan = planSummary(wedding.plan);
  const site = (path: string) => `${path}?tenant=${encodeURIComponent(wedding.slug)}`;

  return (
    <article className={`pf-card${wedding.status === 'suspended' ? ' pf-card-muted' : ''}`}>
      <div className="pf-spread">
        <div>
          <h3 className="pf-card-title" style={{ fontSize: 18 }}>{wedding.name}</h3>
          <p className="pf-card-sub" style={{ marginBottom: 0 }}>
            {wedding.weddingDate ? formatDate(wedding.weddingDate) : 'Date not set yet'}
          </p>
        </div>
        <span className={`pf-tag ${plan.tone}`}>{plan.label}</span>
      </div>

      <dl className="pf-meta">
        <div>
          <dt>Guest code</dt>
          <dd><span className="pf-code">{wedding.guestCode ?? '––––'}</span></dd>
        </div>
        <div>
          <dt>Client</dt>
          <dd>
            {wedding.client
              ? `${wedding.client.email} · ${wedding.client.access}`
              : wedding.clientEmail
                ? 'Not invited yet'
                : 'No client yet'}
          </dd>
        </div>
      </dl>

      <div className="pf-row" style={{ marginTop: 14, flexWrap: 'wrap', gap: 8 }}>
        <Link href={`/organizer/weddings/${wedding.id}`} className="pf-btn pf-btn-sm pf-btn-primary">
          Manage
        </Link>
        <a className="pf-btn pf-btn-sm" href={site('/admin')}>Site setup</a>
        <a className="pf-btn pf-btn-sm" href={site('/website')}>Website</a>
        <a className="pf-btn pf-btn-sm" href={site('/memories')}>Memories</a>
      </div>
      {wedding.status === 'suspended' && (
        <p className="pf-hint" style={{ marginTop: 10 }}>Archived — the site is offline. Everything is kept.</p>
      )}
    </article>
  );
}
