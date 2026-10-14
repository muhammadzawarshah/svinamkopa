/**
 * Retries an async operation with exponential backoff. Meant for large file
 * uploads on flaky mobile connections (iOS Safari in particular), where a
 * transient drop mid-transfer shouldn't permanently fail the upload.
 */
export async function withRetry<T>(fn: () => Promise<T>, attempts = 3, baseDelayMs = 800): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (attempt < attempts - 1) {
        await new Promise((resolve) => setTimeout(resolve, baseDelayMs * 2 ** attempt));
      }
    }
  }
  throw lastError;
}
