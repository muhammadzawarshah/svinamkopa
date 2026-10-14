'use client';

import { useEffect } from 'react';
import { createPortal } from 'react-dom';

interface ConfirmDialogProps {
  title: string;
  body: React.ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
}

/**
 * Reusable modal for reversible (non-destructive) confirmations.
 *
 * For irreversible actions (delete) use DeleteDialog instead, which requires
 * typing the slug before the button enables.
 */
export function ConfirmDialog({
  title,
  body,
  confirmLabel = 'Confirm',
  danger = false,
  onConfirm,
  onCancel,
  busy,
}: ConfirmDialogProps) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onCancel();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onCancel]);

  return createPortal(
    <div
      className="pf-dialog-backdrop"
      onClick={(e) => { if (e.target === e.currentTarget) onCancel(); }}
    >
      <div className="pf-dialog" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
        <h2 className="pf-dialog-title" id="confirm-title">{title}</h2>
        <div className="pf-dialog-body">{body}</div>
        <div className="pf-dialog-actions">
          <button type="button" className="pf-btn pf-btn-sm" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button
            type="button"
            className={`pf-btn pf-btn-sm${danger ? ' pf-btn-danger' : ' pf-btn-primary'}`}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? 'Working…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
