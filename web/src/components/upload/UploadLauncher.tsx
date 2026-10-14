'use client';

import { Images, Video, X } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { UploadSheet } from '@/components/memories/UploadSheet';
import type { WeddingEvent } from '@/lib/types';

/** Same accept list the upload form uses, so a file that can be submitted from
 *  the home page can be submitted from here. It starts with image/*,video/*
 *  and adds the extensions some Android file managers need to volunteer. */
const ACCEPT = 'image/*,video/*,.heic,.heif,.webp,.avif,.bmp,.tiff,.tif,.gif,.3gp,.3g2,.mov,.mkv,.wmv,.flv,.mts,.m2ts';
const IMAGE_ACCEPT = 'image/*,.heic,.heif,.webp,.avif,.bmp,.tiff,.tif,.gif';
const VIDEO_ACCEPT = 'video/*,.mov,.mp4,.m4v,.3gp,.3g2';

function isAppleTouchDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

type LauncherValue = {
  /** Opens the device picker. Must be called straight from a click handler. */
  open: (contentType?: 'post' | 'story') => void;
  /** Kept for callers that read capability state; events are now optional. */
  blocked: boolean;
};

const LauncherContext = createContext<LauncherValue | null>(null);

/** Every entry point calls this, so all of them behave identically. */
export function useUploadLauncher(): LauncherValue {
  const value = useContext(LauncherContext);
  if (!value) throw new Error('useUploadLauncher must be used inside <UploadLauncherProvider>');
  return value;
}

/**
 * Picker-first uploading, as on Facebook: tap, the device gallery opens, and
 * the sheet only appears afterwards, already holding the chosen files and
 * opened at the name + per-file tagging step.
 *
 * The one thing that must not change: `input.click()` is called synchronously
 * inside the click handler. Safari and iOS only allow a file picker to open
 * from a live user gesture, and anything awaited before the call — a fetch, a
 * state update that suspends, even a microtask — loses that gesture and the
 * picker silently never opens.
 *
 * Event tagging is optional, so a missing event list never blocks the picker.
 * Picking nothing does nothing at all.
 */
export function UploadLauncherProvider({
  events,
  eventsFailed = false,
  onUploaded,
  children,
}: {
  events: WeddingEvent[];
  eventsFailed?: boolean;
  onUploaded?: () => void;
  children: ReactNode;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const intentRef = useRef<'post' | 'story'>('post');
  // null = closed. An object = the sheet is open with files and their chosen destination.
  const [pending, setPending] = useState<{ files: File[]; contentType: 'post' | 'story' } | null>(null);
  const [applePickerChoice, setApplePickerChoice] = useState(false);
  const [pickerMessage, setPickerMessage] = useState('');
  const open = useCallback((contentType: 'post' | 'story' = 'post') => {
    // No await, no fetch, no async anything above this line.
    intentRef.current = contentType;
    setPickerMessage('');
    if (isAppleTouchDevice()) {
      setApplePickerChoice(true);
      return;
    }
    inputRef.current?.click();
  }, []);

  const receiveFiles = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(event.target.files ?? []);
    // Cleared straight away so picking the same file twice still fires.
    event.target.value = '';
    setApplePickerChoice(false);
    if (picked.length === 0) {
      setPickerMessage('No file was received. On iPhone, choose Photos or Videos and try again.');
      return;
    }
    setPickerMessage('');
    setPending({ files: picked, contentType: intentRef.current });
  }, []);

  const pickerCancelled = useCallback(() => {
    setApplePickerChoice(false);
    setPickerMessage('No file was received. If you selected a video, tap Retry and choose Videos.');
  }, []);

  useEffect(() => {
    const inputs = [inputRef.current, imageInputRef.current, videoInputRef.current].filter(
      (input): input is HTMLInputElement => input !== null,
    );
    inputs.forEach((input) => input.addEventListener('cancel', pickerCancelled));
    return () => inputs.forEach((input) => input.removeEventListener('cancel', pickerCancelled));
  }, [pickerCancelled]);

  function openApplePicker(ref: typeof imageInputRef) {
    // This click remains synchronous inside the choice-button gesture. Moving
    // it behind an await breaks the native picker on iOS Safari.
    ref.current?.click();
    setApplePickerChoice(false);
  }

  const value = useMemo<LauncherValue>(() => ({ open, blocked: false }), [open]);

  return (
    <LauncherContext.Provider value={value}>
      {children}

      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ACCEPT}
        style={{ display: 'none' }}
        tabIndex={-1}
        aria-hidden
        onChange={receiveFiles}
      />

      <input ref={imageInputRef} type="file" multiple accept={IMAGE_ACCEPT} style={{ display: 'none' }} tabIndex={-1} aria-hidden onChange={receiveFiles} />
      <input ref={videoInputRef} type="file" multiple accept={VIDEO_ACCEPT} style={{ display: 'none' }} tabIndex={-1} aria-hidden onChange={receiveFiles} />

      {applePickerChoice && (
        <div className="ios-media-choice-overlay" onClick={() => setApplePickerChoice(false)}>
          <section className="ios-media-choice" role="dialog" aria-modal="true" aria-labelledby="ios-media-choice-title" onClick={(event) => event.stopPropagation()}>
            <button type="button" className="ios-media-choice-close" aria-label="Close media choices" onClick={() => setApplePickerChoice(false)}><X /></button>
            <span>Share a memory</span>
            <h2 id="ios-media-choice-title">What would you like to choose?</h2>
            <p>Using a dedicated picker helps iPhone load videos correctly.</p>
            <div className="ios-media-choice-actions">
              <button type="button" onClick={() => openApplePicker(imageInputRef)}>
                <Images aria-hidden="true" />
                <strong>Photos</strong>
                <small>Choose one or more images</small>
              </button>
              <button type="button" onClick={() => openApplePicker(videoInputRef)}>
                <Video aria-hidden="true" />
                <strong>Videos</strong>
                <small>Choose one or more videos</small>
              </button>
            </div>
          </section>
        </div>
      )}

      {pickerMessage && (
        <div className="ios-picker-notice" role="status">
          <span>{pickerMessage}</span>
          <button type="button" onClick={() => { setPickerMessage(''); open(intentRef.current); }}>Retry</button>
          <button type="button" aria-label="Dismiss picker message" onClick={() => setPickerMessage('')}><X /></button>
        </div>
      )}

      {pending !== null && (
        <UploadSheet
          events={events}
          eventsFailed={eventsFailed}
          initialFiles={pending.files}
          contentType={pending.contentType}
          onClose={() => setPending(null)}
          onUploaded={() => onUploaded?.()}
        />
      )}
    </LauncherContext.Provider>
  );
}
