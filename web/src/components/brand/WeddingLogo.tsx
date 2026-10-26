'use client';

import Image from 'next/image';
import { createContext, Suspense, useContext, useEffect, useState, type ReactNode } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { API_URL, resolveMedia, tenantHeaders } from '@/lib/config';

export const DEFAULT_LOGO = '/brand/svinamkopa-logo.jpeg';
export const BRANDING_UPDATED_EVENT = 'branding-updated';
const LogoContext = createContext<string | null>(null);

function ScopedLogoProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const tenant = params.get('tenant');
  const scope = `${pathname}?tenant=${tenant ?? ''}`;
  const [branding, setBranding] = useState<{ scope: string; logo: string | null } | null>(null);
  const weddingPage = /^\/(website|memories|gallery|admin)(\/|$)/.test(pathname);
  useEffect(() => {
    if (!weddingPage) return;
    let active = true;
    let generation = 0;
    const controller = new AbortController();
    const refresh = () => {
      const current = ++generation;
      fetch(`${API_URL}/site`, { headers: tenantHeaders(tenant ?? undefined), cache: 'no-store', signal: controller.signal })
        .then(response => response.ok ? response.json() : null)
        .then((site: { logoUrl?: string | null } | null) => {
          if (active && current === generation) setBranding({ scope, logo: site?.logoUrl ?? null });
        })
        .catch(() => { if (active && current === generation) setBranding({ scope, logo: null }); });
    };
    refresh();
    window.addEventListener(BRANDING_UPDATED_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      active = false;
      controller.abort();
      window.removeEventListener(BRANDING_UPDATED_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [weddingPage, scope, tenant]);
  // Never paint another wedding's logo while this wedding is still loading.
  const logo = weddingPage && branding?.scope === scope ? branding.logo : null;
  return <LogoContext.Provider value={logo}>{children}</LogoContext.Provider>;
}

export function WeddingLogoProvider({ children }: { children: ReactNode }) {
  return <Suspense fallback={children}><ScopedLogoProvider>{children}</ScopedLogoProvider></Suspense>;
}

export function WeddingLogo({ className, size = 56, alt = 'Wedding logo' }: { className?: string; size?: number; alt?: string }) {
  const logo = useContext(LogoContext);
  const src = logo ? resolveMedia(logo) : DEFAULT_LOGO;
  const [failed, setFailed] = useState<string | null>(null);
  return <Image className={className} src={failed === src ? DEFAULT_LOGO : src} alt={alt} width={size} height={size}
    sizes={`${size}px`} unoptimized={!!logo} data-custom-logo={!!logo || undefined} style={{ objectFit: 'contain', borderRadius: logo ? 0 : undefined }} onError={() => setFailed(src)} />;
}
