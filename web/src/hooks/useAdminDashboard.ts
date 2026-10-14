'use client';

import { useEffect, useState } from 'react';
import { adminApi, adminLogin, type FormValues } from '@/lib/admin-api';
import { canUseSection } from '@/lib/admin-sections';
import { ensureSiteSession, forgetSiteSessionAttempt } from '@/lib/site-session';
import { markAdminSignedOut } from '@/lib/super-admin-session';
import type { AccessCode, AccessRole, AdminContent, AiNote, ContentSection, Item, Visitor } from '@/lib/types';

const TOKEN_KEY = 'wedding-admin-token';
const ROLE_KEY = 'wedding-admin-role';
const PERMS_KEY = 'wedding-admin-permissions';
const EMPTY_CONTENT: AdminContent = {
  wedding: null, events: [], family: [], gallery: [], faqs: [], carousel: [], payments: [],
};

// Only the couple (super-admin) manages logins — the backend enforces this too.
function canManageAccessCodes(role: AccessRole | '') {
  return role === 'super_admin';
}

function readStoredPermissions(): string[] | null {
  try {
    const raw = sessionStorage.getItem(PERMS_KEY);
    return raw ? (JSON.parse(raw) as string[]) : null;
  } catch {
    return null;
  }
}

function toMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

/**
 * Owns all admin dashboard state and actions. The page/components stay
 * presentational — they read values and call handlers from here.
 */
export function useAdminDashboard() {
  const [token, setToken] = useState('');
  const [role, setRole] = useState<AccessRole | ''>('');
  const [permissions, setPermissions] = useState<string[] | null>(null);
  const [content, setContent] = useState<AdminContent>(EMPTY_CONTENT);
  const [uploads, setUploads] = useState<Item[]>([]);
  const [notes, setNotes] = useState<AiNote[]>([]);
  const [accessCodes, setAccessCodes] = useState<AccessCode[]>([]);
  const [visitors, setVisitors] = useState<Visitor[]>([]);
  const [loading, setLoading] = useState(false);
  /**
   * True until we know whether this browser has a session at all. Without it
   * the login screen paints for a frame on the way in, which for a customer
   * who is already signed in is a password prompt flashing up and vanishing.
   */
  const [initializing, setInitializing] = useState(true);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState<'success' | 'error' | ''>('');

  function notify(text: string, type: 'success' | 'error') {
    setMessage(text);
    setMessageType(type);
  }
  function clearMessage() {
    setMessage('');
    setMessageType('');
  }

  async function load(authToken = token, authRole: AccessRole | '' = role) {
    const api = adminApi(authToken);
    setLoading(true);
    try {
      const [contentData, uploadData, noteData] = await Promise.all([api.getContent(), api.getUploads(), api.listNotes()]);
      setContent(contentData);
      setUploads(uploadData);
      setNotes(noteData);
      // Logins + guest-login list are for the couple (super-admin) only.
      if (canManageAccessCodes(authRole)) {
        const [codes, visitorList] = await Promise.all([
          api.listAccessCodes().catch(() => [] as AccessCode[]),
          api.listVisitors(),
        ]);
        setAccessCodes(codes);
        setVisitors(visitorList);
      } else {
        setAccessCodes([]);
        setVisitors([]);
      }
    } catch (error) {
      notify(toMessage(error, 'Could not load content'), 'error');
    } finally {
      setLoading(false);
    }
  }

  /**
   * Restore an existing session on first load (one-time mount init), and — for
   * a customer already signed in to the product — mint one from that instead
   * of showing them a password screen for the account they are signed in as.
   */
  useEffect(() => {
    const stored = sessionStorage.getItem(TOKEN_KEY);
    const storedRole = (sessionStorage.getItem(ROLE_KEY) as AccessRole | null) ?? '';
    if (stored) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setToken(stored);
      setRole(storedRole);
      setPermissions(readStoredPermissions());
      setInitializing(false);
      void load(stored, storedRole);
      return;
    }

    let cancelled = false;
    void ensureSiteSession().then((session) => {
      if (cancelled) return;
      // Same rule the password login applies: a team login with no sections
      // yet would otherwise open an empty dashboard and explain nothing.
      const hasNoSections = session?.role === 'organizer'
        && Array.isArray(session.permissions)
        && session.permissions.length === 0;
      if (session && hasNoSections) {
        notify('This login has no sections assigned yet. Ask the couple to grant access.', 'error');
      } else if (session) {
        setToken(session.token);
        setRole(session.role as AccessRole);
        setPermissions(session.permissions);
        void load(session.token, session.role as AccessRole);
      }
      setInitializing(false);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function login(code: string) {
    setLoading(true);
    clearMessage();
    try {
      const { accessToken, role: loginRole, permissions: loginPerms } = await adminLogin(code);
      if (loginRole === 'guest') throw new Error('Guest code cannot open the admin dashboard');
      if (loginRole === 'organizer' && Array.isArray(loginPerms) && loginPerms.length === 0) {
        throw new Error('This login has no sections assigned yet. Ask the couple to grant access.');
      }
      sessionStorage.setItem(TOKEN_KEY, accessToken);
      sessionStorage.setItem(ROLE_KEY, loginRole);
      sessionStorage.setItem(PERMS_KEY, JSON.stringify(loginPerms));
      setToken(accessToken);
      setRole(loginRole as AccessRole);
      setPermissions(loginPerms);
      await load(accessToken, loginRole as AccessRole);
    } catch (error) {
      notify(toMessage(error, 'Login failed'), 'error');
    } finally {
      setLoading(false);
    }
  }

  function logout() {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(ROLE_KEY);
    sessionStorage.removeItem(PERMS_KEY);
    // A signed-in customer's session would otherwise be minted straight back
    // on the next render, and the button would look broken.
    markAdminSignedOut();
    forgetSiteSessionAttempt();
    setToken('');
    setRole('');
    setPermissions(null);
    setContent(EMPTY_CONTENT);
    setUploads([]);
    setNotes([]);
    setAccessCodes([]);
    setVisitors([]);
    clearMessage();
  }

  // Wraps a write: refresh content, report the result, and return whether it
  // succeeded so callers can show an inline confirmation (form flash).
  async function run(job: () => Promise<unknown>, success: string): Promise<boolean> {
    setLoading(true);
    clearMessage();
    try {
      await job();
      await load();
      notify(success, 'success');
      return true;
    } catch (error) {
      notify(toMessage(error, 'Action failed'), 'error');
      return false;
    } finally {
      setLoading(false);
    }
  }

  // Bulk-create many items in one go (e.g. a batch gallery upload of hundreds
  // of files): unlike `run`, this refetches content once at the end instead
  // of after every single item, and reports per-item progress as it goes.
  async function createItemsBulk(
    section: ContentSection,
    items: FormValues[],
    onProgress?: (done: number, total: number) => void,
  ): Promise<{ succeeded: number; failed: number }> {
    setLoading(true);
    clearMessage();
    let succeeded = 0;
    let failed = 0;
    for (const values of items) {
      try {
        await api.createItem(section, values);
        succeeded += 1;
      } catch {
        failed += 1;
      }
      onProgress?.(succeeded + failed, items.length);
    }
    await load();
    notify(failed === 0 ? `${succeeded} added ✓` : `${succeeded} added, ${failed} failed`, failed === 0 ? 'success' : 'error');
    setLoading(false);
    return { succeeded, failed };
  }

  const api = adminApi(token);

  return {
    // state
    token,
    role,
    permissions,
    /** Whether the current login may use a given dashboard section. */
    can: (section: string) => canUseSection(role, permissions, section),
    canManageAccessCodes: canManageAccessCodes(role),
    content,
    uploads,
    notes,
    accessCodes,
    visitors,
    loading,
    initializing,
    message,
    messageType,
    clearMessage,
    // auth
    login,
    logout,
    // AI knowledge notes (any admin)
    createNote: (values: FormValues) => run(() => api.createNote(values), 'Note saved ✓'),
    updateNote: (id: string, values: FormValues) => run(() => api.updateNote(id, values), 'Note updated ✓'),
    deleteNote: (id: string) => {
      if (!confirm('This note will be deleted. Are you sure?')) return;
      void run(() => api.deleteNote(id), 'Note deleted ✓');
    },
    // login/code management (super-admin only)
    createAccessCode: (values: FormValues) => run(() => api.createAccessCode(values), 'Login created ✓'),
    updateAccessCode: (id: string, values: FormValues) => run(() => api.updateAccessCode(id, values), 'Login updated ✓'),
    deleteAccessCode: (id: string) => {
      if (!confirm('This login will be permanently deleted. Are you sure?')) return;
      void run(() => api.deleteAccessCode(id), 'Login deleted ✓');
    },
    // content actions
    saveWedding: (values: FormValues) => run(() => api.saveWedding(values), 'Wedding details saved ✓'),
    createEvent: (values: FormValues) => run(() => api.createEvent(values), 'Event added ✓'),
    updateEvent: (id: string, values: FormValues) => run(() => api.updateEvent(id, values), 'Event updated ✓'),
    createItem: (section: ContentSection, values: FormValues) => run(() => api.createItem(section, values), 'Added ✓'),
    createItemsBulk,
    updateItem: (section: ContentSection, id: string, values: FormValues) => run(() => api.updateItem(section, id, values), 'Updated ✓'),
    removeItem: (section: string, id: string) => {
      if (!confirm('Are you sure? This item will be deleted.')) return;
      void run(() => api.removeItem(section, id), 'Deleted ✓');
    },
    reorderItems: (section: string, ids: string[]) => run(() => api.reorder(section, ids), 'Order updated ✓'),
    assignUploadsToEvent: (uploadIds: string[], eventId: string | null) =>
      run(() => api.assignUploadsToEvent(uploadIds, eventId), eventId === null ? 'Event cleared ✓' : 'Uploads assigned ✓'),
    moderateUpload: (id: string, status: 'approved' | 'rejected') =>
      run(() => api.moderateUpload(id, status), status === 'approved' ? 'Upload approved ✓' : 'Upload rejected ✓'),
    deleteUpload: (id: string) => {
      if (!confirm('This guest upload will be permanently deleted. Are you sure?')) return;
      void run(() => api.deleteUpload(id), 'Upload deleted ✓');
    },
    uploadMedia: (file: File) => api.uploadMedia(file),
  };
}

export type AdminDashboard = ReturnType<typeof useAdminDashboard>;
