import type { ReactNode } from 'react';
import '@/styles/tokens.css';
import '@/styles/feed.css';
import '@/styles/gallery-memories.css';
import { GalleryChrome } from '@/components/feed/GalleryChrome';

export default function GalleryLayout({ children }: { children: ReactNode }) {
  // No data fetching here on purpose: a layout never sees `searchParams`, so
  // it cannot tell which wedding is being viewed. GalleryChrome resolves the
  // couple from the client, where the workspace is known.
  return (
    <div className="mem-page gallery-memories-shell">
      <div className="feed-page gallery-chrome-scope">
        <GalleryChrome />
      </div>
      {children}
    </div>
  );
}
