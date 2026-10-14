export type WeddingOverview = {
  brideName: string;
  groomName: string;
  weddingDate: string;
  venueName: string;
  venueAddress: string;
  mapUrl: string;
  streamUrl: string;
  giftUrl: string;
  themeName: string;
  liveIsActive?: boolean;
  liveTitle?: string;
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
};

export type FamilyMember = {
  id: string;
  name: string;
  relation: string;
  side: string;
  imageUrl: string;
  sortOrder?: number;
};

export type GalleryItem = {
  id: string;
  title: string;
  caption: string;
  mediaUrl: string;
  mediaType: string;
};

export type Item = Record<string, string | number | boolean | null | undefined> & { id: string };
export type ContentSection = 'family' | 'gallery' | 'faqs' | 'carousel';

export type AdminContent = {
  wedding: Record<string, string> | null;
  events: Item[];
  family: Item[];
  gallery: Item[];
  faqs: Item[];
  carousel: Item[];
};
