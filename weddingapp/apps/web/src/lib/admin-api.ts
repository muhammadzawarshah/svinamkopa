import { API_URL } from './config';
import type { AdminContent, Item } from './types';

// Thin fetch layer for the admin dashboard. UI components never call fetch
// directly — they go through `adminApi(token)` so auth + error handling live
// in one place.

export type FormValues = Record<string, string | number | boolean>;

async function authFetch<T>(token: string, path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      // FormData sets its own multipart boundary; only add JSON header otherwise.
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      Authorization: `Bearer ${token}`,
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
export async function adminLogin(code: string): Promise<{ accessToken: string; role: string }> {
  const res = await fetch(`${API_URL}/auth/code-login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  });
  if (!res.ok) throw new Error('Organizer or couple code required');
  const result = (await res.json()) as { accessToken: string; user: { role: string } };
  return { accessToken: result.accessToken, role: result.user.role };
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

    moderateUpload: (id: string, status: 'approved' | 'rejected') =>
      authFetch(token, `/uploads/${id}/moderate`, {
        method: 'PATCH',
        body: JSON.stringify({ status, moderatedBy: 'Web Admin' }),
      }),
    deleteUpload: (id: string) => authFetch(token, `/uploads/${id}`, { method: 'DELETE' }),

    uploadMedia: (file: File) => {
      const data = new FormData();
      data.append('file', file);
      return authFetch<{ url: string }>(token, '/admin/media', { method: 'POST', body: data });
    },
  };
}

export type AdminApi = ReturnType<typeof adminApi>;
