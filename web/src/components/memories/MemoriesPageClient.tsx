'use client';

import { useState } from 'react';
import type { GuestUpload, WeddingConfig, WeddingEvent } from '@/lib/types';
import { EMPTY_REACTIONS, type ReactionState } from '@/lib/reactions';
import { MemoriesHero } from './MemoriesHero';
import { ChapterRail } from './ChapterRail';
import { ChapterSection } from './ChapterSection';
import { MemoryLightbox } from './MemoryLightbox';
import { UploadSheet } from './UploadSheet';

type LightboxState = {
  memories: GuestUpload[];
  index: number;
  reactions: Record<string, ReactionState>;
  updateReaction: (id: string, next: ReactionState) => void;
};

/**
 * Owns the page-level interactive state (which chapter is scrolled to, the
 * open lightbox, the open upload sheet). Each `ChapterSection` fetches and
 * owns its own memories/reactions — this component only threads a chapter's
 * live reaction state through to the lightbox so a reaction stays in sync
 * whether it was made on a tile or inside the viewer.
 */
export function MemoriesPageClient({ events, eventsFailed = false, config, summary }: {
  events: WeddingEvent[];
  eventsFailed?: boolean;
  config: WeddingConfig;
  summary: { totalMemories: number; totalGuests: number };
}) {
  const [sectionEls] = useState(() => new Map<string, HTMLElement>());
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);
  const [uploadSheet, setUploadSheet] = useState<{ eventId?: string } | null>(null);

  function registerRef(id: string, el: HTMLElement | null) {
    if (el) sectionEls.set(id, el); else sectionEls.delete(id);
  }

  function openLightbox(
    memories: GuestUpload[],
    index: number,
    reactions: Record<string, ReactionState>,
    updateReaction: (id: string, next: ReactionState) => void,
  ) {
    if (index < 0) return;
    setLightbox({ memories, index, reactions, updateReaction });
  }

  const openMemory = lightbox ? lightbox.memories[lightbox.index] : null;

  return (
    <>
      <MemoriesHero
        config={config}
        totalMemories={summary.totalMemories}
        totalGuests={summary.totalGuests}
        onAdd={() => setUploadSheet({})}
      />

      {events.length === 0 ? (
        <div className="mem-chapter-empty mem-page-empty">
          <p className="mem-chapter-empty-title">No memories yet</p>
          <p className="mem-chapter-empty-body">Be the first to share a photo or video.</p>
          <button type="button" className="primary-button" onClick={() => setUploadSheet({})}>Add the first one</button>
        </div>
      ) : (
        <>
          <ChapterRail events={events} sectionEls={sectionEls} />
          <div className="mem-chapters">
            {events.map((event) => (
              <ChapterSection
                key={event.id}
                event={event}
                registerRef={registerRef}
                onOpen={openLightbox}
                onAdd={(eventId) => setUploadSheet({ eventId })}
              />
            ))}
          </div>
        </>
      )}

      {lightbox && openMemory && (
        <MemoryLightbox
          memories={lightbox.memories}
          index={lightbox.index}
          reaction={lightbox.reactions[openMemory.id] ?? EMPTY_REACTIONS}
          onReactionChange={(id, next) => {
            lightbox.updateReaction(id, next);
            setLightbox((current) => (current ? { ...current, reactions: { ...current.reactions, [id]: next } } : current));
          }}
          onNavigate={(nextIndex) => setLightbox((current) => (current ? { ...current, index: nextIndex } : current))}
          onClose={() => setLightbox(null)}
        />
      )}

      {uploadSheet && (
        <UploadSheet
          events={events}
          eventsFailed={eventsFailed}
          eventId={uploadSheet.eventId}
          onClose={() => setUploadSheet(null)}
          onUploaded={() => { /* new uploads enter moderation — nothing to refresh until approved */ }}
        />
      )}
    </>
  );
}
