'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { platformApi } from '@/lib/platform-api';
import { readPlatformToken, subscribeToPlatformSession } from '@/lib/platform-session';
import { isPackagePurchasePage, paidWeddingHome } from '@/lib/subscriber-navigation';

type Check = { path: string; token: string | null; allowed: boolean; error?: string };
export function SubscriberNavigationGuard({ children, initialRole }: { children: React.ReactNode; initialRole?: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const token = useSyncExternalStore(subscribeToPlatformSession, readPlatformToken, () => null);
  const [result, setResult] = useState<Check | null>(null);
  const [revision, setRevision] = useState(0);
  const purchasePage = isPackagePurchasePage(pathname);
  const mustCheck = purchasePage && (!!token || initialRole === 'owner' || initialRole === 'client');
  useEffect(() => {
    if (!purchasePage) return;
    let active = true;
    let fetching = false;
    const check = async () => {
      if (fetching) return;
      fetching = true;
      await Promise.resolve();
      const expectedToken = readPlatformToken();
      try {
        if (!expectedToken) {
          if (active) setResult({ path: pathname, token: null, allowed: true });
          return;
        }
        const account = await platformApi.me();
        if (!active || readPlatformToken() !== expectedToken) return;
        const destination = paidWeddingHome(account);
        if (destination) {
          setResult({ path: pathname, token: expectedToken, allowed: false });
          router.replace(destination);
        } else setResult({ path: pathname, token: expectedToken, allowed: true });
      } catch {
        if (active && readPlatformToken() === expectedToken) setResult({ path: pathname, token: expectedToken, allowed: false, error: 'We could not check your subscription. Please try again.' });
      } finally { fetching = false; }
    };
    const onVisible = () => { if (document.visibilityState === 'visible') void check(); };
    void check();
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', onVisible);
    return () => { active = false; window.removeEventListener('focus', check); document.removeEventListener('visibilitychange', onVisible); };
  }, [pathname, purchasePage, token, router, revision]);
  const current = result?.path === pathname && result.token === token ? result : null;
  if (mustCheck && !current?.allowed) return <main className="subscriber-route-check" aria-busy={!current?.error}>{current?.error ? <><p role="alert">{current.error}</p><button type="button" onClick={() => { setResult(null); setRevision(value => value + 1); }}>Try again</button></> : <p role="status">Opening your wedding...</p>}</main>;
  return children;
}
