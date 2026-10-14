/**
 * Turns whatever the API said into something worth showing a person.
 *
 * The throttler's own message is `ThrottlerException: Too Many Requests`,
 * which tells a locked-out customer nothing about what to do. A failed sign-in
 * is deliberately left as the server's single generic line — the API never
 * says whether it was the email or the password that was wrong, and neither
 * should this.
 */
export function friendlyAuthError(error: unknown): string {
  const message = error instanceof Error ? error.message : '';
  if (/throttler|too many requests/i.test(message)) {
    return 'Too many attempts. Wait a few minutes and try again.';
  }
  if (!message) return 'Something went wrong. Please try again.';
  return message;
}
