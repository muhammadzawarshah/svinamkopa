import { Injectable, Logger } from '@nestjs/common';

const WINDOW_MS = 15 * 60 * 1000;
const GLOBAL_FAILURE_LIMIT = 100;

/**
 * Tracks failed POST /auth/code-login attempts across every IP, in memory.
 * The per-IP @Throttle on that route (5/15min) stops one IP from brute-
 * forcing a 4-digit guest code, but does nothing against an attacker spread
 * across many IPs, each comfortably under that limit. This is the second,
 * global layer: once 100 failures land from anywhere within a rolling
 * 15-minute window, the route refuses everyone until enough of those
 * failures age out of the window. Successful logins are never recorded here
 * — only failures count toward the lockout, so a lockout can't be triggered
 * or extended by legitimate traffic.
 *
 * In-memory only: resets on process restart and does not share state across
 * instances if this API is ever horizontally scaled. Acceptable for the
 * current single-instance deployment; a distributed store (e.g. Redis)
 * would be needed if that changes.
 */
@Injectable()
export class LoginAttemptTracker {
  private readonly logger = new Logger('LoginAttempts');
  private failures: number[] = [];

  private prune(now: number) {
    this.failures = this.failures.filter((ts) => now - ts < WINDOW_MS);
  }

  isLocked(): boolean {
    this.prune(Date.now());
    return this.failures.length >= GLOBAL_FAILURE_LIMIT;
  }

  recordFailure(ip: string): void {
    const now = Date.now();
    this.prune(now);
    this.failures.push(now);
    this.logger.warn(
      `Failed code-login attempt from ${ip} at ${new Date(now).toISOString()} ` +
      `(${this.failures.length}/${GLOBAL_FAILURE_LIMIT} global failures in the current 15-minute window)`,
    );
  }
}
