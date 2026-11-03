'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Building2, ChevronDown, LogOut, Palette, Settings2, UserRound } from 'lucide-react';
import type { PlatformUser } from '@/lib/platform-session';

export function AccountMenu({ user, roleLabel, initials, onSignOut }: { user: PlatformUser; roleLabel: string; initials: string; onSignOut: () => void }) {
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const businessRole = /^platform_(sales|marketing|finance|accounts)$/.exec(user.role)?.[1];
  const profilePath = businessRole ? `/${businessRole}/profile` : user.role === 'platform_super_admin' ? '/superadmin/profile' : user.role === 'organizer_owner' || user.role === 'organizer_staff' ? '/organizer/profile' : '/dashboard/account';
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (!wrapper.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); trigger.current?.focus(); } };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [open]);
  return <div className="studio-profile" ref={wrapper}>
    <button type="button" className="studio-user studio-profile-trigger" ref={trigger} aria-label={`Open profile for ${user.fullName || user.email}`} aria-expanded={open} aria-controls="studio-profile-dropdown" onClick={() => setOpen(value => !value)}>
      <span className="studio-avatar notranslate" translate="no" data-no-translate="true">{initials}</span><span className="studio-profile-copy"><strong>{user.fullName || 'My account'}</strong><small>{roleLabel}</small></span><ChevronDown size={13} className={open ? 'is-open' : ''} aria-hidden="true"/>
    </button>
    {open && <div className="studio-profile-dropdown" id="studio-profile-dropdown"><div className="studio-profile-details"><strong>{user.fullName || 'My account'}</strong><span>{user.email}</span><small>{roleLabel}</small></div><Link href={profilePath} onClick={() => setOpen(false)}><UserRound size={16}/>My profile</Link><Link href={`${profilePath}#account`} onClick={() => setOpen(false)}><Settings2 size={16}/>Account settings</Link><>{user.role === 'organizer_owner' && <><Link href="/organizer/branding" onClick={() => setOpen(false)}><Building2 size={16}/>Company branding</Link><Link href="/organizer/appearance" onClick={() => setOpen(false)}><Palette size={16}/>Dashboard colors</Link></>}</><div className="studio-profile-divider"/><button type="button" onClick={onSignOut} aria-label="Sign out"><LogOut size={16}/>Sign out</button></div>}
  </div>;
}
