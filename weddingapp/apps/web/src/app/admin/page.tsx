'use client';

import { LoaderCircle } from 'lucide-react';
import { useAdminDashboard } from '@/hooks/useAdminDashboard';
import { AdminLogin } from '@/components/admin/AdminLogin';
import { AdminSidebar } from '@/components/admin/AdminSidebar';
import { WeddingSettingsPanel } from '@/components/admin/WeddingSettingsPanel';
import { EventsPanel } from '@/components/admin/EventsPanel';
import { FamilyPanel } from '@/components/admin/FamilyPanel';
import { GalleryPanel } from '@/components/admin/GalleryPanel';
import { GuestUploadsPanel } from '@/components/admin/GuestUploadsPanel';
import { CarouselPanel } from '@/components/admin/CarouselPanel';
import { FaqsPanel } from '@/components/admin/FaqsPanel';
import { formToValues } from '@/lib/admin-api';
import type { FormEvent } from 'react';

export default function AdminPage() {
  const dash = useAdminDashboard();

  if (!dash.token) {
    return <AdminLogin onLogin={dash.login} loading={dash.loading} message={dash.message} />;
  }

  // Add-item forms reset themselves after a successful submit.
  const createIn = (section: 'family' | 'gallery' | 'faqs' | 'carousel') =>
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const form = event.currentTarget;
      dash.createItem(section, formToValues(form));
      form.reset();
    };

  const { content } = dash;

  return (
    <main className="admin-page">
      <AdminSidebar onLogout={dash.logout} />

      <div className="admin-main">
        <header>
          <div>
            <span className="eyebrow">Content management</span>
            <h1>Admin dashboard</h1>
          </div>
          {dash.loading && <LoaderCircle className="spin" />}
        </header>
        {dash.message && <div className="admin-notice">{dash.message}</div>}

        <WeddingSettingsPanel wedding={content.wedding} onSave={dash.saveWedding} />

        <EventsPanel
          events={content.events}
          onCreate={dash.createEvent}
          onUpdate={dash.updateEvent}
          onDelete={(id) => dash.removeItem('events', id)}
          onUpload={dash.uploadMedia}
        />

        <FamilyPanel
          family={content.family}
          onUpload={dash.uploadMedia}
          onCreate={createIn('family')}
          onUpdate={(id, values) => dash.updateItem('family', id, values)}
          onDelete={(id) => dash.removeItem('family', id)}
        />

        <GalleryPanel
          gallery={content.gallery}
          onUpload={dash.uploadMedia}
          onCreate={createIn('gallery')}
          onDelete={(id) => dash.removeItem('gallery', id)}
        />

        <GuestUploadsPanel uploads={dash.uploads} onModerate={dash.moderateUpload} onDelete={dash.deleteUpload} />

        <CarouselPanel
          carousel={content.carousel}
          onUpload={dash.uploadMedia}
          onCreate={createIn('carousel')}
          onDelete={(id) => dash.removeItem('carousel', id)}
        />

        <FaqsPanel
          faqs={content.faqs}
          onCreate={createIn('faqs')}
          onDelete={(id) => dash.removeItem('faqs', id)}
        />
      </div>
    </main>
  );
}
