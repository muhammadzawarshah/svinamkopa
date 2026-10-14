'use client';

import Link from 'next/link';
import type { WeddingEvent } from '@/lib/types';
import { GalleryIcon, HomeIcon, MemoriesIcon, PhotosIcon, ReelsIcon } from './icons';
import { MemoriesGiftLauncher } from './MemoriesGiftModal';

/**
 * Event tabs, sticky under the 56px top bar. No counts, as instructed.
 * Selecting a tab refetches the feed for that event.
 */
export function EventTabs({
  events,
  active,
  onSelect,
}: {
  events: WeddingEvent[];
  active: string;
  onSelect: (eventId: string) => void;
}) {
  if (events.length === 0) return null;
  return (
    <nav className="etabs" aria-label="Events">
      <div className="etabs-inner">
        <button type="button" className={active === 'all' ? 'etab on' : 'etab'} onClick={() => onSelect('all')} aria-current={active === 'all' ? 'true' : undefined}>
          All memories
        </button>
        {events.map((event) => (
          <button
            key={event.id}
            type="button"
            className={active === event.id ? 'etab on' : 'etab'}
            onClick={() => onSelect(event.id)}
            aria-current={active === event.id ? 'true' : undefined}
          >
            {event.title}
          </button>
        ))}
      </div>
    </nav>
  );
}

/**
 * The reference's bottom nav, shown only below 900px — the width at which the
 * top bar's centre tabs are hidden, so the two are never both on screen.
 * Website, Memories, Reels, Photos and Gallery point to their live routes.
 * Profile intentionally stays in the desktop top bar only.
 */
export function BottomNav({ active = 'home' }: { active?: 'home' | 'reels' | 'photos' | 'gallery' | 'profile' }) {
  return (
    <nav className="botnav" aria-label="Main">
      <ul>
        <li>
          <Link className="nav-tone nav-tone-home" href="/memories" aria-current={active === 'home' ? 'page' : undefined}><MemoriesIcon />Memories</Link>
        </li>
        <li>
          <Link className="nav-tone nav-tone-reels" href="/memories/reels" aria-current={active === 'reels' ? 'page' : undefined}><ReelsIcon />Reels</Link>
        </li>
        <li>
          <Link className="nav-tone nav-tone-photos" href="/memories/photos" aria-current={active === 'photos' ? 'page' : undefined}><PhotosIcon />Photos</Link>
        </li>
        <li>
          <Link className="nav-tone nav-tone-gallery" href="/gallery" aria-current={active === 'gallery' ? 'page' : undefined}><GalleryIcon />Gallery</Link>
        </li>
        <li>
          <MemoriesGiftLauncher className="botnav-add nav-tone nav-tone-gift" showLabel displayLabel={'Send gift for' + String.fromCharCode(10) + 'honeymoon'} iconVariant="honeymoon" />
        </li>
        <li>
          <Link className="nav-tone nav-tone-website" href="/website"><HomeIcon />Website</Link>
        </li>
      </ul>
    </nav>
  );
}

/** One card-shaped placeholder, shown while a tab's posts are being fetched. */
export function PostSkeleton() {
  return (
    <div className="card sk" aria-hidden>
      <div className="ph">
        <span className="sk-box sk-av" />
        <div className="sk-lines">
          <span className="sk-box sk-l1" />
          <span className="sk-box sk-l2" />
        </div>
      </div>
      <span className="sk-box sk-media" />
      <div className="acts">
        <span className="sk-box sk-act" />
        <span className="sk-box sk-act" />
        <span className="sk-box sk-act" />
      </div>
    </div>
  );
}
