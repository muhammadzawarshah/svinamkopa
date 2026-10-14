'use client';

import { FormEvent, useState } from 'react';
import { ImagePlus, Upload } from 'lucide-react';
import { FAMILY_SIDES } from '@/lib/family';

type MediaType = 'family' | 'gallery' | 'carousel';

/**
 * Add-item form for the sections that attach an image/video: family, gallery,
 * and the home slider. Picking a file uploads it and fills the media URL field.
 */
export function MediaForm({ type, onUpload, onSubmit }: {
  type: MediaType;
  onUpload: (file: File) => Promise<{ url: string }>;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const [url, setUrl] = useState('');
  const [uploading, setUploading] = useState(false);

  async function choose(file?: File) {
    if (!file) return;
    setUploading(true);
    try {
      setUrl((await onUpload(file)).url);
    } finally {
      setUploading(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    onSubmit(event);
    setUrl('');
  }

  return (
    <form className="editor-form" onSubmit={handleSubmit}>
      {type === 'family' && (
        <>
          <input name="name" placeholder="Full name" required />
          <input name="relation" placeholder="Relation e.g. Father, Sister, Uncle" required />
          <select name="side" defaultValue="" required>
            <option value="" disabled>Select family side…</option>
            {FAMILY_SIDES.map((side) => <option key={side} value={side}>{side}</option>)}
          </select>
          <input name="sortOrder" type="number" defaultValue="0" placeholder="Order" />
        </>
      )}

      {type === 'gallery' && (
        <>
          <input name="title" placeholder="Photo/video title" required />
          <input name="caption" placeholder="Caption" required />
          <select name="mediaType">
            <option value="photo">📷 Photo</option>
            <option value="video">🎥 Video</option>
          </select>
        </>
      )}

      {type === 'carousel' && (
        <>
          <input name="caption" placeholder="Slide caption (optional)" />
          <input name="sortOrder" type="number" defaultValue="0" placeholder="Order (0 = first)" />
        </>
      )}

      <input
        className="wide"
        name={type === 'gallery' ? 'mediaUrl' : 'imageUrl'}
        value={url}
        onChange={(event) => setUrl(event.target.value)}
        placeholder="Media URL (ya neeche se upload karein)"
        required
      />

      <label className="upload-control">
        <Upload size={17} />{uploading ? 'Uploading...' : 'Choose media'}
        <input
          type="file"
          accept={type === 'carousel' ? 'image/*' : 'image/*,video/*'}
          onChange={(event) => void choose(event.target.files?.[0])}
        />
      </label>

      <button className="primary-button">
        <ImagePlus size={17} />Add {type === 'family' ? 'member' : type === 'carousel' ? 'slide' : 'media'}
      </button>
    </form>
  );
}
