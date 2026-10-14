import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  ACCESS_COOKIE,
  ACCESS_TENANT_COOKIE,
  grantAccessCookies,
  tenantHeader,
  tenantOf,
} from '@/lib/access-cookies';

const PREVIEW_SECONDS = 30;
const API_URL = process.env.API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';

declare global {
  var weddingIpPreviews: Map<string, number> | undefined;
}

const memoryPreviews = globalThis.weddingIpPreviews ?? new Map<string, number>();
globalThis.weddingIpPreviews = memoryPreviews;

function requestIp(request: Request) {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || request.headers.get('x-real-ip')
    || 'local-development';
}

export async function GET(request: Request) {
  const cookieStore = await cookies();
  // Access is per wedding workspace. A browser that unlocked one invitation
  // must still be challenged before it can view another customer's site.
  const tenant = tenantOf(request);
  const authenticated = cookieStore.get(ACCESS_COOKIE)?.value === 'granted'
    && cookieStore.get(ACCESS_TENANT_COOKIE)?.value === tenant;
  if (authenticated) return NextResponse.json({ authenticated: true, previewRemainingSeconds: 0 });

  const ip = requestIp(request);
  try {
    const response = await fetch(`${API_URL}/access/preview`, {
      headers: { 'x-client-ip': ip, ...tenantHeader(request) },
      cache: 'no-store',
      signal: AbortSignal.timeout(1500),
    });
    if (response.ok) {
      const preview = await response.json() as { previewRemainingSeconds: number; name?: string | null };
      // `knownName` tells the gate whether this IP already gave a name, so a
      // returning visitor only needs to type the code.
      return NextResponse.json({
        authenticated: false,
        previewRemainingSeconds: preview.previewRemainingSeconds,
        knownName: preview.name ?? null,
      });
    }
  } catch {
    // In-memory fallback keeps the rule active when PostgreSQL/API is temporarily unavailable.
  }

  const firstSeen = memoryPreviews.get(ip) ?? Date.now();
  memoryPreviews.set(ip, firstSeen);
  const elapsed = Math.floor((Date.now() - firstSeen) / 1000);
  return NextResponse.json({ authenticated: false, previewRemainingSeconds: Math.max(0, PREVIEW_SECONDS - elapsed), knownName: null });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { code?: string; name?: string };
  if (!body.code) {
    return NextResponse.json({ authenticated: false, message: 'The invitation code is not valid.' }, { status: 401 });
  }
  const guestName = (body.name ?? '').trim().slice(0, 80);
  const ip = requestIp(request);

  // The 4-digit codes live in the database now — validate against the backend
  // instead of a hardcoded list so adding/removing logins needs no redeploy.
  let role = 'guest';
  let attending = true;
  let accessToken = '';
  let permissions: string[] | null = null;
  try {
    const login = await fetch(`${API_URL}/auth/code-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': ip, ...tenantHeader(request) },
      body: JSON.stringify({ code: body.code }),
      cache: 'no-store',
      signal: AbortSignal.timeout(4000),
    });
    if (login.status === 429) {
      return NextResponse.json(
        { authenticated: false, message: 'Too many login attempts. Please try again shortly.' },
        { status: 429 },
      );
    }
    if (!login.ok) {
      return NextResponse.json({ authenticated: false, message: 'The invitation code is not valid.' }, { status: 401 });
    }
    const result = (await login.json()) as { accessToken?: string; user?: { role?: string; attending?: boolean; permissions?: string[] | null } };
    role = result.user?.role ?? 'guest';
    attending = result.user?.attending ?? true;
    accessToken = result.accessToken ?? '';
    permissions = result.user?.permissions ?? null;
  } catch {
    return NextResponse.json({ authenticated: false, message: 'Could not verify the code right now. Please try again.' }, { status: 503 });
  }

  // Persist the visitor's name against their IP so future visits from the same
  // IP only need the code. Best-effort: never block access if this fails.
  if (guestName) {
    try {
      await fetch(`${API_URL}/access/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-client-ip': ip, ...tenantHeader(request) },
        body: JSON.stringify({ name: guestName }),
        cache: 'no-store',
        signal: AbortSignal.timeout(2000),
      });
    } catch {
      // Ignore — the name is a convenience, not a gate requirement.
    }
  }

  // Admins (organiser/super-admin) always count as attending.
  const canUpload = role !== 'guest' || attending;

  /**
   * Both admin roles get their token back, not only the super-admin.
   *
   * Withholding the organiser's threw away the session the password they just
   * typed had already bought, so the admin dashboard behind this gate opened
   * its own login screen and asked for that same password a second time. There
   * is nothing new to leak here: this is the token that screen's own request
   * would have handed the same browser a moment later.
   */
  const isAdmin = (role === 'super_admin' || role === 'organizer') && Boolean(accessToken);
  const response = NextResponse.json({
    authenticated: true,
    attending: canUpload,
    name: guestName || null,
    role,
    accessToken: isAdmin ? accessToken : undefined,
    permissions: isAdmin ? permissions : undefined,
  });
  return grantAccessCookies(response, { tenant: tenantOf(request), attending: canUpload, guestName });
}
