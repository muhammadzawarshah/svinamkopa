'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { PlatformShell } from '@/components/platform/PlatformShell';
import { ChatWorkspace } from '@/components/platform/TeamChatApp';
import {
  PLATFORM_SESSION_EVENT,
  readPlatformToken,
  readPlatformUser,
  type PlatformUser,
} from '@/lib/platform-session';

export default function SupportDashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<PlatformUser | null>(null);

  useEffect(() => {
    const sync = () => {
      const current = readPlatformUser();
      if (!readPlatformToken() || !current) {
        setUser(null);
        router.replace('/login?next=%2Fsupport');
        return;
      }
      if (current.role !== 'platform_support' && current.role !== 'platform_super_admin') {
        setUser(null);
        router.replace('/dashboard');
        return;
      }
      setUser(current);
    };
    sync();
    window.addEventListener(PLATFORM_SESSION_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(PLATFORM_SESSION_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [router]);

  return (
    <PlatformShell>
      {user ? (
        <ChatWorkspace key={user.id} user={user} />
      ) : (
        <p className="pf-empty" role="status">Loading support workspace...</p>
      )}
    </PlatformShell>
  );
}
