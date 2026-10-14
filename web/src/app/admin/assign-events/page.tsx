'use client';

import { ChevronLeft, LoaderCircle } from 'lucide-react';
import Link from 'next/link';
import { useAdminDashboard } from '@/hooks/useAdminDashboard';
import { AdminLogin } from '@/components/admin/AdminLogin';
import { AdminSidebar } from '@/components/admin/AdminSidebar';
import { AdminToast } from '@/components/admin/AdminToast';
import { AssignEventsPanel } from '@/components/admin/AssignEventsPanel';

export default function AssignEventsPage() {
  const dash = useAdminDashboard();

  if (!dash.token) {
    return <AdminLogin onLogin={dash.login} loading={dash.loading} message={dash.message} />;
  }

  return (
    <main className="admin-page">
      <AdminSidebar
        onLogout={dash.logout}
        canManageAccessCodes={dash.canManageAccessCodes}
        can={dash.can}
      />

      <div className="admin-main">
        <header>
          <div>
            <Link href="/admin" className="assign-events-back"><ChevronLeft size={15} />Back to dashboard</Link>
            <h1>Assign uploads to events</h1>
          </div>
          {dash.loading && <LoaderCircle className="spin" />}
        </header>
        <AdminToast message={dash.message} type={dash.messageType} onDismiss={dash.clearMessage} />

        {dash.can('guest-uploads') ? (
          <AssignEventsPanel
            uploads={dash.uploads}
            events={dash.content.events}
            onAssign={dash.assignUploadsToEvent}
          />
        ) : (
          <p className="panel-note">You don&apos;t have access to guest uploads.</p>
        )}
      </div>
    </main>
  );
}
