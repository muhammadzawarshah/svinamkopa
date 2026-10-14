'use client';

import { MemoryUploader } from '@/components/upload/MemoryUploader';
import { t, type Lang } from '@/lib/i18n';
import type { WeddingEvent } from '@/lib/types';

/** Reads a browser cookie value (empty string if missing). */
function cookieValue(name: string): string {
  if (typeof document === 'undefined') return '';
  const match = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
  return match ? decodeURIComponent(match[1]) : '';
}

/**
 * The home page's guest upload section. Chrome only — the upload flow itself
 * is `MemoryUploader`, shared with the /memories sheet.
 *
 * `hasMemories` controls the heading: when memories are already shown above,
 * the form is a secondary "add yours" card; otherwise it introduces the whole
 * Guest Memories section on its own.
 */
export function UploadForm({ hasMemories = false, lang = 'en', events = [], eventsFailed = false }: { hasMemories?: boolean; lang?: Lang; events?: WeddingEvent[]; eventsFailed?: boolean }) {
  return (
    <MemoryUploader
      layout="page"
      className="upload-form"
      lang={lang}
      events={events}
      eventsFailed={eventsFailed}
      withCaption
      trackMyUploads
      // The name the guest gave at the access gate.
      nameStore={{ read: () => cookieValue('wedding_guest_name') }}
      submittedText={(count) => `${count} ${count === 1 ? 'memory' : 'memories'} submitted to the moderation queue.`}
      header={(
        <div>
          <span className="eyebrow">{hasMemories ? t(lang, 'memories.addTitle') : t(lang, 'memories.introEyebrow')}</span>
          <h2>{hasMemories ? t(lang, 'memories.addTitle') : t(lang, 'memories.introTitle')}</h2>
          <p>{t(lang, 'memories.intro')}</p>
        </div>
      )}
    />
  );
}
