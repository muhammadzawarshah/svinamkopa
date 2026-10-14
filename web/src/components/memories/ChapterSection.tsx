'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { API_URL, tenantHeaders } from '@/lib/config';
import { getGallery } from '@/lib/data';
import { galleryItemToMemory } from '@/lib/memory-helpers';
import { fetchReactions, getReactorId, type ReactionState } from '@/lib/reactions';
import type { GuestUpload, WeddingEvent } from '@/lib/types';
import { ChapterHeading } from './ChapterHeading';
import { MemoryGrid } from './MemoryGrid';
import { ChapterEmpty } from './ChapterEmpty';
import { MemorySkeleton } from './MemorySkeleton';
import { ChapterError } from './ChapterError';

const PAGE_SIZE = 40;

type Status = 'idle' | 'loading' | 'loaded' | 'error';

/**
 * One event's chapter: fetches its own memories only once it nears the
 * viewport (not on page mount), paginates 40 guest uploads at a time as the
 * guest scrolls near the bottom, and merges in any admin-curated gallery
 * photos tagged to the same event. Owns the four states
 * (loading/empty/error/loaded) for just this chapter.
 */
export function ChapterSection({ event, onOpen, onAdd, registerRef }: {
  event: WeddingEvent;
  onOpen: (
    memories: GuestUpload[],
    index: number,
    reactions: Record<string, ReactionState>,
    updateReaction: (id: string, next: ReactionState) => void,
  ) => void;
  onAdd: (eventId: string) => void;
  registerRef: (id: string, el: HTMLElement | null) => void;
}) {
  const [items, setItems] = useState<GuestUpload[]>([]);
  const [galleryItems, setGalleryItems] = useState<GuestUpload[]>([]);
  const [reactions, setReactions] = useState<Record<string, ReactionState>>({});
  const [status, setStatus] = useState<Status>('idle');
  const [page, setPage] = useState(0);
  const [exhausted, setExhausted] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const sectionRef = useRef<HTMLElement | null>(null);

  const allItems = useMemo(
    () => [...galleryItems, ...items].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [galleryItems, items],
  );

  async function loadGallery() {
    const rows = await getGallery(undefined, event.id);
    const memories = rows.map(galleryItemToMemory);
    setGalleryItems(memories);
    const map = await fetchReactions(memories.map((m) => m.id), getReactorId());
    setReactions((current) => ({ ...current, ...map }));
  }

  async function load(pageToLoad: number) {
    setStatus('loading');
    try {
      const params = new URLSearchParams({
        eventId: event.id, limit: String(PAGE_SIZE), offset: String(pageToLoad * PAGE_SIZE), order: 'asc',
      });
      const res = await fetch(`${API_URL}/uploads/approved?${params}`, { headers: tenantHeaders(), cache: 'no-store' });
      if (!res.ok) throw new Error('Request failed');
      const fresh = (await res.json()) as GuestUpload[];
      setItems((current) => (pageToLoad === 0 ? fresh : [...current, ...fresh]));
      setPage(pageToLoad);
      setStatus('loaded');
      if (fresh.length < PAGE_SIZE) setExhausted(true);
      const map = await fetchReactions(fresh.map((m) => m.id), getReactorId());
      setReactions((current) => ({ ...current, ...map }));
    } catch {
      setStatus('error');
    }
  }

  // Trigger the first fetch only once this chapter approaches the viewport —
  // nothing forces every event's photos to load on mount.
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => { if (entries[0]?.isIntersecting) { void load(0); void loadGallery(); observer.disconnect(); } },
      { rootMargin: '600px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load the next page once the trailing sentinel comes into view. A page
  // shorter than PAGE_SIZE means guest uploads are exhausted — no total count
  // is needed here (the rail's count includes gallery photos too, so it can't
  // be used to decide when to stop paginating guest uploads).
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || exhausted || items.length === 0 || status === 'loading') return;
    const observer = new IntersectionObserver(
      (entries) => { if (entries[0]?.isIntersecting) void load(page + 1); },
      { rootMargin: '400px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items.length, status, page, exhausted]);

  function updateReaction(id: string, next: ReactionState) {
    setReactions((current) => ({ ...current, [id]: next }));
  }

  return (
    <section
      className="mem-chapter"
      id={`chapter-${event.id}`}
      ref={(el) => { sectionRef.current = el; registerRef(event.id, el); }}
    >
      <ChapterHeading title={event.title} subtitle={event.eventDate} />
      {(status === 'idle' || (status === 'loading' && allItems.length === 0)) ? (
        <MemorySkeleton />
      ) : status === 'error' ? (
        <ChapterError onRetry={() => void load(0)} />
      ) : allItems.length === 0 ? (
        <ChapterEmpty eventTitle={event.title} onAdd={() => onAdd(event.id)} />
      ) : (
        <MemoryGrid
          memories={allItems}
          reactions={reactions}
          onReactionChange={updateReaction}
          onOpen={(id) => onOpen(allItems, allItems.findIndex((m) => m.id === id), reactions, updateReaction)}
          eventTitle={event.title}
          onAdd={() => onAdd(event.id)}
        />
      )}
      <div ref={sentinelRef} className="mem-chapter-sentinel" aria-hidden="true" />
    </section>
  );
}
