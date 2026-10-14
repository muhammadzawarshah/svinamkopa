import { CalendarDays, Plane, Users } from 'lucide-react';
import type { WeddingOverview } from '@/lib/types';

/** Page footer showing the wedding date from the overview. */
export function SiteFooter({ overview }: { overview: WeddingOverview }) {
  return (
    <footer>
      <div className="brand footer-brand">
        <Plane size={20} /><span>A & A</span>
      </div>
      <p>Made for Aija & Abhi, and everyone travelling with them.</p>
      <div>
        <CalendarDays size={16} /><span>{overview.weddingDate}</span>
        <Users size={16} /><span>Family & friends</span>
      </div>
    </footer>
  );
}
