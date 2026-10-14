import type { NextResponse } from 'next/server';

/**
 * The cookies that say a browser has passed one wedding's gate. Shared by the
 * two routes that can grant access — the invitation/password form, and the
 * exchange for a customer who is already signed in to the product — so the two
 * can never drift into granting subtly different things.
 */
export const ACCESS_COOKIE = 'wedding_access';
export const ACCESS_TENANT_COOKIE = 'wedding_access_tenant';
export const ATTENDING_COOKIE = 'wedding_attending';
export const GUEST_NAME_COOKIE = 'wedding_guest_name';

export const accessCookieOptions = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  maxAge: 60 * 60 * 24 * 30,
  path: '/',
};

/** Which workspace this request is for, from the header or the query. */
export function tenantOf(request: Request): string {
  return request.headers.get('x-tenant') ?? new URL(request.url).searchParams.get('tenant') ?? 'default';
}

/** As a header bag, for the server-side call on to the API. */
export function tenantHeader(request: Request): Record<string, string> {
  const tenant = request.headers.get('x-tenant') ?? new URL(request.url).searchParams.get('tenant');
  return tenant ? { 'X-Tenant': tenant } : {};
}

/**
 * Marks the response as having unlocked `tenant`. The tenant is stored beside
 * the grant because a browser that unlocked one wedding must still be
 * challenged before it can view another customer's site.
 */
export function grantAccessCookies(
  response: NextResponse,
  options: { tenant: string; attending: boolean; guestName?: string | null },
) {
  response.cookies.set(ACCESS_COOKIE, 'granted', accessCookieOptions);
  response.cookies.set(ACCESS_TENANT_COOKIE, options.tenant, accessCookieOptions);
  response.cookies.set(ATTENDING_COOKIE, options.attending ? '1' : '0', accessCookieOptions);
  // Readable by the browser (not httpOnly) so the guest-upload form can prefill.
  if (options.guestName) {
    response.cookies.set(GUEST_NAME_COOKIE, options.guestName, { ...accessCookieOptions, httpOnly: false });
  }
  return response;
}
