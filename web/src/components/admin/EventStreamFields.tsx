'use client';

import { useState } from 'react';
import { Upload } from 'lucide-react';
import { Field } from './Field';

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
      <Field label="Live stream link (optional)" hint="Our stream server (/live-stream/<stream key>/index.m3u8), or a YouTube, Vimeo or HLS link." wide>
        <input
          name="streamUrl"
          defaultValue={defaults?.streamUrl ?? ''}
          placeholder="/live-stream/ceremony/index.m3u8"
        />
      </Field>
      <Field label="Recording link (optional)" hint="Paste a video URL, or upload an MP4 below." wide>
        <input
          name="recordingUrl"
          value={recordingUrl}
          onChange={(event) => setRecordingUrl(event.target.value)}
          placeholder="https://... or upload below"
        />
      </Field>
      <label className="upload-control">
        <Upload size={16} />{uploading ? 'Uploading...' : 'Upload recording video'}
        <input type="file" accept="video/*,.mov,.3gp,.3g2,.mkv,.wmv,.flv,.mts,.m2ts" onChange={(event) => void chooseFile(event.target.files?.[0])} />
      </label>
      <Field label="Live now" hint="Mark this event as currently streaming.">
        <select name="isLive" defaultValue={defaults?.isLive ? 'true' : 'false'}>
          <option value="false">Not live</option>
          <option value="true">Live now</option>
        </select>
      </Field>
    </>
  );
}
