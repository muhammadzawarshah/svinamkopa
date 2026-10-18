/** A wedding day is a local calendar date, not a UTC timestamp. */
export function weddingCalendarDate(value: string): Date {
  return new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value);
}
