'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AVATAR_COLORS } from '@/lib/memory-model';
import { GalleryIcon, HomeIcon, MemoriesIcon, PhotosIcon, ProfileIcon, ReelsIcon } from './icons';
import { MemoriesGiftLauncher } from './MemoriesGiftModal';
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

const TABS = [
  { key: 'home', label: 'Memories', Icon: MemoriesIcon, href: '/memories' },
  { key: 'reels', label: 'Reels', Icon: ReelsIcon, href: '/memories/reels' },
  { key: 'photos', label: 'Photos', Icon: PhotosIcon, href: '/memories/photos' },
  { key: 'gallery', label: 'Gallery', Icon: GalleryIcon, href: '/gallery' },
  { key: 'profile', label: 'Profile', Icon: ProfileIcon, href: '/memories/profile' },
] as const;

/**
 * The fixed 56px bar: monogram, search pill, centre tabs, right-hand circles.
 * Below 900px the centre tabs are hidden and the bottom nav takes over — the
 * two are never both on screen.
 *
 * Search, the bell button and the tabs themselves are chrome only: clicking a
 * tab moves the gold underline and nothing else. The grid opens the protected
 * admin shortcut menu.
 */
export function TopBar({ monogram, activeSection = 'home', mobileTitle }: {
  monogram: string;
  initials: string;
  activeSection?: 'home' | 'reels' | 'photos' | 'gallery' | 'profile';
  onUploadApproved?: () => void;
  mobileTitle?: string;
}) {
  const [active, setActive] = useState<string>(activeSection);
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
    <>
      <header className="top">
      <div className="fb-brand">
        <Link href="/website" className="bmark" aria-label={`${monogram} wedding home`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/svinamkopa-logo.jpeg" alt={`${monogram} wedding emblem`} />
        </Link>
        {mobileTitle && <h1 className="mobile-page-title">{mobileTitle}</h1>}
      </div>

      <nav className="mid" aria-label="Sections">
        {TABS.map(({ key, label, Icon, ...tab }) => {
          const className = 'mtab nav-tone nav-tone-' + key + (active === key ? ' on' : '');
          if ('href' in tab) {
            return (
              <Link key={key} href={tab.href} className={className} aria-label={label} aria-current={active === key ? 'page' : undefined}>
                <Icon />
                <span className="mtab-label">{label}</span>
              </Link>
            );
          }
          return (
            <button key={key} type="button" className={className} aria-label={label} onClick={() => setActive(key)}>
              <Icon />
              <span className="mtab-label">{label}</span>
            </button>
          );
        })}
        <MemoriesGiftLauncher className="mtab nav-tone nav-tone-gift" showLabel displayLabel={'Send gift for' + String.fromCharCode(10) + 'honeymoon'} iconVariant="honeymoon" />
        <Link href="/website" className="mtab nav-tone nav-tone-website" aria-label="Website">
          <HomeIcon />
          <span className="mtab-label">Website</span>
        </Link>
      </nav>

      <div className="right">
        <Link className="circ me" href="/memories/profile" style={{ background: AVATAR_COLORS[1] }} aria-label="Open your profile">
          {profileAvatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={profileAvatar} alt="" />
          ) : (
            <ProfileIcon aria-hidden="true" />
          )}
        </Link>
      </div>
      </header>

    </>
  );
}
