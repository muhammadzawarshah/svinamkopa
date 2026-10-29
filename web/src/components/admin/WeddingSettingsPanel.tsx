'use client';

import { FormEvent, useState } from 'react';
import { Save, Settings2, Upload } from 'lucide-react';
import { BRANDING_UPDATED_EVENT } from '@/components/brand/WeddingLogo';
import { formToValues, type FormValues } from '@/lib/admin-api';
import { resolveMedia } from '@/lib/config';
import { PanelTitle } from './PanelTitle';
import { Field } from './Field';
import { RichTextField } from './RichTextField';
import { FormFlash, useFlash } from './FormFlash';

/**
 * A single image field for the hero: paste a URL or upload a file. The value
 * lives in a normal named input so it submits with the settings form.
 */
function HeroImageField({ name, label, hint, defaultValue, onUpload }: {
  name: string;
  label: string;
  hint: string;
  defaultValue: string;
  onUpload: (file: File) => Promise<{ url: string }>;
}) {
  const [url, setUrl] = useState(defaultValue);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  async function choose(file?: File) {
    if (!file) return;
    setUploading(true);
    setUploadError('');
    try {
      setUrl((await onUpload(file)).url);
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : 'Could not upload this image');
    } finally {
      setUploading(false);
    }
  }

  return (
    <>
      <Field label={label} hint={hint} wide>
        <input name={name} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Upload below, or paste an image URL" />
      </Field>
      <div className="wide hero-image-tools">
        <label className="upload-control">
          <Upload size={16} />{uploading ? 'Uploading…' : 'Upload image'}
          <input type="file" accept="image/*,.heic,.heif,.webp,.avif,.bmp,.tiff,.tif,.gif" onChange={(e) => void choose(e.target.files?.[0])} />
        </label>
        {name === 'logoUrl' && <button type="button" className="secondary-button" disabled={uploading || !url} onClick={() => setUrl('')}>Use organizer / original logo</button>}
        {uploadError && <p role="alert">{uploadError}</p>}
        {url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="hero-image-preview" src={resolveMedia(url)} alt={`${label} preview`} />
        )}
      </div>
    </>
  );
}

/** Core wedding details and external links (stream/gift/map) + home hero content. */
export function WeddingSettingsPanel({ wedding, onSave, onUpload }: {
  wedding: Record<string, string> | null;
  onSave: (values: FormValues) => Promise<boolean>;
  onUpload: (file: File) => Promise<{ url: string }>;
}) {
  const { flashing, flash } = useFlash();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await onSave(formToValues(event.currentTarget))) { window.dispatchEvent(new Event(BRANDING_UPDATED_EVENT)); flash(); }
  }

  return (
    <section className="admin-panel" id="settings">
      <PanelTitle
        eyebrow="Wedding settings"
        title="Core details & links"
        description="Your names, date and venue, plus the three photos that set the tone: the hero behind your website's opening screen, the framed couple photo on it, and the cover across the memories pages."
        icon={Settings2}
      />
      {flashing ? <FormFlash message="Settings saved" /> : (
      // Key by the loaded record so the form (and its fields, which seed their
      // initial value at mount) remounts once the wedding data arrives — otherwise
      // fields like the rich-text transport details stay blank on first load.
      <form key={wedding ? 'loaded' : 'loading'} className="editor-form" onSubmit={submit}>
        <HeroImageField name="logoUrl" label="Wedding logo"
          hint="Only shown on this wedding's pages and to its guests. Leave blank to use your organizer's logo, or the original logo."
          defaultValue={wedding?.logoUrl ?? ''} onUpload={onUpload} />
        <Field label="Bride's name" hint="First name of the bride. Also forms the hero title, e.g. Emma & John.">
          <input name="brideName" defaultValue={wedding?.brideName ?? ''} placeholder="e.g. Emma" />
        </Field>
        <Field label="Groom's name" hint="First name of the groom. Also forms the hero title, e.g. Emma & John.">
          <input name="groomName" defaultValue={wedding?.groomName ?? ''} placeholder="e.g. John" />
        </Field>
        <Field label="Wedding date" hint="Use YYYY-MM-DD. Moving the date keeps all wedding data and alerts the administrator.">
          <input name="weddingDate" defaultValue={wedding?.weddingDate ?? ''} placeholder="YYYY-MM-DD" />
        </Field>
        <Field label="Venue name" hint="Name of the main venue.">
          <input name="venueName" defaultValue={wedding?.venueName ?? ''} placeholder="e.g. Riga Palace Hall" />
        </Field>
        <Field label="Venue address" hint="Full address used for directions." wide>
          <input name="venueAddress" defaultValue={wedding?.venueAddress ?? ''} placeholder="Street, city, postcode" />
        </Field>
        <Field label="Venue website (optional)" hint="The venue's own website — shown as a link in the venue section." wide>
          <input name="venueUrl" defaultValue={wedding?.venueUrl ?? ''} placeholder="https://the-venue.com" />
        </Field>
        <Field label="Transport details" hint="Shown in the transport pop-up: buses, parking, timings. Use the toolbar to add headings, bold, links, or bullets." wide>
          <RichTextField name="transportDescription" defaultValue={wedding?.transportDescription ?? ''} placeholder="e.g. Free shuttle from Riga centre at 9:00 AM. Parking available on-site." rows={3} />
        </Field>
        <Field label="Google Maps link" hint="Paste the venue's Google Maps share URL." wide>
          <input name="mapUrl" defaultValue={wedding?.mapUrl ?? ''} placeholder="https://maps.google.com/..." />
        </Field>
        <Field label="Live stream URL" hint="Our stream server: /live-stream/<stream key>/index.m3u8 — or a YouTube, Vimeo, HLS .m3u8 or MP4 link." wide>
          <input name="streamUrl" defaultValue={wedding?.streamUrl ?? ''} placeholder="/live-stream/our-wedding/index.m3u8" />
        </Field>
        <Field label="Live broadcast title" hint="Heading shown above the live player." wide>
          <input name="liveTitle" defaultValue={wedding?.liveTitle ?? ''} placeholder="e.g. Wedding ceremony — live" />
        </Field>
        <Field label="Live status" hint="Turn on only while streaming — shows the LIVE banner on the site and app.">
          <select name="liveIsActive" defaultValue={String(wedding?.liveIsActive) === 'true' ? 'true' : 'false'}>
            <option value="false">Not live</option>
            <option value="true">LIVE now — show banner on site &amp; app</option>
          </select>
        </Field>

        <p className="settings-group-title">Home hero (top of the website)</p>
        <Field label="Hero label" hint="Small text above the couple's names at the very top of the site.">
          <input name="heroEyebrow" defaultValue={wedding?.heroEyebrow ?? ''} placeholder="e.g. Passport Invitation" />
        </Field>
        <Field label="Hero button label" hint="Text on the main button in the hero.">
          <input name="heroCtaLabel" defaultValue={wedding?.heroCtaLabel ?? ''} placeholder="e.g. Begin the journey" />
        </Field>
        <Field label="Hero tagline" hint="The welcome sentence shown under the couple's names." wide>
          <textarea name="heroTagline" defaultValue={wedding?.heroTagline ?? ''} placeholder="e.g. A celebration of two families, one journey, and every guest joining us." rows={2} />
        </Field>
        <HeroImageField
          name="heroBackgroundUrl"
          label="Hero background photo"
          hint="Full-width photo behind the hero. Leave blank to keep the default."
          defaultValue={wedding?.heroBackgroundUrl ?? ''}
          onUpload={onUpload}
        />
        <HeroImageField
          name="heroPhotoUrl"
          label="Hero couple photo"
          hint="Framed photo of the couple shown in the hero. Leave blank to keep the default."
          defaultValue={wedding?.heroPhotoUrl ?? ''}
          onUpload={onUpload}
        />

        <p className="settings-group-title">Memories page</p>
        <p className="wide panel-note" style={{ marginTop: -4 }}>
          This controls the large cover image at the top of your private Memories feed. The feed name uses the couple names above, while events from the Itinerary section become its category tabs.
        </p>
        <HeroImageField
          name="memoriesCoverUrl"
          label="Memories cover photo"
          hint="Wide image shown at the top of the Memories, Photos and Reels pages. Leave blank to use the first shared memory instead."
          defaultValue={wedding?.memoriesCoverUrl ?? ''}
          onUpload={onUpload}
        />

        <button className="primary-button"><Save size={17} />Save settings</button>
      </form>
      )}
    </section>
  );
}
