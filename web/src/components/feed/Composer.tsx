'use client';

import { useEffect, useState } from 'react';
import { useUploadLauncher } from '@/components/upload/UploadLauncher';
import { AVATAR_COLORS } from '@/lib/memory-model';
import { InfoIcon, PhotosIcon, PinIcon, ProfileIcon } from './icons';

const PROFILE_KEY = 'wedding_guest_profile';
const PROFILE_UPDATED_EVENT = 'wedding-profile-updated';

function storedProfileAvatar(): string {
  try {
    const profile = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? 'null') as { avatarDataUrl?: string } | null;
    return profile?.avatarDataUrl?.startsWith('data:image/') ? profile.avatarDataUrl : '';
  } catch {
    return '';
  }
}

/**
 * The composer card. The field and all three buttons lead to the existing
 * upload flow on the home page — this page has no uploader of its own yet, so
 * rather than opening a dead sheet they take the guest where uploading
 * actually works.
 */
export function Composer({ initials: _initials }: { initials: string }) {
  const { open } = useUploadLauncher();
  const [profileAvatar, setProfileAvatar] = useState('');

  useEffect(() => {
    const syncProfileAvatar = () => setProfileAvatar(storedProfileAvatar());
    syncProfileAvatar();
    window.addEventListener('storage', syncProfileAvatar);
    window.addEventListener(PROFILE_UPDATED_EVENT, syncProfileAvatar);
    return () => {
      window.removeEventListener('storage', syncProfileAvatar);
      window.removeEventListener(PROFILE_UPDATED_EVENT, syncProfileAvatar);
    };
  }, []);

  return (
    <div className="card comp">
      <div className="row1">
        <span className="av composer-avatar" style={{ background: AVATAR_COLORS[1] }} aria-hidden="true">
          {profileAvatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={profileAvatar} alt="" />
          ) : (
            <ProfileIcon />
          )}
        </span>
        <button type="button" className="field" onClick={() => open('post')}>
          Share your photos &amp; videos
        </button>
      </div>
      <div className="row2">
        <button type="button" onClick={() => open('post')}>
          <PhotosIcon className="ic-sage" />
          Photo/video
        </button>
        <button type="button" onClick={() => open('post')}>
          <PinIcon className="ic-like" />
          Tag event
        </button>
        <button type="button" onClick={() => open('post')}>
          <InfoIcon className="ic-gold" />
          Voice note
        </button>
      </div>
    </div>
  );
}
