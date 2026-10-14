'use client';

import { useEffect, useState } from 'react';
import { ChevronDown, Play } from 'lucide-react';
import { API_URL, resolveMedia } from '@/lib/config';
import { getMyUploads, setMyUploads, type MyUpload } from '@/lib/my-uploads';
import { Lightbox } from '@/components/Lightbox';

type ApiUpload = {
  id: string; guestName: string; caption: string;
  fileUrl: string; mediaType: string; status: string;
};

type Memory = {
  id: string; guestName: string; caption: string;
  src: string; isVideo: boolean; pending: boolean;
};

function toMemory(u: { id: string; guestName: string; caption: string; fileUrl: string; mediaType: string }, pending: boolean): Memory {
  return {
    id: u.id, guestName: u.guestName, caption: u.caption,
    src: resolveMedia(u.fileUrl), isVideo: u.mediaType === 'video', pending,
  };
}

/**
 * Public "Guest memories" wall. Approved uploads are shown to everyone; the
 * current browser's own not-yet-approved uploads are shown only to that guest
 * (marked "Pending review"). Rejected ones are dropped from local storage.
 */
const PAGE_SIZE = 8; // how many to reveal at a time

export function GuestMemories() {
  const [memories, setMemories] = useState<Memory[]>([]);
  const [zoom, setZoom] = useState<Memory | null>(null);
  const [visible, setVisible] = useState(PAGE_SIZE);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      // 1) Approved memories — visible to every guest.
      let approved: ApiUpload[] = [];
      try {
        const res = await fetch(`${API_URL}/uploads/approved`, { cache: 'no-store' });
        if (res.ok) approved = (await res.json()) as ApiUpload[];
      } catch {
        /* API offline — fall back to showing only own uploads */
      }
      const approvedIds = new Set(approved.map((u) => u.id));

      // 2) This browser's own uploads that aren't approved yet.
      const mine = getMyUploads();
      const stillMine: MyUpload[] = [];
      const ownPending: Memory[] = [];
      await Promise.all(
        mine.map(async (u) => {
          if (approvedIds.has(u.id)) { stillMine.push(u); return; } // approved → from approved list
          try {
            const res = await fetch(`${API_URL}/uploads/${u.id}`, { cache: 'no-store' });
            const rec = res.ok ? ((await res.json()) as ApiUpload | null) : null;
            if (rec?.status === 'rejected') return; // drop rejected from local store
            stillMine.push(u);
            if (rec?.status !== 'approved') ownPending.push(toMemory(u, true));
          } catch {
            stillMine.push(u);
            ownPending.push(toMemory(u, true));
          }
        }),
      );

      if (cancelled) return;
      setMyUploads(stillMine);

      const seen = new Set(ownPending.map((m) => m.id));
      const approvedMemories = approved.filter((u) => !seen.has(u.id)).map((u) => toMemory(u, false));
      setMemories([...ownPending, ...approvedMemories]);
    }

    void load();
    return () => { cancelled = true; };
  }, []);

  if (memories.length === 0) return null;

  const shown = memories.slice(0, visible);
  const remaining = memories.length - shown.length;

  return (
    <section className="content-section" id="memories">
      <div className="section-heading">
        <span className="eyebrow">Shared by guests</span>
        <h2>Guest memories</h2>
      </div>
      <div className="memories-grid">
        {shown.map((memory) => (
          <button type="button" className="memory-card" key={memory.id} onClick={() => setZoom(memory)}>
            {memory.isVideo ? (
              <video src={memory.src} muted preload="metadata" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={memory.src} alt={memory.caption || memory.guestName} />
            )}
            {memory.pending && <span className="memory-pending">Pending review</span>}
            {memory.isVideo && <span className="memory-play"><Play size={28} /></span>}
            <span className="memory-overlay">
              {memory.guestName}{memory.caption ? ` · ${memory.caption}` : ''}
            </span>
          </button>
        ))}
      </div>
      {remaining > 0 && (
        <div className="see-more-wrap">
          <button type="button" className="see-more" onClick={() => setVisible((value) => value + PAGE_SIZE)}>
            <ChevronDown size={17} />See more ({remaining})
          </button>
        </div>
      )}
      {zoom && <Lightbox src={zoom.src} isVideo={zoom.isVideo} alt={zoom.caption} onClose={() => setZoom(null)} />}
    </section>
  );
}
