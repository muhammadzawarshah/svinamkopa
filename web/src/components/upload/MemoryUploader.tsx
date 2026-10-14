'use client';

import { CheckCircle2, Mic, Square, Trash2, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { API_URL, tenantHeaders } from '@/lib/config';
import { addMyUpload } from '@/lib/my-uploads';
import { t, type Lang } from '@/lib/i18n';
import { withRetry } from '@/lib/retry';
import { clearGuestMediaUpload, uploadGuestMedia } from '@/lib/resumable-upload';
import type { WeddingEvent } from '@/lib/types';

const ACCEPT = 'image/*,video/*,.heic,.heif,.webp,.avif,.bmp,.tiff,.tif,.gif,.3gp,.3g2,.mov,.mkv,.wmv,.flv,.mts,.m2ts';

/** One picked file and the event the guest tagged it with. */
type PickedFile = { file: File; eventId: string };

async function uploadVoiceNote(blob: Blob): Promise<string> {
  const extension = blob.type.includes('mp4') ? 'm4a' : blob.type.includes('ogg') ? 'ogg' : 'webm';
  const fd = new FormData();
  fd.append('file', new File([blob], `voice-note.${extension}`, { type: blob.type || 'audio/webm' }));
  const response = await withRetry(async () => {
    const result = await fetch(`${API_URL}/uploads/voice`, { method: 'POST', headers: tenantHeaders(), body: fd });
    if (!result.ok) throw new Error('Voice note upload failed');
    return result;
  });
  const uploaded = await response.json() as { url: string };
  return uploaded.url;
}

/** How a host remembers the guest's name between visits — the home page reads
 *  the access-gate cookie, the memories sheet uses localStorage. */
export type NameStore = { read: () => string; write?: (name: string) => void };

/** Photos are the default; anything with a video MIME type is sent as a video. */
function mediaTypeOf(file: File): 'photo' | 'video' {
  return file.type.startsWith('video/') || /\.(mp4|mov|m4v|3gp|3g2|webm|mkv|avi|wmv|flv|mts|m2ts|mpg|mpeg)$/i.test(file.name)
    ? 'video'
    : 'photo';
}

function uploadWorkerCount(files: PickedFile[]) {
  if (typeof navigator === 'undefined') return 1;
  const connection = (navigator as Navigator & {
    connection?: { effectiveType?: string; saveData?: boolean };
  }).connection;
  const constrainedNetwork = connection?.saveData
    || connection?.effectiveType === 'slow-2g'
    || connection?.effectiveType === '2g'
    || connection?.effectiveType === '3g';
  const hasLargeFile = files.some((entry) => entry.file.size > 25 * 1024 * 1024);
  return navigator.maxTouchPoints > 0 || constrainedNetwork || hasLargeFile ? 1 : 2;
}

/** Uploads one file and creates its moderation record. Returns the new id. */
async function uploadOne(
  file: File,
  guestName: string,
  caption: string,
  eventId: string | undefined,
  contentType: 'post' | 'story',
  postId: string,
  track: boolean,
  onProgress: (uploadedBytes: number) => void,
  voiceNoteUrl?: string,
): Promise<string | undefined> {
  // Retried on failure — a large photo/video upload over a flaky mobile
  // connection (iOS in particular) can drop mid-transfer.
  const uploaded = await uploadGuestMedia(file, onProgress);

  const createRes = await fetch(`${API_URL}/uploads`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...tenantHeaders() },
    body: JSON.stringify({
      guestName, caption, fileName: uploaded.fileName, mediaType: mediaTypeOf(file),
      contentType, postId, fileSizeBytes: uploaded.size, fileUrl: uploaded.url, eventId,
      voiceNoteUrl: mediaTypeOf(file) === 'photo' ? voiceNoteUrl : undefined,
      width: uploaded.width, height: uploaded.height, blurhash: uploaded.blurhash,
    }),
  });
  if (!createRes.ok) throw new Error('Could not publish ' + file.name);
  clearGuestMediaUpload(file);

  const created = await createRes.json().catch(() => null) as { id?: string } | null;
  if (track && created?.id) {
    addMyUpload({ id: created.id, guestName, caption, fileUrl: uploaded.url, fileName: uploaded.fileName, mediaType: mediaTypeOf(file), contentType });
  }
  return created?.id;
}

/**
 * The one guest upload flow. Both entry points render this: the home page
 * section (`layout="page"`) and the /memories sheet (`layout="sheet"`). They
 * differ only in chrome and in where the guest's name is remembered — the
 * upload rules themselves live here once so event tagging and submission
 * behave the same from every entry point.
 */
export function MemoryUploader({
  events,
  eventsFailed = false,
  initialEventId,
  initialFiles,
  contentType = 'post',
  lang = 'en',
  layout,
  className,
  header,
  withCaption = false,
  fixedGuestName,
  nameStore,
  trackMyUploads = false,
  submittedText,
  onUploaded,
}: {
  events: WeddingEvent[];
  /** When the event list cannot be fetched, tagging is disabled but uploading
   *  remains available because an event is optional. */
  eventsFailed?: boolean;
  initialEventId?: string;
  /** Files pre-picked by the device picker (picker-first flow). When present,
   *  the form opens already showing these files at the review step. */
  initialFiles?: File[];
  /** Public destination after moderation. */
  contentType?: 'post' | 'story';
  lang?: Lang;
  layout: 'page' | 'sheet';
  className?: string;
  header?: ReactNode;
  withCaption?: boolean;
  /** Saved profile name used by the memories sheet without showing a duplicate field. */
  fixedGuestName?: string;
  nameStore: NameStore;
  /** Remember the new id locally so the uploader can see their own pending memory. */
  trackMyUploads?: boolean;
  submittedText: (count: number) => string;
  onUploaded?: () => void;
}) {
  const nameRef = useRef<HTMLInputElement>(null);
  const captionRef = useRef<HTMLTextAreaElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recorderStreamRef = useRef<MediaStream | null>(null);
  const recorderTimerRef = useRef<number | null>(null);
  const submissionPostIdRef = useRef('');
  const voiceChunksRef = useRef<Blob[]>([]);
  const discardRecordingRef = useRef(false);
  const voicePreviewUrlRef = useRef('');
  const [files, setFiles] = useState<PickedFile[]>(() => {
    if (!initialFiles || initialFiles.length === 0) return [];
    return initialFiles.map((file) => ({ file, eventId: initialEventId ?? '' }));
  });
  // The event new files inherit. Seeded by the host (the /memories chapter
  // add-tile preselects its chapter) and otherwise set by the guest's first
  // pick, so the common case is chosen once and only exceptions are corrected.
  const [defaultEventId, setDefaultEventId] = useState(initialEventId ?? '');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{
    done: number;
    total: number;
    bytesDone: number;
    totalBytes: number;
  } | null>(null);
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState('');
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [voiceBlob, setVoiceBlob] = useState<Blob | null>(null);
  const [voicePreviewUrl, setVoicePreviewUrl] = useState('');
  const [voiceError, setVoiceError] = useState('');

  // Prefilled after mount by writing to the input, not via state: the cookie
  // and localStorage are browser-only, so a value read during render would not
  // match the server-rendered HTML.
  useEffect(() => {
    const saved = nameStore.read();
    if (saved && nameRef.current && !nameRef.current.value) nameRef.current.value = saved;
    // Runs once on mount; `nameStore` is a literal recreated on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => () => {
    if (recorderTimerRef.current !== null) window.clearInterval(recorderTimerRef.current);
    if (recorderRef.current?.state !== 'inactive') {
      discardRecordingRef.current = true;
      recorderRef.current?.stop();
    }
    recorderStreamRef.current?.getTracks().forEach((track) => track.stop());
    if (voicePreviewUrlRef.current) URL.revokeObjectURL(voicePreviewUrlRef.current);
  }, []);

  function clearRecorderTimer() {
    if (recorderTimerRef.current !== null) {
      window.clearInterval(recorderTimerRef.current);
      recorderTimerRef.current = null;
    }
  }

  function stopRecording(discard = false) {
    discardRecordingRef.current = discard;
    clearRecorderTimer();
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    recorderStreamRef.current?.getTracks().forEach((track) => track.stop());
    recorderStreamRef.current = null;
    setRecording(false);
  }

  function discardVoice() {
    stopRecording(true);
    setVoiceBlob(null);
    setRecordingSeconds(0);
    setVoiceError('');
    if (voicePreviewUrlRef.current) URL.revokeObjectURL(voicePreviewUrlRef.current);
    voicePreviewUrlRef.current = '';
    setVoicePreviewUrl('');
  }

  async function startRecording() {
    setVoiceError('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setVoiceError('Voice recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const supportedType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus']
        .find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = supportedType
        ? new MediaRecorder(stream, { mimeType: supportedType })
        : new MediaRecorder(stream);
      recorderRef.current = recorder;
      recorderStreamRef.current = stream;
      voiceChunksRef.current = [];
      discardRecordingRef.current = false;
      if (voicePreviewUrlRef.current) URL.revokeObjectURL(voicePreviewUrlRef.current);
      voicePreviewUrlRef.current = '';
      setVoicePreviewUrl('');
      setVoiceBlob(null);
      setRecordingSeconds(0);
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) voiceChunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        recorderStreamRef.current?.getTracks().forEach((track) => track.stop());
        recorderStreamRef.current = null;
        if (discardRecordingRef.current) return;
        const blob = new Blob(voiceChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size === 0) {
          setVoiceError('No voice was recorded. Please try again.');
          return;
        }
        const preview = URL.createObjectURL(blob);
        voicePreviewUrlRef.current = preview;
        setVoiceBlob(blob);
        setVoicePreviewUrl(preview);
      };
      recorder.start(500);
      setRecording(true);
      recorderTimerRef.current = window.setInterval(() => {
        setRecordingSeconds((current) => {
          if (current >= 59) {
            window.setTimeout(() => stopRecording(false), 0);
            return 60;
          }
          return current + 1;
        });
      }, 1000);
    } catch {
      setVoiceError('Microphone permission is required to record a voice note.');
    }
  }

  function removeFile(index: number) {
    const next = files.filter((_, i) => i !== index);
    setFiles(next);
    if (next.length === 0) submissionPostIdRef.current = '';
    if (next.length === 0 || next.some((entry) => mediaTypeOf(entry.file) === 'video')) discardVoice();
  }

  /** Tags one file. Every file carries its own event, so a batch that spans
   *  Haldi and the reception can be submitted correctly in one go.
   *
   *  The first pick in a batch also fills in every file still untagged, and
   *  becomes the default for files added later. Only files the guest has not
   *  answered for are touched — a correction never spreads. */
  function tagFile(index: number, value: string) {
    const seeding = defaultEventId === '' && value !== '';
    if (seeding) setDefaultEventId(value);
    setFiles((current) => current.map((entry, i) => {
      if (i === index) return { ...entry, eventId: value };
      if (seeding && entry.eventId === '') return { ...entry, eventId: value };
      return entry;
    }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = (fixedGuestName ?? nameRef.current?.value ?? '').trim();
    const caption = (captionRef.current?.value ?? '').trim();
    if (!name) { setSent(''); setMessage(t(lang, 'upload.nameMissing')); return; }
    if (files.length === 0) { setSent(''); setMessage(t(lang, 'upload.filesMissing')); return; }
    if (recording) { setSent(''); setMessage('Please stop the voice recording before submitting.'); return; }
    nameStore.write?.(name);

    setBusy(true); setSent(''); setMessage('');
    setProgress({
      done: 0,
      total: files.length,
      bytesDone: 0,
      totalBytes: files.reduce((total, entry) => total + entry.file.size, 0),
    });

    let voiceNoteUrl: string | undefined;
    if (voiceBlob) {
      try {
        voiceNoteUrl = await uploadVoiceNote(voiceBlob);
      } catch {
        setBusy(false);
        setProgress(null);
        setMessage('Your voice note could not be uploaded. Please try again.');
        return;
      }
    }

    // A two-worker pool shortens large iPhone batches without overwhelming a
    // mobile connection or holding every selected image in an active request.
    // Files from this submit share one post id. Keep it for partial-failure
    // retries; clear it only after the complete batch succeeds.
    const postId = submissionPostIdRef.current || crypto.randomUUID();
    submissionPostIdRef.current = postId;
    const submission = files;
    let succeeded = 0;
    const failedIndexes = new Set<number>();
    const failedReasons = new Map<number, string>();
    const progressByFile = new Map<number, number>();
    let nextIndex = 0;
    const uploadWorker = async () => {
      while (nextIndex < submission.length) {
        const index = nextIndex;
        nextIndex += 1;
        const entry = submission[index];
        try {
          await uploadOne(
            entry.file,
            name,
            caption,
            entry.eventId || undefined,
            contentType,
            postId,
            trackMyUploads,
            (uploadedBytes) => {
              progressByFile.set(index, Math.min(entry.file.size, uploadedBytes));
              const bytesDone = Array.from(progressByFile.values()).reduce((total, bytes) => total + bytes, 0);
              setProgress((current) => current ? { ...current, bytesDone } : current);
            },
            voiceNoteUrl,
          );
          progressByFile.set(index, entry.file.size);
          succeeded += 1;
        } catch (error) {
          failedIndexes.add(index);
          failedReasons.set(index, error instanceof Error ? error.message : 'Network upload failed');
        }
        setProgress((p) => (p ? { ...p, done: p.done + 1 } : p));
      }
    };
    const workers = Math.min(uploadWorkerCount(submission), submission.length);
    await Promise.all(Array.from({ length: workers }, () => uploadWorker()));

    const failed = submission.filter((_, index) => failedIndexes.has(index));

    setBusy(false);
    setProgress(null);
    setFiles(failed);

    if (succeeded > 0) {
      if (failed.length === 0) {
        submissionPostIdRef.current = '';
        // A new batch is a fresh decision — only a host-preselected event carries
        // over, never the last event this guest happened to pick.
        setDefaultEventId(initialEventId ?? '');
        if (captionRef.current) captionRef.current.value = '';
        discardVoice();
      }
      setSent(submittedText(succeeded));
      onUploaded?.();
    }
    if (failed.length > 0) {
      const firstReason = failedReasons.get(Array.from(failedIndexes)[0]);
      setMessage(
        failed.length + ' file' + (failed.length === 1 ? '' : 's')
        + ' could not be uploaded. ' + (firstReason || 'Please try again.'),
      );
    }
  }

  const isSheet = layout === 'sheet';
  const canChooseEvent = !eventsFailed && events.length > 0;
  const imagesOnly = files.length > 0 && files.every((entry) => mediaTypeOf(entry.file) === 'photo');

  const nameField = isSheet && fixedGuestName ? null : isSheet ? (
    <label className="mem-sheet-field">
      {t(lang, 'upload.name')}
      <input ref={nameRef} placeholder={t(lang, 'upload.name')} />
    </label>
  ) : (
    <input ref={nameRef} required name="guestName" placeholder={t(lang, 'upload.name')} />
  );

  const filePicker = (
    <label className="upload-control">
      <Upload size={17} />
      {files.length === 0
        ? t(lang, 'upload.choose')
        : `${files.length} file${files.length === 1 ? '' : 's'} selected — add more`}
      <input
        type="file"
        accept={ACCEPT}
        multiple
        disabled={busy}
        onChange={(e) => {
          const picked = Array.from(e.target.files ?? []).map((file) => ({ file, eventId: defaultEventId }));
          if (picked.some((entry) => mediaTypeOf(entry.file) === 'video')) discardVoice();
          // Appended to any earlier picks so the guest can add in batches.
          setFiles((current) => [...current, ...picked]);
          e.target.value = '';
        }}
      />
    </label>
  );

  const voiceRecorder = !imagesOnly ? null : (
    <section className={'upload-voice-recorder'} aria-label={'Optional voice note'}>
      <div className={'upload-voice-heading'}>
        <span><Mic size={17} /> Add your voice</span>
        <small>Optional · images only · up to 60 seconds</small>
      </div>
      {recording ? (
        <button className={'upload-voice-recording'} type={'button'} disabled={busy} onClick={() => stopRecording(false)}>
          <span className={'upload-voice-pulse'} aria-hidden />
          Recording {Math.floor(recordingSeconds / 60)}:{String(recordingSeconds % 60).padStart(2, '0')}
          <Square size={15} /> Stop
        </button>
      ) : voiceBlob && voicePreviewUrl ? (
        <div className={'upload-voice-preview'}>
          <audio src={voicePreviewUrl} controls loop preload={'metadata'} />
          <button type={'button'} disabled={busy} onClick={discardVoice} aria-label={'Delete voice recording'}>
            <Trash2 size={17} />
          </button>
        </div>
      ) : (
        <button className={'upload-voice-start'} type={'button'} disabled={busy} onClick={() => void startRecording()}>
          <Mic size={17} /> Record voice
        </button>
      )}
      {voiceError && <p className={'upload-voice-error'}>{voiceError}</p>}
    </section>
  );

  const fileList = files.length === 0 ? null : (
    <>
      {/* Visible label for the per-file selects below — the event question is
          never asked by an aria-label alone. */}
      <p className="upload-file-hint">{t(lang, 'upload.eventHeading')}</p>
      <ul className="upload-file-list">
      {files.map((entry, index) => (
        <li key={`${entry.file.name}-${index}`}>
          <span>{mediaTypeOf(entry.file) === 'video' ? '🎬' : '🖼️'} {entry.file.name}</span>
          <select
            value={entry.eventId}
            disabled={busy || !canChooseEvent}
            aria-label={`Event for ${entry.file.name}`}
            onChange={(e) => tagFile(index, e.target.value)}
          >
            <option value="">{t(lang, 'upload.eventPlaceholder')}</option>
            {events.map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}
          </select>
          <button type="button" aria-label={`Remove ${entry.file.name}`} disabled={busy} onClick={() => removeFile(index)}>
            <X size={15} />
          </button>
        </li>
      ))}
      </ul>
    </>
  );

  const uploadPercent = progress && progress.totalBytes > 0
    ? Math.min(100, Math.round((progress.bytesDone / progress.totalBytes) * 100))
    : 0;

  const submitButton = (
    <button className="primary-button" type="submit" disabled={busy}>
      <Upload size={18} />
      {busy && progress
        ? 'Uploading ' + progress.done + '/' + progress.total + ' · ' + uploadPercent + '%'
        : files.length > 1 ? `Publish ${files.length} memories` : t(lang, 'upload.submit')}
    </button>
  );

  return (
    <form className={className} onSubmit={submit}>
      {header}
      {isSheet ? nameField : (
        <div className="form-grid">
          {nameField}
          {filePicker}
          {voiceRecorder}
          {/* Caption is optional — guests can submit with just a name and media. */}
          {withCaption && (
            <textarea ref={captionRef} name="caption" placeholder={t(lang, 'upload.caption')} />
          )}
        </div>
      )}
      {isSheet && <>{filePicker}{voiceRecorder}</>}
      {fileList}
      {submitButton}
      {sent && <p className="success"><CheckCircle2 size={18} />{sent}</p>}
      {message && <p className="access-error">{message}</p>}
    </form>
  );
}
