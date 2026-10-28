import { Suspense } from 'react';
import { PlatformShell } from '@/components/platform/PlatformShell';
import { TeamChatApp } from '@/components/platform/TeamChatApp';

export const metadata = { title: 'Organizer Messages | Support Desk' };

export default function SupportMessagesPage() {
  return (
    <Suspense fallback={<PlatformShell><p className="pf-empty">Loading messages…</p></PlatformShell>}>
      <TeamChatApp />
    </Suspense>
  );
}
