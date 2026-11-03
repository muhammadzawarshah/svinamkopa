'use client';
import {confirmUi} from '@/lib/ui-prompts';


import { Check, Power, Trash2 } from 'lucide-react';
import { useState, useSyncExternalStore } from 'react';
import { deleteMemoryAsSuperAdmin, hasSuperAdminSession, subscribeToSuperAdminSession } from '@/lib/super-admin-session';

export function SuperAdminMediaActions({ memoryId, onDeleted, className = '' }: {
  memoryId: string;
  onDeleted: () => void;
  className?: string;
}) {
  const isSuperAdmin = useSyncExternalStore(subscribeToSuperAdminSession, hasSuperAdminSession, () => false);
  const [open, setOpen] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  if (!isSuperAdmin) return null;

  async function remove() {
    if (!confirmUi('Delete this memory from the platform? This cannot be undone.')) return;
    setDeleting(true);
    setError('');
    try {
      await deleteMemoryAsSuperAdmin(memoryId);
      onDeleted();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Memory could not be deleted');
      setDeleting(false);
    }
  }

  return (
    <div className={`super-media-actions ${className}`.trim()} onClick={(event) => event.stopPropagation()}>
      {!open ? (
        <button type={'button'} className={'super-media-manage'} onClick={() => setOpen(true)}>
          <Power /> Manage
        </button>
      ) : (
        <div className={'super-media-menu'}>
          <span>Super admin</span>
          <button type={'button'} className={'super-media-keep'} onClick={() => { setError(''); setOpen(false); }}>
            <Check /> Accept / Keep
          </button>
          <button type={'button'} className={'super-media-delete'} disabled={deleting} onClick={() => void remove()}>
            <Trash2 /> {deleting ? 'Deleting...' : 'Delete'}
          </button>
          {error && <small>{error}</small>}
        </div>
      )}
    </div>
  );
}
