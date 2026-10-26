import type { Entitlement } from './platform-api';

type Subscription = Pick<Entitlement, 'planKey' | 'status' | 'isTrial' | 'expiresAt' | 'features'>;
export function hasActivePaidPackage(entitlement: Subscription | null | undefined, now = Date.now()): boolean {
  return !!entitlement && !!entitlement.planKey && !entitlement.isTrial &&
    ['active', 'cancelled'].includes(entitlement.status) && entitlement.features.length > 0 &&
    (!entitlement.expiresAt || Date.parse(entitlement.expiresAt) > now);
}
export function paidWeddingHome({ tenant, entitlement }: { tenant?: { slug: string } | null; entitlement?: Subscription | null }): string | null {
  if (!tenant?.slug || !hasActivePaidPackage(entitlement)) return null;
  const page = entitlement!.features.includes('website') ? '/website' : '/memories';
  return `${page}?tenant=${encodeURIComponent(tenant.slug)}`;
}
export function isPackagePurchasePage(pathname: string): boolean {
  return ['/', '/pricing', '/dashboard/package', '/checkout'].includes(pathname);
}
