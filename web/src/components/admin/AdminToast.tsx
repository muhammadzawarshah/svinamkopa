'use client';

import { AlertCircle, X } from 'lucide-react';

/**
 * Floating error notice. Successful actions are confirmed inline (a form flash),
 * so only errors surface here — and they stay until dismissed.
 */
export function AdminToast({ message, type, onDismiss }: {
  message: string;
  type: 'success' | 'error' | '';
  onDismiss: () => void;
}) {
  if (!message || type !== 'error') return null;

  return (
    <div className="admin-toast error" role="alert" aria-live="assertive">
      <AlertCircle size={20} />
      <span>{message}</span>
      <button aria-label="Dismiss" onClick={onDismiss}><X size={16} /></button>
    </div>
  );
}
