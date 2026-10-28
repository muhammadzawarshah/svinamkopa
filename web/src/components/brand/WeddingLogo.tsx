'use client';

import Image from 'next/image';
import { createContext, Suspense, useContext, useEffect, useState, type ReactNode } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { API_URL, tenantHeaders } from '@/lib/config';

export const DEFAULT_LOGO = '/brand/svinamkopa-logo.jpeg';
export const BRANDING_UPDATED_EVENT = 'branding-updated';

type WeddingBranding = {
  organizationName: string | null;
  organizationLogo: string | null;
  /** @deprecated Kept for backward compatibility */
  logoUrl?: string | null;
};

const BrandingContext = createContext<WeddingBranding>({ organizationName: null, organizationLogo: null, logoUrl: null });

export function useWeddingBranding(): WeddingBranding {
  return useContext(BrandingContext);
}

function ScopedLogoProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const tenant = params.get('tenant');
  const scope = `${pathname}?tenant=${tenant ?? ''}`;
  const [branding, setBranding] = useState<{ scope: string; organizationLogo: string | null; organizationName: string | null } | null>(null);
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
        .then((site: { organization?: { name?: string | null; logoUrl?: string | null } | null } | null) => {
          if (active && current === generation) {
            setBranding({
              scope,
              organizationLogo: site?.organization?.logoUrl ?? null,
              organizationName: site?.organization?.name ?? null,
            });
          }
        })
        .catch(() => { if (active && current === generation) setBranding({ scope, organizationLogo: null, organizationName: null }); });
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

  const value: WeddingBranding = {
    organizationLogo: weddingPage && branding?.scope === scope ? branding.organizationLogo : null,
    organizationName: weddingPage && branding?.scope === scope ? branding.organizationName : null,
    logoUrl: weddingPage && branding?.scope === scope ? branding.organizationLogo : null,
  };

  return <BrandingContext.Provider value={value}>{children}</BrandingContext.Provider>;
}

export function WeddingLogoProvider({ children }: { children: ReactNode }) {
  return <Suspense fallback={children}><ScopedLogoProvider>{children}</ScopedLogoProvider></Suspense>;
}

/**
 * The official main website logo (`/brand/svinamkopa-logo.jpeg`).
 * Kept fixed at its original location; nobody can change or replace this emblem.
 */
export function WeddingLogo({ className, size = 56, alt = 'Svinamkopa' }: { className?: string; size?: number; alt?: string }) {
  return (
    <Image
      className={className}
      src={DEFAULT_LOGO}
      alt={alt}
      width={size}
      height={size}
      sizes={`${size}px`}
      priority
      style={{ objectFit: 'contain', borderRadius: '50%' }}
    />
  );
}
