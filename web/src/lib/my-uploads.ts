// Guests aren't individually logged in, so each browser remembers the uploads
// it submitted. This lets the uploader see their own pending memory before an
// admin approves it (others only see it once approved).

export type MyUpload = {
  id: string;
  guestName: string;
  caption: string;
  fileUrl: string;
  fileName: string;
  mediaType: string;
  contentType?: 'post' | 'story';
};

const KEY = 'wedding-my-uploads';

export function getMyUploads(): MyUpload[] {
  if (typeof window === 'undefined') return [];
  try {
    return JSON.parse(localStorage.getItem(KEY) || '[]') as MyUpload[];
  } catch {
    return [];
  }
}

export function addMyUpload(upload: MyUpload) {
  if (typeof window === 'undefined') return;
  const others = getMyUploads().filter((item) => item.id !== upload.id);
  localStorage.setItem(KEY, JSON.stringify([upload, ...others]));
}

export function setMyUploads(list: MyUpload[]) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(KEY, JSON.stringify(list));
}
