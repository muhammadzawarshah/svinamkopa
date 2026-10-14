import { API_URL, tenantHeaders } from './config';

export const SUPER_ADMIN_SESSION_EVENT = 'wedding-admin-session';
const TOKEN_KEY = 'wedding-admin-token';
const ROLE_KEY = 'wedding-admin-role';
const PERMISSIONS_KEY = 'wedding-admin-permissions';
/**
 * Set when somebody signs out of the admin dashboard by hand.
 *
 * Without it, signing out on a site where the customer is still signed in to
 * the product is a no-op: the next page load silently mints the session again
 * from that product session, and the "Sign out" button appears to do nothing.
 */
const SIGNED_OUT_KEY = 'wedding-admin-signed-out';

/** The two roles that can hold a session inside a wedding's dashboard. */
export type AdminRole = 'super_admin' | 'organizer';
export type AdminSession = { token: string; role: AdminRole; permissions: string[] | null };
export type SuperAdminSession = { token: string; role: 'super_admin' };

/** Whatever admin session this browser holds on this wedding, of either role. */
export function readAdminSession(): AdminSession | null {
  if (typeof window === 'undefined') return null;
  const token = sessionStorage.getItem(TOKEN_KEY) ?? '';
  const role = sessionStorage.getItem(ROLE_KEY);
  if (!token || (role !== 'super_admin' && role !== 'organizer')) return null;
  let permissions: string[] | null = null;
  try {
    const raw = sessionStorage.getItem(PERMISSIONS_KEY);
    permissions = raw ? (JSON.parse(raw) as string[]) : null;
  } catch {
    permissions = null;
  }
  return { token, role, permissions };
}

export function readSuperAdminSession(): SuperAdminSession | null {
  if (typeof window === 'undefined') return null;
  const token = sessionStorage.getItem(TOKEN_KEY) ?? '';
  return sessionStorage.getItem(ROLE_KEY) === 'super_admin' && token
    ? { token, role: 'super_admin' }
    : null;
}

export function hasSuperAdminSession(): boolean {
  return readSuperAdminSession() !== null;
}

export function subscribeToSuperAdminSession(onChange: () => void): () => void {
  window.addEventListener(SUPER_ADMIN_SESSION_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(SUPER_ADMIN_SESSION_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

/**
 * Stores a session of either admin role. An organiser's is kept as well as a
 * super-admin's now, so passing the gate is enough to open the dashboard —
 * previously only the super-admin's survived, and everyone else was asked for
 * the very same password again on the next screen.
 */
export function storeAdminSession(token: string, role: AdminRole, permissions: string[] | null = null) {
  sessionStorage.setItem(TOKEN_KEY, token);
  sessionStorage.setItem(ROLE_KEY, role);
  sessionStorage.setItem(PERMISSIONS_KEY, JSON.stringify(permissions));
  // Signing in by hand is the clearest possible cancellation of a sign-out.
  sessionStorage.removeItem(SIGNED_OUT_KEY);
  window.dispatchEvent(new Event(SUPER_ADMIN_SESSION_EVENT));
}

export function storeSuperAdminSession(token: string, permissions: string[] | null = null) {
  storeAdminSession(token, 'super_admin', permissions);
}

/** Remembers that this sign-out was deliberate, so nothing restores it. */
export function markAdminSignedOut() {
  sessionStorage.setItem(SIGNED_OUT_KEY, '1');
}

/** Deliberately re-entering the dashboard — switching wedding, say — is not a
 *  sign-out, so the flag that suppresses the automatic session must go. */
export function clearAdminSignedOut() {
  sessionStorage.removeItem(SIGNED_OUT_KEY);
}

export function hasSignedOutOfAdmin(): boolean {
  if (typeof window === 'undefined') return false;
  return sessionStorage.getItem(SIGNED_OUT_KEY) === '1';
}

export function clearSuperAdminSession() {
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(ROLE_KEY);
  sessionStorage.removeItem(PERMISSIONS_KEY);
  window.dispatchEvent(new Event(SUPER_ADMIN_SESSION_EVENT));
}

export async function deleteMemoryAsSuperAdmin(id: string): Promise<void> {
  const session = readSuperAdminSession();
  if (!session) throw new Error('Super-admin access required');
  const response = await fetch(`${API_URL}/uploads/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${session.token}`, ...tenantHeaders() },
  });
  if (!response.ok) {
    if (response.status === 401) clearSuperAdminSession();
    const detail = await response.json().catch(() => null) as { message?: string } | null;
    throw new Error(detail?.message ?? 'Memory could not be deleted');
  }
}
