'use client';

import { Camera, Pencil, Save, Trash2, UserRound } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { UploadLauncherProvider } from '@/components/upload/UploadLauncher';
import { API_URL, resolveMedia, tenantHeaders } from '@/lib/config';
import { getMyUploads, type MyUpload } from '@/lib/my-uploads';
import type { GuestUpload, WeddingEvent } from '@/lib/types';
import { BottomNav } from './chrome';
import { TopBar } from './TopBar';

const PROFILE_KEY = 'wedding_guest_profile';
const UPLOAD_NAME_KEY = 'wedding_memories_guest_name';
const PROFILE_UPDATED_EVENT = 'wedding-profile-updated';

type GuestProfile = { displayName: string; email: string; bio: string; avatarDataUrl: string };
type OwnedUpload = MyUpload & { status: string; createdAt?: string };

function cookieValue(name: string): string {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : '';
}

function readProfile(): GuestProfile | null {
  try {
    const parsed = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? 'null') as GuestProfile | null;
    if (!parsed?.displayName?.trim()) return null;
    return {
      displayName: parsed.displayName.trim(),
      email: parsed.email?.trim() ?? '',
      bio: parsed.bio?.trim() ?? '',
      avatarDataUrl: parsed.avatarDataUrl?.startsWith('data:image/') ? parsed.avatarDataUrl : '',
    };
  } catch {
    return null;
  }
}

async function resizeProfileImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Please choose an image file.');
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = document.createElement('img');
    image.src = objectUrl;
    await image.decode();
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    if (!side) throw new Error('This image could not be read.');
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 480;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This image could not be prepared.');
    context.drawImage(
      image,
      (image.naturalWidth - side) / 2,
      (image.naturalHeight - side) / 2,
      side,
      side,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    return canvas.toDataURL('image/jpeg', .82);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function refreshOwnedUpload(upload: MyUpload): Promise<OwnedUpload> {
  try {
    const response = await fetch(`${API_URL}/uploads/${encodeURIComponent(upload.id)}`, {
      headers: tenantHeaders(),
      cache: 'no-store',
    });
    if (!response.ok) return { ...upload, status: 'unavailable' };
    const latest = (await response.json()) as GuestUpload;
    return {
      ...upload,
      guestName: latest.guestName || upload.guestName,
      caption: latest.caption ?? upload.caption,
      fileName: latest.fileName || upload.fileName,
      fileUrl: latest.fileUrl ?? upload.fileUrl,
      mediaType: latest.mediaType || upload.mediaType,
      status: latest.status || 'pending',
      createdAt: latest.createdAt,
    };
  } catch {
    return { ...upload, status: 'unavailable' };
  }
}

function statusLabel(status: string): string {
  if (status === 'approved' || status === 'pending') return 'Published';
  if (status === 'rejected') return 'Hidden';
  if (status === 'unavailable') return 'Unavailable';
  return 'Published';
}

export function ProfileApp({
  events,
  eventsFailed,
  coupleNames,
  maskedAddress,
}: {
  events: WeddingEvent[];
  eventsFailed: boolean;
  coupleNames: string;
  maskedAddress: string;
}) {
  const [profile, setProfile] = useState<GuestProfile | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftEmail, setDraftEmail] = useState('');
  const [draftBio, setDraftBio] = useState('');
  const [draftAvatar, setDraftAvatar] = useState('');
  const [profileError, setProfileError] = useState('');
  const [preparingImage, setPreparingImage] = useState(false);
  const [editing, setEditing] = useState(false);
  const [ready, setReady] = useState(false);
  const [uploads, setUploads] = useState<OwnedUpload[]>([]);
  const monogram = useMemo(() => {
    const parts = coupleNames.split(/\s+and\s+/i);
    return parts.length > 1 ? `${parts[0][0] ?? ''}&${parts[1][0] ?? ''}`.toUpperCase() : coupleNames.slice(0, 2).toUpperCase();
  }, [coupleNames]);
  const visibleName = editing ? draftName : profile?.displayName ?? '';
  const visibleAvatar = editing ? draftAvatar : profile?.avatarDataUrl ?? '';
  const initials = visibleName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();

  useEffect(() => {
    let cancelled = false;
    const storedProfile = readProfile();
    const knownName = storedProfile?.displayName ?? cookieValue('wedding_guest_name') ?? '';
    const owned = getMyUploads();

    Promise.resolve().then(() => {
      if (cancelled) return;
      setProfile(storedProfile);
      setDraftName(knownName);
      setDraftEmail(storedProfile?.email ?? '');
      setDraftBio(storedProfile?.bio ?? '');
      setDraftAvatar(storedProfile?.avatarDataUrl ?? '');
      setEditing(!storedProfile);
      setReady(true);
    });
    void Promise.all(owned.map(refreshOwnedUpload)).then((items) => {
      if (!cancelled) setUploads(items);
    });
    return () => { cancelled = true; };
  }, []);

  function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const displayName = draftName.trim();
    const email = draftEmail.trim().toLowerCase();
    if (displayName.length < 2) return;
    const next = { displayName, email, bio: draftBio.trim().slice(0, 240), avatarDataUrl: draftAvatar };
    setProfileError('');
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(next));
      localStorage.setItem(UPLOAD_NAME_KEY, displayName);
      window.dispatchEvent(new Event(PROFILE_UPDATED_EVENT));
      document.cookie = `wedding_guest_name=${encodeURIComponent(displayName)}; Max-Age=2592000; Path=/; SameSite=Lax`;
      setProfile(next);
      setDraftName(next.displayName);
      setDraftEmail(next.email);
      setDraftBio(next.bio);
      setDraftAvatar(next.avatarDataUrl);
      setEditing(false);
    } catch {
      setProfileError('Your profile could not be saved in this browser.');
    }
  }

  async function chooseProfileImage(file?: File) {
    if (!file) return;
    setPreparingImage(true);
    setProfileError('');
    try {
      setDraftAvatar(await resizeProfileImage(file));
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : 'The profile image could not be prepared.');
    } finally {
      setPreparingImage(false);
    }
  }

  return (
    <UploadLauncherProvider events={events} eventsFailed={eventsFailed}>
      <TopBar monogram={monogram} initials={initials || 'YO'} activeSection="profile" onUploadApproved={() => undefined} />

      <main className="guest-profile-shell">
        <section className="guest-profile-card">
          <div className="guest-profile-avatar" aria-hidden>
            {visibleAvatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={visibleAvatar} alt="" />
            ) : (
              initials || <UserRound />
            )}
          </div>

          {!ready ? (
            <p className="guest-profile-loading">Loading your profile...</p>
          ) : profile && !editing ? (
            <div className="guest-profile-summary">
              <span className="guest-profile-eyebrow">Your profile</span>
              <h1>{profile.displayName}</h1>
              {profile.email && <a className="guest-profile-email" href={`mailto:${profile.email}`}>{profile.email}</a>}
              {profile.bio && <p>{profile.bio}</p>}
              <small>Device: {maskedAddress}</small>
              <button
                type="button"
                onClick={() => {
                  setDraftName(profile.displayName);
                  setDraftEmail(profile.email);
                  setDraftBio(profile.bio);
                  setDraftAvatar(profile.avatarDataUrl);
                  setProfileError('');
                  setEditing(true);
                }}
              >
                <Pencil /> Edit profile
              </button>
            </div>
          ) : (
            <form className="guest-profile-form" onSubmit={saveProfile}>
              <span className="guest-profile-eyebrow">Profile not completed</span>
              <h1>{maskedAddress}</h1>
              <p>Add your name and any details you would like to share.</p>
              <div className="guest-profile-photo-field">
                <label>
                  <Camera />
                  {preparingImage ? 'Preparing image...' : draftAvatar ? 'Change profile image' : 'Add profile image'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    disabled={preparingImage}
                    onChange={(event) => {
                      void chooseProfileImage(event.target.files?.[0]);
                      event.target.value = '';
                    }}
                  />
                </label>
                {draftAvatar && (
                  <button type="button" onClick={() => setDraftAvatar('')}>
                    <Trash2 /> Remove image
                  </button>
                )}
              </div>
              <label>
                Display name
                <input
                  value={draftName}
                  onChange={(event) => setDraftName(event.target.value)}
                  minLength={2}
                  maxLength={80}
                  placeholder="Your name"
                  required
                />
              </label>
              <label>
                Email
                <input
                  type="email"
                  value={draftEmail}
                  onChange={(event) => setDraftEmail(event.target.value)}
                  maxLength={160}
                  placeholder="you@example.com"
                  autoComplete="email"
                />
              </label>
              <label className="wide">
                Short bio
                <textarea
                  value={draftBio}
                  onChange={(event) => setDraftBio(event.target.value)}
                  maxLength={240}
                  rows={3}
                  placeholder="Tell everyone a little about yourself"
                />
              </label>
              {profileError && <p className="guest-profile-error" role="alert">{profileError}</p>}
              <div className="guest-profile-form-actions">
                {profile && (
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => {
                      setDraftName(profile.displayName);
                      setDraftEmail(profile.email);
                      setDraftBio(profile.bio);
                      setDraftAvatar(profile.avatarDataUrl);
                      setProfileError('');
                      setEditing(false);
                    }}
                  >
                    Cancel
                  </button>
                )}
                <button type="submit" disabled={preparingImage}><Save /> Save profile</button>
              </div>
            </form>
          )}
        </section>

        <section className="guest-upload-section">
          <header>
            <div>
              <span className="guest-profile-eyebrow">Your memories</span>
              <h2>Uploaded files</h2>
            </div>
            <strong>{uploads.length}</strong>
          </header>

          {ready && uploads.length === 0 ? (
            <div className="guest-upload-empty">
              <strong>No uploads from this browser yet</strong>
              <span>New photos and videos you publish will appear here immediately.</span>
            </div>
          ) : (
            <div className="guest-upload-grid">
              {uploads.map((upload) => {
                const mediaUrl = resolveMedia(upload.fileUrl);
                return (
                  <article className="guest-upload-card" key={upload.id}>
                    <div className="guest-upload-media">
                      {upload.mediaType === 'video' ? (
                        <video src={mediaUrl} controls playsInline preload="metadata" />
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={mediaUrl} alt={upload.caption || upload.fileName} loading="lazy" />
                      )}
                      <span className={`guest-upload-status ${upload.status}`}>{statusLabel(upload.status)}</span>
                    </div>
                    <div className="guest-upload-details">
                      <strong>{upload.fileName}</strong>
                      {upload.caption && <p>{upload.caption}</p>}
                      {upload.createdAt && <time dateTime={upload.createdAt}>{new Date(upload.createdAt).toLocaleDateString()}</time>}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <BottomNav active="profile" />
    </UploadLauncherProvider>
  );
}
