import type { Metadata } from 'next';

// Keeps the admin panel out of search engine indexes. Not access control by
// itself — the API still checks the admin session on every write — but there
// is no reason for this URL to ever appear in search results.
export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
