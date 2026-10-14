import { API_URL } from './config';

export function watermarkedDownloadUrl(uploadId: string): string {
  return API_URL + '/uploads/' + encodeURIComponent(uploadId) + '/download';
}
