'use client';

import { CalendarDays, ExternalLink, Images, KeyRound, LoaderCircle, Settings2, Users } from 'lucide-react';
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
  const totalContent = content.events.length + content.family.length + content.gallery.length + content.carousel.length;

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
            <span className="eyebrow">{isOwner ? 'Owner workspace' : 'Content management'}</span>
            <h1>{isOwner ? 'Everything for your wedding' : 'Admin dashboard'}</h1>
            <p className="admin-header-copy">
              {isOwner
                ? 'Manage your website, guest experience, content and team access from one place.'
                : 'Use the sections below to manage the parts of the wedding site assigned to you.'}
            </p>
          </div>
          <div className="admin-header-actions">
            <a className="admin-preview-link" href={siteHome} target="_blank" rel="noreferrer"><ExternalLink size={16} />View website</a>
            {dash.loading && <LoaderCircle className="spin" aria-label="Loading" />}
          </div>
        </header>
        <AdminToast message={dash.message} type={dash.messageType} onDismiss={dash.clearMessage} />

        <section className="admin-overview" aria-label="Dashboard overview">
          <div className="admin-overview-intro">
            <span className="eyebrow">At a glance</span>
            <h2>Your wedding, in one place</h2>
            <p>Use a shortcut to jump straight to the task you need. Every change is saved to your wedding website.</p>
          </div>
          <div className="admin-stats">
            <div className="admin-stat"><CalendarDays size={18} /><strong>{content.events.length}</strong><span>Events</span></div>
            <div className="admin-stat"><Users size={18} /><strong>{content.family.length}</strong><span>Family members</span></div>
            <div className="admin-stat"><Images size={18} /><strong>{content.gallery.length}</strong><span>Gallery photos</span></div>
            {isOwner && <div className="admin-stat"><KeyRound size={18} /><strong>{dash.accessCodes.length}</strong><span>Team logins</span></div>}
          </div>
          <div className="admin-shortcuts">
            {dash.can('settings') && <a href="#settings"><Settings2 size={17} /><span><strong>Wedding details</strong><small>Names, venue, links and hero</small></span></a>}
            {dash.can('events') && <a href="#events"><CalendarDays size={17} /><span><strong>Plan itinerary</strong><small>{content.events.length ? `${content.events.length} event${content.events.length === 1 ? '' : 's'} added` : 'Add your first event'}</small></span></a>}
            {dash.can('gallery') && <a href="#gallery"><Images size={17} /><span><strong>Manage gallery</strong><small>{content.gallery.length ? `${content.gallery.length} photo${content.gallery.length === 1 ? '' : 's'} added` : 'Upload wedding photos'}</small></span></a>}
            {isOwner && <a href="#access-codes"><KeyRound size={17} /><span><strong>Manage team access</strong><small>{dash.accessCodes.length ? `${dash.accessCodes.length} login${dash.accessCodes.length === 1 ? '' : 's'} active` : 'Create secure logins'}</small></span></a>}
          </div>
          <p className="admin-overview-note">{totalContent} content item{totalContent === 1 ? '' : 's'} currently managed in this workspace.</p>
        </section>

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
              <span>Guest memories</span>
              <h2>Uploads publish automatically</h2>
            </div>
            <p className={'panel-note'}>
              The approval queue has been removed. Use the super-admin code at the wedding access gate, then manage or delete media directly from Memories, Reels, or Photos.
            </p>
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
