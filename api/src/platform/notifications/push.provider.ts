import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createSign } from 'crypto';

type ServiceAccount = { project_id: string; client_email: string; private_key: string };

/**
 * Firebase Cloud Messaging (HTTP v1) on `fetch`, like the Stripe client.
 *
 * FCM needs one OAuth token, signed from a service-account key, and one POST
 * per device; the Admin SDK would bring a large dependency for that. Without
 * `FIREBASE_SERVICE_ACCOUNT` nothing is pushed — notifications still land in
 * the in-app inbox, so the product works before push is configured.
 */
@Injectable()
export class PushProvider {
  private readonly logger = new Logger(PushProvider.name);
  private account: ServiceAccount | null | undefined;
  private token: { value: string; expiresAt: number } | null = null;

  constructor(private readonly config: ConfigService) {}

  /**
   * Accepts the service-account JSON as-is or base64-encoded — a raw JSON key
   * with newlines is awkward to put in most deploy environments.
   */
  private serviceAccount(): ServiceAccount | null {
    if (this.account !== undefined) return this.account;
    const raw = this.config.get<string>('FIREBASE_SERVICE_ACCOUNT')?.trim();
    this.account = null;
    if (!raw) return null;
    try {
      const json = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
      const parsed = JSON.parse(json) as ServiceAccount;
      if (parsed.project_id && parsed.client_email && parsed.private_key) this.account = parsed;
      else this.logger.warn('FIREBASE_SERVICE_ACCOUNT is missing project_id, client_email or private_key');
    } catch {
      this.logger.warn('FIREBASE_SERVICE_ACCOUNT is not valid JSON');
    }
    return this.account;
  }

  get configured(): boolean {
    return !!this.serviceAccount();
  }

  private async accessToken(account: ServiceAccount): Promise<string> {
    if (this.token && this.token.expiresAt > Date.now() + 60_000) return this.token.value;

    const now = Math.floor(Date.now() / 1000);
    const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const unsigned = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode({
      iss: account.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    })}`;
    const signature = createSign('RSA-SHA256').update(unsigned).sign(account.private_key, 'base64url');

    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: `${unsigned}.${signature}`,
      }),
    });
    const payload = (await response.json().catch(() => ({}))) as { access_token?: string; expires_in?: number };
    if (!response.ok || !payload.access_token) throw new Error('Firebase rejected the service account');
    this.token = { value: payload.access_token, expiresAt: Date.now() + (payload.expires_in ?? 3600) * 1000 };
    return payload.access_token;
  }

  /**
   * Sends one notification to each device token. Returns the tokens FCM says
   * no longer exist (app uninstalled, token rotated) so the caller can forget
   * them; any other failure is logged and skipped — a push is best-effort.
   */
  async send(
    tokens: string[],
    message: { title: string; body: string; data?: Record<string, string> },
  ): Promise<string[]> {
    const account = this.serviceAccount();
    if (!account || !tokens.length) return [];

    let bearer: string;
    try {
      bearer = await this.accessToken(account);
    } catch (error) {
      this.logger.warn(`Push skipped: ${String(error)}`);
      return [];
    }

    const stale: string[] = [];
    await Promise.all(
      tokens.map(async (token) => {
        const response = await fetch(
          `https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`,
          {
            method: 'POST',
            headers: { Authorization: `Bearer ${bearer}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              message: {
                token,
                notification: { title: message.title, body: message.body },
                data: message.data ?? {},
                apns: { payload: { aps: { sound: 'default' } } },
                android: { priority: 'high', notification: { sound: 'default' } },
              },
            }),
          },
        ).catch(() => null);
        if (!response || response.ok) return;
        const error = (await response.json().catch(() => ({}))) as {
          error?: { status?: string; details?: Array<{ errorCode?: string }> };
        };
        const code = error.error?.details?.find((detail) => detail.errorCode)?.errorCode ?? error.error?.status;
        if (response.status === 404 || code === 'UNREGISTERED') stale.push(token);
        else this.logger.warn(`Push to one device failed: ${response.status} ${code ?? ''}`);
      }),
    );
    return stale;
  }
}
