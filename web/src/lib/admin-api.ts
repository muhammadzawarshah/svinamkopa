import { API_URL, tenantHeaders } from './config';
import { withRetry } from './retry';
import type { AccessCode, AdminContent, AiNote, Item, Visitor } from './types';

// Thin fetch layer for the admin dashboard. UI components never call fetch
// directly — they go through `adminApi(token)` so auth + error handling live
// in one place.

export type FormValues = Record<string, string | number | boolean | string[]>;

async function authFetch<T>(token: string, path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      // FormData sets its own multipart boundary; only add JSON header otherwise.
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      Authorization: `Bearer ${token}`,
      ...tenantHeaders(),
      ...init?.headers,
    },
  });
  if (!res.ok) {
    const detail = (await res.json().catch(() => null)) as { message?: string } | null;
    throw new Error(detail?.message ?? 'Request failed');
  }
  return res.json() as Promise<T>;
}

/** Exchanges a 4-digit code for an admin token. Throws on invalid codes. */
export async function adminLogin(code: string): Promise<{ accessToken: string; role: string; permissions: string[] | null }> {
  const res = await fetch(`${API_URL}/auth/code-login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...tenantHeaders() },
    body: JSON.stringify({ code }),
  });
  if (!res.ok) throw new Error('Organiser or couple code required');
  const result = (await res.json()) as { accessToken: string; user: { role: string; permissions?: string[] | null } };
  return { accessToken: result.accessToken, role: result.user.role, permissions: result.user.permissions ?? null };
}

/** Reads a form's fields, converting `sortOrder` to a number when present. */
const BOOLEAN_FIELDS = ['isLive', 'liveIsActive'];

export function formToValues(form: HTMLFormElement): FormValues {
  const values = Object.fromEntries(new FormData(form)) as FormValues;
  if ('sortOrder' in values) values.sortOrder = Number(values.sortOrder || 0);
  for (const field of BOOLEAN_FIELDS) {
    if (field in values) values[field] = values[field] === 'true' || values[field] === 'on' || values[field] === true;
  }
  return values;
}

/** All admin write/read operations, bound to one auth token. */
export function adminApi(token: string) {
  const body = (values: FormValues) => JSON.stringify(values);
  return {
    getContent: () => authFetch<AdminContent>(token, '/admin/content'),
    getUploads: () => authFetch<Item[]>(token, '/uploads').catch(() => [] as Item[]),
    listVisitors: () => authFetch<Visitor[]>(token, '/admin/visitors').catch(() => [] as Visitor[]),

    saveWedding: (values: FormValues) =>
      authFetch(token, '/admin/wedding', { method: 'PUT', body: body(values) }),

    createEvent: (values: FormValues) =>
      authFetch(token, '/admin/events', { method: 'POST', body: body(values) }),
    updateEvent: (id: string, values: FormValues) =>
      authFetch(token, `/admin/events/${id}`, { method: 'PATCH', body: body(values) }),

    createItem: (section: string, values: FormValues) =>
      authFetch(token, `/admin/${section}`, { method: 'POST', body: body(values) }),
    updateItem: (section: string, id: string, values: FormValues) =>
      authFetch(token, `/admin/${section}/${id}`, { method: 'PATCH', body: body(values) }),
    removeItem: (section: string, id: string) =>
      authFetch(token, `/admin/${section}/${id}`, { method: 'DELETE' }),
    reorder: (section: string, ids: string[]) =>
      authFetch(token, `/admin/reorder/${section}`, { method: 'PATCH', body: JSON.stringify({ ids }) }),
    // `eventId: null` clears the tag on the given uploads.
    assignUploadsToEvent: (uploadIds: string[], eventId: string | null) =>
      authFetch(token, '/admin/uploads/assign-event', { method: 'PATCH', body: JSON.stringify({ uploadIds, eventId }) }),

    moderateUpload: (id: string, status: 'approved' | 'rejected') =>
      authFetch(token, `/uploads/${id}/moderate`, {
        method: 'PATCH',
        body: JSON.stringify({ status, moderatedBy: 'Web Admin' }),
      }),
    deleteUpload: (id: string) => authFetch(token, `/uploads/${id}`, { method: 'DELETE' }),

    // Retried on failure — a large photo/video upload over a flaky mobile
    // connection (iOS in particular) can drop mid-transfer. `width`/`height`/
    // `blurhash` are computed server-side for photos (memories album grid).
    uploadMedia: (file: File) => withRetry(() => {
      const data = new FormData();
      data.append('file', file);
      return authFetch<{ url: string; width?: number; height?: number; blurhash?: string }>(
        token, '/admin/media', { method: 'POST', body: data },
      );
    }),

    // AI knowledge notes (any admin can manage).
    listNotes: () => authFetch<AiNote[]>(token, '/admin/notes').catch(() => [] as AiNote[]),
    createNote: (values: FormValues) =>
      authFetch<AiNote>(token, '/admin/notes', { method: 'POST', body: body(values) }),
    updateNote: (id: string, values: FormValues) =>
      authFetch<AiNote>(token, `/admin/notes/${id}`, { method: 'PATCH', body: body(values) }),
    deleteNote: (id: string) =>
      authFetch(token, `/admin/notes/${id}`, { method: 'DELETE' }),

    // Login/code management (super-admin only — backend enforces the role).
    listAccessCodes: () => authFetch<AccessCode[]>(token, '/admin/access-codes'),
    createAccessCode: (values: FormValues) =>
      authFetch<AccessCode>(token, '/admin/access-codes', { method: 'POST', body: body(values) }),
    updateAccessCode: (id: string, values: FormValues) =>
      authFetch<AccessCode>(token, `/admin/access-codes/${id}`, { method: 'PATCH', body: body(values) }),
    deleteAccessCode: (id: string) =>
      authFetch(token, `/admin/access-codes/${id}`, { method: 'DELETE' }),
  };
}

export type AdminApi = ReturnType<typeof adminApi>;
