'use client';

/**
 * The customer's session on the *product* (signup, packages, billing) — kept
 * separate from `super-admin-session`, which is a session inside one wedding
 * site's dashboard. The two never mix: a wedding organiser is not a customer,
 * and a customer is not automatically an organiser of somebody else's site.
 */

const TOKEN_KEY = 'platform-token';
const USER_KEY = 'platform-user';
/**
 * A copy of the signed-in role, in a cookie, purely so the server can route.
 *
 * The token itself stays in localStorage and is never written here. This is a
 * *routing* hint, not an authorisation boundary: forging it gets you an empty
 * console and a wall of 403s, because every admin endpoint is still guarded
 * server-side. It exists so a non-admin is redirected before the page paints,
 * instead of watching an admin console flash past on the way to a redirect.
 */
const ROLE_COOKIE = 'platform-role';
export const PLATFORM_SESSION_EVENT = 'platform-session';

export type PlatformRole =
  /** A couple who signed up for their own wedding. */
  | 'owner'
  /** A wedding organiser's business account. Many weddings, one login. */
  | 'organizer_owner'
  /** Someone on an organiser's team, on the weddings they were put on. */
  | 'organizer_staff'
  /** The couple an organiser built a site for, joined to that one wedding. */
  | 'client'
  | 'platform_super_admin'
  | 'platform_support'
  | 'platform_developer'
  | 'platform_sales'
  | 'platform_marketing'
  | 'platform_finance'
  | 'platform_accounts';

export type PlatformUser = {
  id: string;
  email: string;
  fullName: string;
  role: PlatformRole;
  jobRole?: string | null;
  tenantId: string | null;
  organizationId: string | null;
};

export type PlatformTenant = { id: string; name: string; slug: string; status: string };

export type PlatformOrganization = {
  id: string;
  name: string;
  slug: string;
  status: string;
  billingEmail: string | null;
  logoUrl?: string | null;
};

/** Organisers, support, and super-admins land in their own consoles; everyone else in the dashboard. */
export function homePathFor(user: PlatformUser | null): string {
  if (!user) return '/login';
  const business = { platform_sales: '/sales', platform_marketing: '/marketing', platform_finance: '/finance', platform_accounts: '/accounts' };
  if (user.role in business) return business[user.role as keyof typeof business];
  if (user.role === 'platform_developer') return '/developer';
  if (user.role === 'platform_super_admin') return '/superadmin';
  if (user.role === 'platform_support') return '/support';
  if (user.role === 'organizer_owner' || user.role === 'organizer_staff') return '/organizer';
  return '/dashboard';
}

/**
 * localStorage rather than sessionStorage: people set up a wedding site over
 * days, and being signed out by closing a tab is the wrong trade here. The
 * token is short-lived and revoked on password change either way.
 */
export function storePlatformSession(token: string, user: PlatformUser) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  writeRoleCookie(user.role);
  window.dispatchEvent(new Event(PLATFORM_SESSION_EVENT));
}

/** Lax and short-lived, matching how long a token is good for. */
function writeRoleCookie(role: PlatformRole | '') {
  const base = `${ROLE_COOKIE}=${role}; path=/; samesite=lax`;
  document.cookie = role ? `${base}; max-age=${7 * 24 * 60 * 60}` : `${base}; max-age=0`;
}

export function readPlatformToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function readPlatformUser(): PlatformUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as PlatformUser) : null;
  } catch {
    return null;
  }
}

/**
 * The session as an external store, for components that must not read
 * localStorage during render — every one of them, since the server cannot see
 * it and a render-time read desynchronises hydration.
 */
export function subscribeToPlatformSession(onChange: () => void): () => void {
  window.addEventListener(PLATFORM_SESSION_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(PLATFORM_SESSION_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

/** This account's own home, or '' when nobody is signed in. A string so it is
 *  a stable snapshot: a fresh object every call would re-render forever. */
export function platformHomePath(): string {
  const user = readPlatformUser();
  return user ? homePathFor(user) : '';
}

export function clearPlatformSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  writeRoleCookie('');
  window.dispatchEvent(new Event(PLATFORM_SESSION_EVENT));
}

/** Name of the routing cookie, for the middleware that reads it. */
export const PLATFORM_ROLE_COOKIE = ROLE_COOKIE;

export function isPlatformSuperAdmin(): boolean {
  return readPlatformUser()?.role === 'platform_super_admin';
}

export function isPlatformSupport(user: PlatformUser | null = readPlatformUser()): boolean {
  return user?.role === 'platform_support';
}

/** True for both organiser roles — the two that see the organiser console. */
export function isOrganizer(user: PlatformUser | null = readPlatformUser()): boolean {
  return user?.role === 'organizer_owner' || user?.role === 'organizer_staff';
}

/** True for any role that participates in the platform/team chat system. */
export function canAccessTeamChat(user: PlatformUser | null = readPlatformUser()): boolean {
  return (
    user?.role === 'organizer_owner' ||
    user?.role === 'organizer_staff' ||
    user?.role === 'platform_super_admin' ||
    user?.role === 'platform_support'
  );
}
