'use client';

import { tenantHeaders } from './config';
import { readPlatformToken, readPlatformUser } from './platform-session';

const SITE_SESSION_ROLES: string[] = ['owner', 'client', 'organizer_owner', 'organizer_staff', 'platform_super_admin'];
import {
  hasSignedOutOfAdmin,
  readAdminSession,
  storeAdminSession,
  type AdminSession,
} from './super-admin-session';

/**
 * One sign-in for the whole product.
 *
 * A couple or organiser signs in once with their email and password. Their
 * wedding site used to ask for a password all over again at its gate — the
 * same password, because signup copies that hash into the site's admin login.
 * This trades the session they already have for the site's own, so they move
 * between the dashboard, the site and its setup screens without being
 * challenged twice.
 *
 * Everything about the previous behaviour survives for everyone else: a guest,
 * or anyone not signed in, still meets the gate and still types a code.
 */

/**
 * Both the gate and the admin dashboard ask for this on mount, and they mount
 * together on /admin. Sharing the in-flight promise keeps that one request.
 */
let inFlight: Promise<AdminSession | null> | null = null;
/**
 * A refusal is about who this account is, not about timing, so asking again on
 * every navigation would just repeat the same 403. Cleared by a full reload,
 * which is also what a sign-in on another tab ends up doing.
 */
let refused = false;

export function ensureSiteSession(): Promise<AdminSession | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);

  const existing = readAdminSession();
  if (existing) return Promise.resolve(existing);
  if (refused || hasSignedOutOfAdmin()) return Promise.resolve(null);

  const platformToken = readPlatformToken();
  if (!platformToken) return Promise.resolve(null);
  // Only couples, their clients, organisers and the super admin can hold a login on a
  // wedding site; support and the business teams would only be refused.
  const role = readPlatformUser()?.role;
  if (!role || !SITE_SESSION_ROLES.includes(role)) return Promise.resolve(null);

  inFlight ??= fetch('/api/access/session', {
    method: 'POST',
    headers: { Authorization: `Bearer ${platformToken}`, ...tenantHeaders() },
    cache: 'no-store',
  })
    .then(async (response) => {
      if (!response.ok) {
        // 401/403 means this account has no login on this wedding — a real
        // answer, not a hiccup. Anything else may well work next time.
        if (response.status === 401 || response.status === 403 || response.status === 404) refused = true;
        return null;
      }
      const result = (await response.json()) as {
        accessToken: string;
        role: 'super_admin' | 'organizer';
        permissions: string[] | null;
      };
      storeAdminSession(result.accessToken, result.role, result.permissions);
      return { token: result.accessToken, role: result.role, permissions: result.permissions };
    })
    .catch(() => null)
    .finally(() => {
      inFlight = null;
    });

  return inFlight;
}

/** After a deliberate sign-out, so the next mount does not mint it straight back. */
export function forgetSiteSessionAttempt() {
  inFlight = null;
  refused = false;
}
