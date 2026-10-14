'use client';

import { FormEvent } from 'react';
import { Save } from 'lucide-react';
import { formToValues, type FormValues } from '@/lib/admin-api';
import { PanelTitle } from './PanelTitle';

/** Core wedding details and external links (stream/gift/map). */
export function WeddingSettingsPanel({ wedding, onSave }: {
  wedding: Record<string, string> | null;
  onSave: (values: FormValues) => void;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSave(formToValues(event.currentTarget));
  }

  return (
    <section className="admin-panel" id="settings">
      <PanelTitle eyebrow="Wedding settings" title="Core details & links" />
      <form className="editor-form" onSubmit={submit}>
        <input name="brideName" defaultValue={wedding?.brideName ?? ''} placeholder="Bride name" />
        <input name="groomName" defaultValue={wedding?.groomName ?? ''} placeholder="Groom name" />
        <input name="weddingDate" defaultValue={wedding?.weddingDate ?? ''} placeholder="Wedding date e.g. 12 July 2025" />
        <input name="venueName" defaultValue={wedding?.venueName ?? ''} placeholder="Venue name" />
        <input className="wide" name="venueAddress" defaultValue={wedding?.venueAddress ?? ''} placeholder="Full venue address" />
        <input className="wide" name="mapUrl" defaultValue={wedding?.mapUrl ?? ''} placeholder="Google Maps URL" />
        <input className="wide" name="streamUrl" defaultValue={wedding?.streamUrl ?? ''} placeholder="Live stream URL (HLS .m3u8 / YouTube / Vimeo / MP4)" />
        <input className="wide" name="giftUrl" defaultValue={wedding?.giftUrl ?? ''} placeholder="PayPal gift URL" />
        <input className="wide" name="liveTitle" defaultValue={wedding?.liveTitle ?? ''} placeholder="Live broadcast title (e.g. Nikkah ceremony — live)" />
        <select name="liveIsActive" defaultValue={String(wedding?.liveIsActive) === 'true' ? 'true' : 'false'}>
          <option value="false">⚪ Not live</option>
          <option value="true">🔴 LIVE now — show banner on site & app</option>
        </select>
        <button className="primary-button"><Save size={17} />Save settings</button>
      </form>
    </section>
  );
}
