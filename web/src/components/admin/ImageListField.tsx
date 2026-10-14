'use client';

import { useState } from 'react';
import { Upload, X } from 'lucide-react';
import { resolveMedia } from '@/lib/config';

/**
 * Manages a list of photo URLs: upload several at once, remove any, and the
 * first one is the cover (thumbnail) shown on the family card. Controlled — the
 * parent owns the array.
 */
export function ImageListField({ value, onChange, onUpload }: {
  value: string[];
  onChange: (urls: string[]) => void;
  onUpload: (file: File) => Promise<{ url: string }>;
}) {
  const [uploading, setUploading] = useState(false);

  async function choose(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const added: string[] = [];
      for (const file of Array.from(files)) added.push((await onUpload(file)).url);
      onChange([...value, ...added]);
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="image-list-grid">
      {value.map((url, index) => (
        <div className="image-thumb" key={`${url}-${index}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={resolveMedia(url)} alt={`Photo ${index + 1}`} />
          {index === 0 && <span className="image-thumb-badge">Cover</span>}
          <button type="button" aria-label="Remove photo" onClick={() => onChange(value.filter((_, i) => i !== index))}>
            <X size={13} />
          </button>
        </div>
      ))}
      <label className="image-add">
        <Upload size={16} />
        <span>{uploading ? 'Uploading…' : value.length ? 'Add more' : 'Add photos'}</span>
        <input
          type="file"
          accept="image/*,.heic,.heif,.webp,.avif,.bmp,.tiff,.tif,.gif"
          multiple
          onChange={(event) => { void choose(event.target.files); event.target.value = ''; }}
        />
      </label>
    </div>
  );
}
