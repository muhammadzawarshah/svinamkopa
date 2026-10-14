'use client';

import { FormEvent, useState } from 'react';
import { ImagePlus, Upload } from 'lucide-react';
import { FAMILY_SIDES } from '@/lib/family';
import { formToValues, type FormValues } from '@/lib/admin-api';
import type { Item } from '@/lib/types';
import { Field } from './Field';
import { FormFlash, useFlash } from './FormFlash';
import { RichTextField } from './RichTextField';

type MediaType = 'family' | 'gallery' | 'carousel';

/**
 * Where each kind of upload actually appears for a guest.
 *
 * The old hint only explained how the field gets filled in, which is the one
 * thing the person is already doing. What they cannot see from the admin is
 * which page their photo will turn up on.
 */
const WHERE_IT_APPEARS: Record<MediaType, string> = {
  family: "This person's photo on the Family page. Add several and the first one is their cover.",
  gallery: 'The Gallery page. Tag an event below and it also joins that event\'s chapter in the memories album.',
  carousel: 'A slide in the rotating banner at the very top of your website\'s home page.',
};
type UploadMeta = { width?: number; height?: number; blurhash?: string };

/**
 * Add-item form for the sections that attach an image/video: family, gallery,
 * and the home slider. Picking a file uploads it and fills the media URL field.
 * `events` (gallery only) lets an admin tag the photo to a wedding event, so
 * it also shows in that event's chapter on the memories album page.
 */
export function MediaForm({ type, events = [], onUpload, onSubmit }: {
  type: MediaType;
  events?: Item[];
  onUpload: (file: File) => Promise<{ url: string } & UploadMeta>;
  onSubmit: (values: FormValues) => Promise<boolean>;
}) {
  const [url, setUrl] = useState('');
  const [meta, setMeta] = useState<UploadMeta>({});
  const [uploading, setUploading] = useState(false);
  const { flashing, flash } = useFlash();

  async function choose(file?: File) {
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await onUpload(file);
      setUrl(uploaded.url);
      setMeta({ width: uploaded.width, height: uploaded.height, blurhash: uploaded.blurhash });
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    // width/height/blurhash aren't form fields — merge them in from the upload response.
    const values = { ...formToValues(form), ...meta } as FormValues;
    if (await onSubmit(values)) {
      form.reset();
      setUrl('');
      setMeta({});
      flash();
    }
  }

  if (flashing) return <FormFlash />;

  return (
    <form className="editor-form" onSubmit={handleSubmit}>
      {type === 'family' && (
        <>
          <Field label="Full name" hint="Member's name as guests should see it.">
            <input name="name" placeholder="e.g. John Smith" required />
          </Field>
          <Field label="Relation" hint="How they relate to the couple.">
            <input name="relation" placeholder="e.g. Father, Sister, Uncle" required />
          </Field>
          <Field label="Family side" hint="Groom's, Bride's, or Couple — sets which section they appear in.">
            <select name="side" defaultValue="" required>
              <option value="" disabled>Select family side…</option>
              {FAMILY_SIDES.map((side) => <option key={side} value={side}>{side}</option>)}
            </select>
          </Field>
          <Field label="Display order" hint="Lower numbers show first.">
            <input name="sortOrder" type="number" defaultValue="0" placeholder="0" />
          </Field>
          <Field label="Description (optional)" hint="Shown beside the photo when a guest opens it — style it with the toolbar." wide>
            <RichTextField name="description" placeholder="e.g. Emma's grandmother, the heart of every family gathering." rows={3} />
          </Field>
        </>
      )}

      {type === 'gallery' && (
        <>
          <Field label="Title" hint="Short title for this photo or video.">
            <input name="title" placeholder="e.g. First dance" required />
          </Field>
          <Field label="Caption" hint="Shown under the media — style it with the toolbar." wide>
            <RichTextField name="caption" placeholder="e.g. A magical evening" rows={2} />
          </Field>
          <Field label="Media type" hint="Choose whether this is a photo or a video.">
            <select name="mediaType">
              <option value="photo">Photo</option>
              <option value="video">Video</option>
            </select>
          </Field>
          {events.length > 0 && (
            <Field label="Event (optional)" hint="Also shows this photo in that event's chapter on the memories page.">
              <select name="eventId" defaultValue="">
                <option value="">No specific event</option>
                {events.map((event) => <option key={String(event.id)} value={String(event.id)}>{String(event.title)}</option>)}
              </select>
            </Field>
          )}
        </>
      )}

      {type === 'carousel' && (
        <>
          <Field label="Slide caption (optional)" hint="Text overlaid on the slide.">
            <input name="caption" placeholder="e.g. Welcome to our wedding" />
          </Field>
          <Field label="Display order" hint="Lower numbers show first (0 = first).">
            <input name="sortOrder" type="number" defaultValue="0" placeholder="0" />
          </Field>
        </>
      )}

      <Field label="Media URL" hint={`${WHERE_IT_APPEARS[type]} Auto-filled when you upload below, or paste a link.`} wide>
        <input
          name={type === 'gallery' ? 'mediaUrl' : 'imageUrl'}
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="https://... or use Choose media below"
          required
        />
      </Field>

      <label className="upload-control">
        <Upload size={17} />{uploading ? 'Uploading...' : 'Choose media'}
        <input
          type="file"
          accept={type === 'carousel'
            ? 'image/*,.heic,.heif,.webp,.avif,.bmp,.tiff,.tif,.gif'
            : 'image/*,video/*,.heic,.heif,.webp,.avif,.bmp,.tiff,.tif,.gif,.3gp,.3g2,.mov,.mkv,.wmv,.flv,.mts,.m2ts'}
          onChange={(event) => void choose(event.target.files?.[0])}
        />
      </label>

      <button className="primary-button">
        <ImagePlus size={17} />Add {type === 'family' ? 'member' : type === 'carousel' ? 'slide' : 'media'}
      </button>
    </form>
  );
}
