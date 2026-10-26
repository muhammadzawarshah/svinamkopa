import { Suspense } from 'react';
import { PlatformShell } from '@/components/platform/PlatformShell';
import { TeamChatApp } from '@/components/platform/TeamChatApp';

export const metadata = { title: 'Team messages | Wedding Studio' };
export default function MessagesPage() {
  return <Suspense fallback={<PlatformShell><p className="pf-empty">Loading messages?</p></PlatformShell>}><TeamChatApp /></Suspense>;
}
