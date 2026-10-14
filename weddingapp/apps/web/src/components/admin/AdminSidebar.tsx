'use client';

import Link from 'next/link';
import { ChevronLeft, ShieldCheck } from 'lucide-react';

const SECTIONS = [
  ['settings', '💍 Wedding'],
  ['events', '📅 Itinerary'],
  ['family', '👨‍👩‍👧 Family'],
  ['gallery', '🖼️ Gallery'],
  ['guest-uploads', '📸 Guest Uploads'],
  ['carousel', '🎠 Home Slider'],
  ['faqs', '🤖 AI FAQs'],
];

/** Left navigation + sign-out for the dashboard. */
export function AdminSidebar({ onLogout }: { onLogout: () => void }) {
  return (
    <aside className="admin-sidebar">
      <div className="brand"><ShieldCheck /><span>Wedding Ops</span></div>
      <nav>
        {SECTIONS.map(([id, label]) => (
          <a key={id} href={`#${id}`}>{label}</a>
        ))}
      </nav>
      <Link href="/"><ChevronLeft size={16} />Back to website</Link>
      <button className="sidebar-signout" onClick={onLogout}>Sign out</button>
    </aside>
  );
}
