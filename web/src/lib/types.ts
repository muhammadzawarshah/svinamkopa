export type WeddingOverview = {
  logoUrl?: string | null;
  brideName: string;
  groomName: string;
  weddingDate: string;
  venueName: string;
  venueAddress: string;
  venueUrl?: string;
  transportDescription: string;
  mapUrl: string;
  streamUrl: string;
  giftUrl: string;
  themeName: string;
  liveIsActive?: boolean;
  liveTitle?: string;
  // Home hero section (all optional — Hero falls back to sensible defaults).
  heroEyebrow?: string;
  heroTagline?: string;
  heroCtaLabel?: string;
  heroBackgroundUrl?: string;
  heroPhotoUrl?: string;
  /** Cover used only by the memories feed. */
  memoriesCoverUrl?: string;
};

export type WeddingEvent = {
  id: string;
  title: string;
  eventDate: string;
  eventTime: string;
  venue: string;
  description: string;
  sortOrder?: number;
  streamUrl?: string;
  recordingUrl?: string;
  isLive?: boolean;
  /** Approved memories tagged to this event — from the API, not the loaded page. */
  count?: number;
};

export type FamilyMember = {
  id: string;
  name: string;
  relation: string;
  side: string;
  description?: string;
  imageUrl: string;
  images?: string[] | null;
  showRelation?: boolean;
  sortOrder?: number;
};

export type GalleryItem = {
  id: string;
  title: string;
  caption: string;
  mediaUrl: string;
  mediaType: string;
  /** Optional wedding event tag — also shows this photo in that event's
   *  memories chapter alongside guest uploads. */
  eventId?: string | null;
  width?: number | null;
  height?: number | null;
  blurhash?: string | null;
  createdAt?: string;
};

/** An approved guest-submitted memory, optionally tagged to an event. */
export type GuestUpload = {
  id: string;
  guestName: string;
  caption: string;
  fileName: string;
  fileUrl?: string;
  voiceNoteUrl?: string | null;
  mediaType: string;
  contentType?: 'post' | 'story';
  eventId?: string | null;
  status: string;
  createdAt: string;
  /** Real dimensions + blur placeholder, computed at upload time for photos only. */
  width?: number | null;
  height?: number | null;
  blurhash?: string | null;
};

/** An explicit Story upload, or an approved video surfaced in Stories while
 * retaining its original Post placement. */
export type StoryUpload =
  | (GuestUpload & { contentType: 'story' })
  | (GuestUpload & { contentType: 'post'; mediaType: 'video' });

/** Couple/date/title strings shown on the memories album hero — derived from
 *  the wedding overview, not a separate backend record. */
export type WeddingConfig = {
  coupleNames: string;
  dateLabel: string;
  pageTitle: string;
};

export type Item = Record<string, string | number | boolean | null | undefined> & { id: string };
export type ContentSection = 'family' | 'gallery' | 'faqs' | 'carousel' | 'payments';

export type PaymentType = 'link' | 'qr' | 'account';

/** A gift/payment option the couple offers for one currency. */
export type PaymentMethod = {
  id: string;
  name?: string | null;
  logoUrl?: string | null;
  currency: string;
  type: PaymentType;
  link?: string | null;
  qrUrl?: string | null;
  accountDetails?: string | null;
  description?: string | null;
  active: boolean;
  sortOrder?: number;
};

export type AccessRole = 'guest' | 'organizer' | 'super_admin';

export type AccessCode = {
  id: string;
  label: string;
  code: string;
  role: AccessRole;
  attending: boolean;
  /** Optional job title for a team-member login, e.g. "Photographer". */
  designation?: string | null;
  /** Sections an organiser login may manage; null/undefined = full access. */
  permissions?: string[] | null;
  active: boolean;
  /**
   * True when this login mirrors a platform account (the organiser's own, or
   * the couple's). Those are granted and revoked from the product dashboards,
   * not from this panel.
   */
  managed?: boolean;
  /** Whose account it mirrors, when it mirrors one. */
  managedFor?: 'organizer' | 'couple' | null;
};

export type AiNote = {
  id: string;
  title: string;
  content: string;
  createdBy: string;
  active: boolean;
};

/** A guest/organiser who entered their name at the access gate (one per IP). */
export type Visitor = {
  name: string;
  firstSeenAt: string;
};

export type AdminContent = {
  wedding: Record<string, string> | null;
  events: Item[];
  family: Item[];
  gallery: Item[];
  faqs: Item[];
  carousel: Item[];
  payments: Item[];
};
