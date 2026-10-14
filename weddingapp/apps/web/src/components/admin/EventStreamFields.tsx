'use client';

import { useState } from 'react';
import { Upload } from 'lucide-react';

/**
 * Optional per-event streaming controls, shared by the create and edit forms:
 * a live link, a recording link (paste a VOD URL or upload an MP4 to our site),
 * and a "Live now" toggle.
 */
export function EventStreamFields({ defaults, onUpload }: {
  defaults?: { streamUrl?: string; recordingUrl?: string; isLive?: boolean };
  onUpload: (file: File) => Promise<{ url: string }>;
}) {
  const [recordingUrl, setRecordingUrl] = useState(defaults?.recordingUrl ?? '');
  const [uploading, setUploading] = useState(false);

  async function chooseFile(file?: File) {
    if (!file) return;
    setUploading(true);
    try {
      setRecordingUrl((await onUpload(file)).url);
    } finally {
      setUploading(false);
    }
  }

  return (
    <>
      <input
        className="wide"
        name="streamUrl"
        defaultValue={defaults?.streamUrl ?? ''}
        placeholder="🔴 Live stream link (YouTube/Vimeo) — optional"
      />
      <input
        className="wide"
        name="recordingUrl"
        value={recordingUrl}
        onChange={(event) => setRecordingUrl(event.target.value)}
        placeholder="▶ Recording link, ya neeche se MP4 upload karein — optional"
      />
      <label className="upload-control">
        <Upload size={16} />{uploading ? 'Uploading...' : 'Upload recording video'}
        <input type="file" accept="video/*" onChange={(event) => void chooseFile(event.target.files?.[0])} />
      </label>
      <select name="isLive" defaultValue={defaults?.isLive ? 'true' : 'false'}>
        <option value="false">Not live</option>
        <option value="true">🔴 Live now</option>
      </select>
    </>
  );
}
