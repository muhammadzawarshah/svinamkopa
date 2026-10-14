'use client';

import { CheckCircle2, Upload } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { API_URL } from '@/lib/config';
import { addMyUpload } from '@/lib/my-uploads';

const API = API_URL;

export function UploadForm() {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const guestName = data.get('guestName')?.toString().trim() ?? '';
    const caption = data.get('caption')?.toString().trim() ?? '';
    const mediaType = data.get('mediaType')?.toString() ?? 'photo';

    if (!file) { setSent(false); setMessage('Pehle apni photo ya video choose karein.'); return; }

    setBusy(true); setSent(false); setMessage('');
    try {
      // 1) Upload the actual file so an admin can preview it before approving.
      const fd = new FormData();
      fd.append('file', file);
      const uploadRes = await fetch(`${API}/uploads/file`, { method: 'POST', body: fd });
      if (!uploadRes.ok) throw new Error('File upload failed');
      const uploaded = await uploadRes.json() as { url: string; fileName: string; size: number };

      // 2) Create the moderation record pointing at the uploaded file.
      const createRes = await fetch(`${API}/uploads`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guestName, caption, fileName: uploaded.fileName, mediaType, fileSizeBytes: uploaded.size, fileUrl: uploaded.url }),
      });
      if (!createRes.ok) throw new Error('Could not submit memory');

      // Remember this upload on the guest's own device so they can see it
      // (as "pending") until an admin approves it for everyone.
      const created = await createRes.json().catch(() => null) as { id?: string } | null;
      if (created?.id) {
        addMyUpload({ id: created.id, guestName, caption, fileUrl: uploaded.url, fileName: uploaded.fileName, mediaType });
      }

      form.reset();
      setFile(null);
      setSent(true);
      setMessage('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Submission failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="upload-form" onSubmit={submit}>
      <div>
        <span className="eyebrow">Guest memories</span>
        <h2>Share your perspective</h2>
        <p>Send a photo or video for organizer approval. Approved memories join the gallery after the wedding.</p>
      </div>
      <div className="form-grid">
        <input required name="guestName" placeholder="Your name" />
        <select name="mediaType" defaultValue="photo">
          <option value="photo">Photo</option>
          <option value="video">Video</option>
        </select>
        <label className="upload-control">
          <Upload size={17} />{file ? file.name : 'Choose photo / video'}
          <input type="file" accept="image/*,video/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
        <textarea required name="caption" placeholder="Tell us about this moment" />
      </div>
      <button className="primary-button" disabled={busy}>
        <Upload size={18} />{busy ? 'Uploading...' : 'Submit for approval'}
      </button>
      {sent && <p className="success"><CheckCircle2 size={18} />Submitted to the moderation queue.</p>}
      {message && <p className="access-error">{message}</p>}
    </form>
  );
}
