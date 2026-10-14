'use client';

import { useEffect, useState } from 'react';
import { adminApi, adminLogin, type FormValues } from '@/lib/admin-api';
import type { AdminContent, ContentSection, Item } from '@/lib/types';

const TOKEN_KEY = 'wedding-admin-token';
const EMPTY_CONTENT: AdminContent = {
  wedding: null, events: [], family: [], gallery: [], faqs: [], carousel: [],
};

function toMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

/**
 * Owns all admin dashboard state and actions. The page/components stay
 * presentational — they read values and call handlers from here.
 */
export function useAdminDashboard() {
  const [token, setToken] = useState('');
  const [content, setContent] = useState<AdminContent>(EMPTY_CONTENT);
  const [uploads, setUploads] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  async function load(authToken = token) {
    const api = adminApi(authToken);
    setLoading(true);
    try {
      const [contentData, uploadData] = await Promise.all([api.getContent(), api.getUploads()]);
      setContent(contentData);
      setUploads(uploadData);
      setMessage('');
    } catch (error) {
      setMessage(toMessage(error, 'Could not load content'));
    } finally {
      setLoading(false);
    }
  }

  // Restore an existing session token on first load (one-time mount init).
  useEffect(() => {
    const stored = sessionStorage.getItem(TOKEN_KEY);
    if (stored) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setToken(stored);
      void load(stored);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function login(code: string) {
    setLoading(true);
    setMessage('');
    try {
      const { accessToken, role } = await adminLogin(code);
      if (role === 'guest') throw new Error('Guest code cannot open the admin dashboard');
      sessionStorage.setItem(TOKEN_KEY, accessToken);
      setToken(accessToken);
      await load(accessToken);
    } catch (error) {
      setMessage(toMessage(error, 'Login failed'));
    } finally {
      setLoading(false);
    }
  }

  function logout() {
    sessionStorage.removeItem(TOKEN_KEY);
    setToken('');
    setContent(EMPTY_CONTENT);
    setUploads([]);
  }

  // Wraps a write: show progress, report the result, then refresh content.
  async function run(job: () => Promise<unknown>, success: string) {
    setLoading(true);
    setMessage('');
    try {
      await job();
      setMessage(success);
      await load();
    } catch (error) {
      setMessage(toMessage(error, 'Action failed'));
    } finally {
      setLoading(false);
    }
  }

  const api = adminApi(token);

  return {
    // state
    token,
    content,
    uploads,
    loading,
    message,
    // auth
    login,
    logout,
    // content actions
    saveWedding: (values: FormValues) => run(() => api.saveWedding(values), 'Wedding details saved ✓'),
    createEvent: (values: FormValues) => run(() => api.createEvent(values), 'Event added ✓'),
    updateEvent: (id: string, values: FormValues) => run(() => api.updateEvent(id, values), 'Event updated ✓'),
    createItem: (section: ContentSection, values: FormValues) => run(() => api.createItem(section, values), 'Added ✓'),
    updateItem: (section: ContentSection, id: string, values: FormValues) => run(() => api.updateItem(section, id, values), 'Updated ✓'),
    removeItem: (section: string, id: string) => {
      if (!confirm('Kya aap sure hain? Yeh item delete ho jayega.')) return;
      void run(() => api.removeItem(section, id), 'Deleted ✓');
    },
    moderateUpload: (id: string, status: 'approved' | 'rejected') =>
      run(() => api.moderateUpload(id, status), status === 'approved' ? 'Upload approved ✓' : 'Upload rejected ✓'),
    deleteUpload: (id: string) => {
      if (!confirm('Yeh guest upload permanently delete ho jayega. Sure?')) return;
      void run(() => api.deleteUpload(id), 'Upload deleted ✓');
    },
    uploadMedia: (file: File) => api.uploadMedia(file),
  };
}

export type AdminDashboard = ReturnType<typeof useAdminDashboard>;
