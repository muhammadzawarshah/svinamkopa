'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface DeleteDialogProps {
  workspaceName: string;
  workspaceSlug: string;
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
}

/**
 * Destructive action gate for account deletion.
 *
 * Requires the admin to type the slug exactly — a confirm dialog is too easy
 * to click through when the consequence is unrecoverable. Lists what will be
 * destroyed so the decision is conscious.
 */
export function DeleteDialog({ workspaceName, workspaceSlug, onConfirm, onCancel, busy }: DeleteDialogProps) {
  const [typed, setTyped] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onCancel();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onCancel]);

  const confirmed = typed === workspaceSlug;

  return createPortal(
    <div className="pf-dialog-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onCancel(); }}>
      <div className="pf-dialog" role="dialog" aria-modal="true" aria-labelledby="del-title">
        <h2 className="pf-dialog-title" id="del-title">Delete &ldquo;{workspaceName}&rdquo;?</h2>
        <div className="pf-dialog-body">
          <p style={{ marginBottom: 10 }}>
            <strong>This cannot be undone.</strong> Deleting this workspace permanently destroys:
          </p>
          <ul style={{ margin: '0 0 10px', paddingLeft: 20, lineHeight: 1.7 }}>
            <li>Every photo and memory uploaded by guests</li>
            <li>All guest access codes and invitations</li>
            <li>The public wedding website at <code style={{ fontFamily: 'ui-monospace, monospace', fontSize: 12 }}>/{workspaceSlug}</code></li>
            <li>All subscription and billing records for this workspace</li>
          </ul>
          <p style={{ margin: 0 }}>The organiser&rsquo;s account is <strong>not</strong> deleted — only this workspace.</p>
        </div>

        <p className="pf-dialog-slug-prompt">
          Type <code>{workspaceSlug}</code> to confirm:
        </p>
        <input
          ref={inputRef}
          className="pf-input"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder={workspaceSlug}
          spellCheck={false}
          autoComplete="off"
          aria-label={`Type ${workspaceSlug} to confirm deletion`}
          style={{ marginBottom: 20 }}
        />

        <div className="pf-dialog-actions">
          <button type="button" className="pf-btn pf-btn-sm" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button
            type="button"
            className="pf-btn pf-btn-sm pf-btn-danger"
            onClick={onConfirm}
            disabled={!confirmed || busy}
            aria-disabled={!confirmed || busy}
          >
            {busy ? 'Deleting…' : 'Delete permanently'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
