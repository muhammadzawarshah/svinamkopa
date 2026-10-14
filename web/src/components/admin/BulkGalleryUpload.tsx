'use client';

import { Upload, X, CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import type { FormValues } from '@/lib/admin-api';

const ACCEPT = 'image/*,video/*,.heic,.heif,.webp,.avif,.bmp,.tiff,.tif,.gif,.3gp,.3g2,.mov,.mkv,.wmv,.flv,.mts,.m2ts';

/** Titles are required by the gallery form; default to the file name minus its extension. */
function titleFromFileName(name: string): string {
  return name.replace(/\.[^./]+$/, '') || name;
}

function mediaTypeOf(file: File): 'photo' | 'video' {
  return file.type.startsWith('video/') ? 'video' : 'photo';
}

/**
 * Upload many gallery files at once (hundreds of full-HD photos in one go),
 * instead of the single-file "Choose media" picker above. Each file is
 * uploaded and added one at a time so a slow connection or one bad file
 * doesn't block the rest.
 */
export function BulkGalleryUpload({ onUpload, onBulkCreate }: {
  onUpload: (file: File) => Promise<{ url: string }>;
  onBulkCreate: (items: FormValues[], onProgress: (done: number, total: number) => void) => Promise<{ succeeded: number; failed: number }>;
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState('');

  function removeFile(index: number) {
    setFiles((current) => current.filter((_, i) => i !== index));
  }

  async function startUpload() {
    if (files.length === 0) return;
    setBusy(true);
    setResult('');
    setProgress({ done: 0, total: files.length });

    const items: FormValues[] = [];
    let uploadFailed = 0;
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        const uploaded = await onUpload(file);
        items.push({ title: titleFromFileName(file.name), caption: '', mediaType: mediaTypeOf(file), mediaUrl: uploaded.url });
      } catch {
        uploadFailed += 1;
      }
      setProgress({ done: i + 1, total: files.length });
    }

    const { succeeded, failed: createFailed } = items.length > 0
      ? await onBulkCreate(items, () => {})
      : { succeeded: 0, failed: 0 };

    setBusy(false);
    setProgress(null);
    const failed = uploadFailed + createFailed;
    setResult(failed === 0
      ? `${succeeded} file${succeeded === 1 ? '' : 's'} added to the gallery.`
      : `${succeeded} added, ${failed} failed — try re-adding the failed ones.`);
    setFiles([]);
  }

  return (
    <div className="bulk-gallery-upload">
      <label className="upload-control">
        <Upload size={17} />
        {files.length === 0 ? 'Bulk upload (select many files)' : `${files.length} file${files.length === 1 ? '' : 's'} selected — add more`}
        <input
          type="file"
          accept={ACCEPT}
          multiple
          disabled={busy}
          onChange={(e) => {
            const picked = Array.from(e.target.files ?? []);
            setFiles((current) => [...current, ...picked]);
            e.target.value = '';
          }}
        />
      </label>

      {files.length > 0 && (
        <ul className="upload-file-list">
          {files.map((file, index) => (
            <li key={`${file.name}-${index}`}>
              <span>{mediaTypeOf(file) === 'video' ? '🎬' : '🖼️'} {file.name}</span>
              <button type="button" aria-label={`Remove ${file.name}`} onClick={() => removeFile(index)} disabled={busy}>
                <X size={15} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {files.length > 0 && (
        <button type="button" className="primary-button" onClick={() => void startUpload()} disabled={busy}>
          <Upload size={18} />
          {busy && progress ? `Uploading ${progress.done}/${progress.total}...` : `Add ${files.length} to gallery`}
        </button>
      )}

      {result && <p className="success"><CheckCircle2 size={18} />{result}</p>}
    </div>
  );
}
