'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PlatformShell } from './PlatformShell';
import type { CustomerWorkspace } from './CustomerSidebar';
import { PlanningWorkspace } from './PlanningWorkspace';
import { platformApi } from '@/lib/platform-api';
import { isOrganizer, readPlatformToken } from '@/lib/platform-session';

export function PlanningPage({ tenantId, mode = 'workspace', customer = false }: {
  tenantId?: string;
  mode?: 'workspace' | 'overview' | 'task' | 'calendar' | 'lead';
  customer?: boolean;
}) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [resolved, setResolved] = useState(tenantId);
  const [workspace, setWorkspace] = useState<CustomerWorkspace>();
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    const token = readPlatformToken();
    if (!token) { router.replace('/login'); return; }
    void platformApi.me().then(me => {
      if (!alive || readPlatformToken() !== token) return;
      if (customer) {
        if (!me.tenant) { setError('No wedding is linked to this account yet.'); return; }
        const permissions = me.membership?.permissions ?? null;
        const managedByOrganizer = me.user.role === 'client';
        setWorkspace({
          tenant: me.tenant,
          entitlement: me.entitlement,
          managedByOrganizer,
          canEdit: !managedByOrganizer || permissions === null || permissions.length > 0,
        });
        setResolved(me.tenant.id);
      } else if (!isOrganizer(me.user)) {
        router.replace('/dashboard/planning');
        return;
      }
      setReady(true);
    }).catch(err => { if (alive) setError(err instanceof Error ? err.message : 'Could not load planning.'); });
    return () => { alive = false; };
  }, [router, customer]);

  return <PlatformShell customerWorkspace={customer ? workspace : undefined}>
    <div className={customer ? 'pf-dashboard studio-owner-planning' : 'ow'} data-dashboard-page={customer ? 'planning' : undefined}>
      {customer ? <header className="pf-spread pf-dashboard-heading">
        <div>{workspace?.tenant && <span className="pf-eyebrow">{workspace.tenant.name}</span>}<h1 className="pf-title" style={{ margin: '8px 0 0' }}>Wedding plan &amp; approvals</h1></div>
      </header> : mode!=='calendar' ? <Link href={tenantId ? `/organizer/weddings/${tenantId}` : '/organizer'} className="ow-back">&larr; {tenantId ? 'Wedding details' : 'Workspace overview'}</Link> : null}
      {error ? <p className="pf-error" role="alert">{error}</p> : ready ? <PlanningWorkspace tenantId={resolved} mode={mode} customer={customer} /> : <p role="status">Loading planning...</p>}
    </div>
  </PlatformShell>;
}
