/**
 * The reference's icon set, transcribed path-for-path from
 * memories-fb-wedding-colors.html. `fill: currentColor` is set in feed.css, so
 * colour comes from whatever the icon sits inside.
 */

type IconProps = { className?: string };

function Icon({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden focusable="false">
      {children}
    </svg>
  );
}

export const SearchIcon = ({ className }: IconProps) => (
  <Icon className={className}>
    <path d="M10 2a8 8 0 105.3 14l5.4 5.4 1.4-1.4-5.4-5.4A8 8 0 0010 2zm0 2a6 6 0 110 12 6 6 0 010-12z" />
  </Icon>
);

export const HomeIcon = ({ className }: IconProps) => (
  <Icon className={className}><path d="M12 3 2 12h3v9h6v-6h2v6h6v-9h3z" /></Icon>
);

/** A keepsake album with a heart and sparkle, reserved for Memories. */
export const MemoriesIcon = ({ className }: IconProps) => (
  <svg
    viewBox="0 0 24 24"
    className={className}
    aria-hidden
    focusable="false"
    style={{ fill: 'none' }}
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <rect x="3" y="3.5" width="18" height="17" rx="2.5" />
    <path d="M7.5 3.5v17" />
    <path d="M14.25 16.75s-3.75-2.35-3.75-4.85a2.15 2.15 0 013.75-1.45A2.15 2.15 0 0118 11.9c0 2.5-3.75 4.85-3.75 4.85z" />
    <path d="M17.5 5.8v2.4M16.3 7h2.4" />
  </svg>
);

/** Gift, currency and crescent combined into one honeymoon-gifting mark. */
export const HoneymoonGiftIcon = ({ className, size = 24 }: IconProps & { size?: number }) => (
  <svg
    viewBox="0 0 24 24"
    width={size}
    height={size}
    className={className}
    aria-hidden
    focusable="false"
    style={{ fill: 'none' }}
    stroke="currentColor"
    strokeWidth="1.65"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M3 10h15v3H3zM4.5 13h12v7.5h-12zM10.5 10v10.5" />
    <path d="M10.5 10H7.8c-1.45 0-2.6-.9-2.6-2.05 0-.95.75-1.7 1.7-1.7 1.85 0 3.6 3.75 3.6 3.75zM10.5 10h2.7c1.45 0 2.6-.9 2.6-2.05 0-.95-.75-1.7-1.7-1.7-1.85 0-3.6 3.75-3.6 3.75z" />
    <circle cx="17" cy="17.25" r="3.35" />
    <path d="M18.15 15.85c-.35-.3-.75-.45-1.2-.45-.65 0-1.1.35-1.1.85 0 1.35 2.35.65 2.35 2 0 .5-.5.85-1.15.85-.5 0-.95-.15-1.3-.45M17 14.75v5" />
    <path d="M18.75 2.5a3.65 3.65 0 102.15 6 4.2 4.2 0 01-2.15-6zM15.65 3.2h1.5M16.4 2.45v1.5" />
  </svg>
);

export const PhotosIcon = ({ className }: IconProps) => (
  <Icon className={className}>
    <path d="M4 5h16a1 1 0 011 1v12a1 1 0 01-1 1H4a1 1 0 01-1-1V6a1 1 0 011-1zm1 12h14l-4.5-6-3.5 4.5L9 13z" />
  </Icon>
);

export const EventsIcon = ({ className }: IconProps) => (
  <Icon className={className}>
    <path d="M7 2v2h10V2h2v2h2a1 1 0 011 1v15a1 1 0 01-1 1H3a1 1 0 01-1-1V5a1 1 0 011-1h2V2zm13 8H4v9h16z" />
  </Icon>
);

export const PeopleIcon = ({ className }: IconProps) => (
  <Icon className={className}>
    <path d="M9 12a4 4 0 100-8 4 4 0 000 8zm7 0a3 3 0 100-6 3 3 0 000 6zM1 20c0-3.3 3.6-5 8-5s8 1.7 8 5v1H1zm17.5-4.6c2.7.5 4.5 1.9 4.5 4.6v1h-4v-1c0-1.7-.7-3.1-1.9-4.1z" />
  </Icon>
);

export const ProfileIcon = ({ className }: IconProps) => (
  <Icon className={className}>
    <path d="M12 12a5 5 0 100-10 5 5 0 000 10zm0 2c-5 0-9 2.5-9 6v2h18v-2c0-3.5-4-6-9-6z" />
  </Icon>
);

export const PeopleSimpleIcon = ({ className }: IconProps) => (
  <Icon className={className}>
    <path d="M9 12a4 4 0 100-8 4 4 0 000 8zm7 0a3 3 0 100-6 3 3 0 000 6zM1 20c0-3.3 3.6-5 8-5s8 1.7 8 5v1H1z" />
  </Icon>
);

export const GridIcon = ({ className }: IconProps) => (
  <Icon className={className}>
    <path d="M4 5h4v4H4zm6 0h4v4h-4zm6 0h4v4h-4zM4 11h4v4H4zm6 0h4v4h-4zm6 0h4v4h-4zM4 17h4v4H4zm6 0h4v4h-4zm6 0h4v4h-4z" />
  </Icon>
);

export const BellIcon = ({ className }: IconProps) => (
  <Icon className={className}>
    <path d="M12 22a2.5 2.5 0 002.5-2.5h-5A2.5 2.5 0 0012 22zm7-6v-5a7 7 0 10-14 0v5l-2 2v1h18v-1z" />
  </Icon>
);

export const GlobeIcon = ({ className }: IconProps) => (
  <Icon className={className}>
    <path d="M12 2a10 10 0 100 20 10 10 0 000-20zm0 2c1.3 0 2.5 2.5 2.9 6H9.1C9.5 6.5 10.7 4 12 4zM4.3 10h3.4a24 24 0 000 4H4.3a8 8 0 010-4zm0 6h3.6c.4 2 1 3.6 1.8 4.6A8 8 0 014.3 16zm5.4 0h4.6c-.4 3.5-1.6 6-2.3 6s-1.9-2.5-2.3-6zm6.4 0h3.6a8 8 0 01-5.4 4.6c.8-1 1.4-2.6 1.8-4.6zm-6.6-2a22 22 0 010-4h4.9a22 22 0 010 4zm6.5-4h3.4a8 8 0 010 4h-3.4a24 24 0 000-4zm-.7-2c-.4-2-1-3.6-1.8-4.6A8 8 0 0119.7 8z" />
  </Icon>
);

export const HeartIcon = ({ className }: IconProps) => (
  <Icon className={className}>
    <path d="M12 21s-8-5.2-8-10.5A4.5 4.5 0 0112 7a4.5 4.5 0 018 3.5C20 15.8 12 21 12 21z" />
  </Icon>
);

export const ChatIcon = ({ className }: IconProps) => (
  <Icon className={className}>
    <path d="M12 3C6.9 3 3 6.6 3 11c0 2.3 1.1 4.4 2.9 5.8L5 21l4.4-2.1c.8.2 1.7.3 2.6.3 5.1 0 9-3.6 9-8s-3.9-8-9-8z" />
  </Icon>
);

export const ShareIcon = ({ className }: IconProps) => (
  <Icon className={className}>
    <path d="M14 9V5l7 7-7 7v-4.1c-5 0-8.5 1.6-11 5.1 1-5 4-10 11-11z" />
  </Icon>
);

export const StarIcon = ({ className }: IconProps) => (
  <Icon className={className}>
    <path d="M12 2l2.9 6.3 6.8.8-5 4.7 1.3 6.8L12 17.3 6 20.6l1.3-6.8-5-4.7 6.8-.8z" />
  </Icon>
);

export const PinIcon = ({ className }: IconProps) => (
  <Icon className={className}>
    <path d="M12 2a7 7 0 00-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 00-7-7zm0 9.5A2.5 2.5 0 1112 6a2.5 2.5 0 010 5.5z" />
  </Icon>
);

export const InfoIcon = ({ className }: IconProps) => (
  <Icon className={className}>
    <path d="M12 2a10 10 0 100 20 10 10 0 000-20zm0 5a1.5 1.5 0 110 3 1.5 1.5 0 010-3zm2 11h-4v-1h1v-4h-1v-1h3v5h1z" />
  </Icon>
);

export const LockIcon = ({ className }: IconProps) => (
  <Icon className={className}><path d="M17 9V7a5 5 0 00-10 0v2H5v12h14V9zm-8-2a3 3 0 016 0v2H9z" /></Icon>
);

export const GalleryIcon = ({ className }: IconProps) => (
  <Icon className={className}><path d="M3 3h8v8H3zm10 0h8v8h-8zM3 13h8v8H3zm10 0h8v8h-8z" /></Icon>
);

export const ReelsIcon = ({ className }: IconProps) => (
  <Icon className={className}>
    <path d="M4 3h16a2 2 0 012 2v14a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2zm0 2v2.5h3.2L5.6 5H4zm5.4 0 1.6 2.5h3L12.4 5h-3zm5.2 0 1.6 2.5H20V5h-5.4zM4 9.5V19h16V9.5H4zm6 1.7 5 3.3-5 3.3z" />
  </Icon>
);
