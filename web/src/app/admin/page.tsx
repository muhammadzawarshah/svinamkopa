'use client';

import { ExternalLink, LoaderCircle } from 'lucide-react';
import { useAdminDashboard } from '@/hooks/useAdminDashboard';
import { useSiteHome } from '@/lib/site-home';
import { AdminLogin } from '@/components/admin/AdminLogin';
import { AdminSidebar } from '@/components/admin/AdminSidebar';
import { WeddingSwitcher } from '@/components/admin/WeddingSwitcher';
import { WeddingSettingsPanel } from '@/components/admin/WeddingSettingsPanel';
import { EventsPanel } from '@/components/admin/EventsPanel';
import { FamilyPanel } from '@/components/admin/FamilyPanel';
import { GalleryPanel } from '@/components/admin/GalleryPanel';
import { CarouselPanel } from '@/components/admin/CarouselPanel';
import { PaymentsPanel } from '@/components/admin/PaymentsPanel';
import { FaqsPanel } from '@/components/admin/FaqsPanel';
import { NotesPanel } from '@/components/admin/NotesPanel';
import { VisitorsPanel } from '@/components/admin/VisitorsPanel';
import { AccessCodesPanel } from '@/components/admin/AccessCodesPanel';
import { AdminToast } from '@/components/admin/AdminToast';
import type { FormValues } from '@/lib/admin-api';

export default function AdminPage() {
  const dash = useAdminDashboard();
  // "/" is the product landing page, not this couple's site.
  const siteHome = useSiteHome();

  // A customer already signed in to the product gets a session without typing
  // anything; showing the password screen while that is being settled would
  // flash a prompt they never needed to answer.
  if (dash.initializing) {
    return (
      <main className="admin-login">
        <LoaderCircle className="spin" size={30} aria-label="Opening your dashboard" />
      </main>
    );
  }

  if (!dash.token) {
    return <AdminLogin onLogin={dash.login} loading={dash.loading} message={dash.message} />;
  }

  // Create handler bound to a section; returns whether the save succeeded so the
  // panel can flash its confirmation.
  const createIn = (section: 'family' | 'gallery' | 'faqs' | 'carousel') =>
    (values: FormValues) => dash.createItem(section, values);

  const { content } = dash;
  const isOwner = dash.canManageAccessCodes;

  return (
    <main className="admin-page">
      <AdminSidebar
        onLogout={dash.logout}
        canManageAccessCodes={dash.canManageAccessCodes}
        can={dash.can}
      />

      <div className="admin-main">
        <header>
          <div>
            {/* Organisers only: which of their weddings this screen is editing. */}
            <WeddingSwitcher />
            <h1>Site editor</h1>
          </div>
          <div className="admin-header-actions">
            <a className="admin-preview-link" href={siteHome} target="_blank" rel="noreferrer"><ExternalLink size={16} />View website</a>
            {dash.loading && <LoaderCircle className="spin" aria-label="Loading" />}
          </div>
        </header>
        <AdminToast message={dash.message} type={dash.messageType} onDismiss={dash.clearMessage} />

        {dash.can('settings') && <WeddingSettingsPanel wedding={content.wedding} onSave={dash.saveWedding} onUpload={dash.uploadMedia} />}

        {dash.can('events') && (
          <EventsPanel
            events={content.events}
            onCreate={dash.createEvent}
            onUpdate={dash.updateEvent}
            onDelete={(id) => dash.removeItem('events', id)}
            onReorder={(ids) => dash.reorderItems('events', ids)}
            onUpload={dash.uploadMedia}
          />
        )}

        {dash.can('family') && (
          <FamilyPanel
            family={content.family}
            onUpload={dash.uploadMedia}
            onCreate={createIn('family')}
            onUpdate={(id, values) => dash.updateItem('family', id, values)}
            onDelete={(id) => dash.removeItem('family', id)}
            onReorder={(ids) => dash.reorderItems('family', ids)}
          />
        )}

        {dash.can('gallery') && (
          <GalleryPanel
            gallery={content.gallery}
            events={content.events}
            onUpload={dash.uploadMedia}
            onCreate={createIn('gallery')}
            onBulkCreate={(items, onProgress) => dash.createItemsBulk('gallery', items, onProgress)}
            onUpdate={(id, values) => dash.updateItem('gallery', id, values)}
            onDelete={(id) => dash.removeItem('gallery', id)}
          />
        )}

        {dash.can('guest-uploads') && (
          <section className={'admin-panel'} id={'guest-uploads'}>
            <div className={'panel-title'}>
              <h2>Guest memories</h2>
            </div>

            <a className={'primary-button'} href={'/memories'}>Open memories</a>
          </section>
        )}

        {dash.can('carousel') && (
          <CarouselPanel
            carousel={content.carousel}
            onUpload={dash.uploadMedia}
            onCreate={createIn('carousel')}
            onUpdate={(id, values) => dash.updateItem('carousel', id, values)}
            onDelete={(id) => dash.removeItem('carousel', id)}
            onReorder={(ids) => dash.reorderItems('carousel', ids)}
          />
        )}

        {dash.can('payments') && (
          <PaymentsPanel
            payments={content.payments}
            onCreate={(values) => dash.createItem('payments', values)}
            onUpdate={(id, values) => dash.updateItem('payments', id, values)}
            onDelete={(id) => dash.removeItem('payments', id)}
            onReorder={(ids) => dash.reorderItems('payments', ids)}
            onUpload={dash.uploadMedia}
          />
        )}

        {dash.can('faqs') && (
          <FaqsPanel
            faqs={content.faqs}
            onCreate={createIn('faqs')}
            onUpdate={(id, values) => dash.updateItem('faqs', id, values)}
            onDelete={(id) => dash.removeItem('faqs', id)}
          />
        )}

        {dash.can('notes') && (
          <NotesPanel
            notes={dash.notes}
            onCreate={dash.createNote}
            onUpdate={(id, values) => dash.updateNote(id, values)}
            onToggleActive={(id, active) => dash.updateNote(id, { active })}
            onDelete={dash.deleteNote}
          />
        )}

        {dash.canManageAccessCodes && <VisitorsPanel visitors={dash.visitors} />}

        {dash.canManageAccessCodes && (
          <AccessCodesPanel
            codes={dash.accessCodes}
            onCreate={dash.createAccessCode}
            onToggleActive={(id, active) => dash.updateAccessCode(id, { active })}
            onDelete={dash.deleteAccessCode}
          />
        )}
      </div>
    </main>
  );
}
