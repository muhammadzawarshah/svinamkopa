/** System messages use an explicit zone; clients display deadlines locally. */
export function formatTaskDeadline(date: Date) {
  return new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC',
  }).format(date) + ' UTC';
}
