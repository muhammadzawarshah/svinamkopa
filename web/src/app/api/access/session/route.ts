import { NextResponse } from 'next/server';
import { grantAccessCookies, tenantHeader, tenantOf } from '@/lib/access-cookies';

const API_URL = process.env.API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';

/**
 * Turns the product session a customer already has into access to their own
 * wedding site — the gate, and the admin token behind it — without asking for
 * a password they have already given once.
 *
 * The API decides whether this account has any claim on this workspace, so an
 * unrecognised or unrelated session is simply refused and the gate carries on
 * asking, exactly as it does for a visitor with no session at all.
 */
export async function POST(request: Request) {
  const authorization = request.headers.get('authorization');
  if (!authorization) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }

  let result: { accessToken?: string; user?: { role?: string; permissions?: string[] | null } };
  try {
    const response = await fetch(`${API_URL}/auth/site-session`, {
      method: 'POST',
      headers: { Authorization: authorization, ...tenantHeader(request) },
      cache: 'no-store',
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) {
      return NextResponse.json({ authenticated: false }, { status: response.status });
    }
    result = await response.json();
  } catch {
    return NextResponse.json({ authenticated: false }, { status: 503 });
  }

  const role = result.user?.role ?? '';
  if (!result.accessToken || (role !== 'super_admin' && role !== 'organizer')) {
    return NextResponse.json({ authenticated: false }, { status: 403 });
  }

  const response = NextResponse.json({
    authenticated: true,
    role,
    accessToken: result.accessToken,
    permissions: result.user?.permissions ?? null,
  });
  // An admin is never a non-attending guest: they can upload like anyone else.
  return grantAccessCookies(response, { tenant: tenantOf(request), attending: true });
}
