/** Upload timestamps as shown in admin. Note this is the moment the file was
 *  received by the server, not when the photo was taken — a guest can upload
 *  days later, and one batch can span several events. */
export function formatUploadTime(value: unknown): string {
  if (!value) return '';
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString();
}
