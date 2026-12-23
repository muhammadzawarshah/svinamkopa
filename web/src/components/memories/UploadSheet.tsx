'use client';

import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { MemoryUploader } from '@/components/upload/MemoryUploader';
import type { WeddingEvent } from '@/lib/types';

const NAME_KEY = 'wedding_memories_guest_name';
const PROFILE_KEY = 'wedding_guest_profile';

function readName(): string {
  try { return localStorage.getItem(NAME_KEY) ?? ''; } catch { return ''; }
}

function writeName(name: string) {
  try { localStorage.setItem(NAME_KEY, name); } catch { /* private browsing */ }
}

function readProfileName(): string {
  try {
    const profile = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? 'null') as { displayName?: string } | null;
    return profile?.displayName?.trim() ?? '';
  } catch {
    return '';
  }
}

/** A sheet, not a separate page — opened from the hero CTA or any chapter's
 *  add tile (which preselects that event). Remembers the guest's name. The
 *  upload flow inside it is `MemoryUploader`, shared with the home page.
 *
 *  When opened via the picker-first flow (`UploadLauncherProvider`),
 *  `initialFiles` arrives already populated so the sheet skips straight to
 *  the name + per-file tagging step — no "choose files" button needed. */
export function UploadSheet({ events, eventsFailed = false, eventId, initialFiles, contentType = 'post', onClose, onUploaded }: {
  events: WeddingEvent[];
  eventsFailed?: boolean;
  eventId?: string;
  /** Files pre-selected by the device picker before the sheet opened. */
  initialFiles?: File[];
  contentType?: 'post' | 'story';
  onClose: () => void;
  onUploaded: () => void;
}) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const previouslyFocused = useRef<Element | null>(null);
  // The sheet only opens after a tap, never on the server, so storage can be read straight away.
  const [profileName] = useState(() => (typeof window === 'undefined' ? '' : readProfileName()));

  useEffect(() => {
    previouslyFocused.current = document.activeElement;
    closeBtnRef.current?.focus();
    document.body.style.overflow = 'hidden';

    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') { onClose(); return; }
      if (event.key !== 'Tab') return;
      const focusables = sheetRef.current?.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      );
      if (!focusables || focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      (previouslyFocused.current as HTMLElement | null)?.focus?.();
    };
  }, [onClose]);

  return (
    <div className="mem-sheet-overlay" onClick={onClose}>
      <div className="mem-sheet" role="dialog" aria-modal="true" aria-label="Add a memory" ref={sheetRef} onClick={(event) => event.stopPropagation()}>
        <button ref={closeBtnRef} type="button" className="mem-sheet-close" aria-label="Close" onClick={onClose}><X size={20} /></button>
        <h2>{contentType === 'story' ? 'Add to your story' : 'Create a post'}</h2>
        <MemoryUploader
          layout="sheet"
          events={events}
          eventsFailed={eventsFailed}
          initialEventId={eventId}
          initialFiles={initialFiles}
          contentType={contentType}
          fixedGuestName={profileName || undefined}
          nameStore={{ read: readName, write: writeName }}
          trackMyUploads
          submittedText={(count) => `${count} ${contentType === 'story' ? (count === 1 ? 'story' : 'stories') : (count === 1 ? 'post file' : 'post files')} published.`}
          onUploaded={() => {
            onUploaded();
            onClose();
          }}
        />
      </div>
    </div>
  );
}
