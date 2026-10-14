import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export type MailMessage = {
  to: string;
  subject: string;
  /** Plain text, always sent — some clients and most filters prefer it. */
  text: string;
  html: string;
};

export type MailResult = {
  /** False when no provider is configured, or when the provider refused. */
  sent: boolean;
  /** Why it did not send, for the caller to surface or log. */
  reason?: string;
};

/**
 * Outbound email.
 *
 * Deliberately written against the providers' HTTP APIs with the platform's
 * own `fetch` rather than an SMTP library: it adds no dependency to install or
 * keep patched, and a hosted API key is easier to rotate than SMTP credentials
 * on a box we do not control.
 *
 * Sending is always best-effort. Nothing in the product blocks on an email
 * going out — an invitation is created and its link returned to the organiser
 * whether or not we managed to deliver a copy — because a misconfigured or
 * rate-limited mail provider must never be the reason a couple cannot be given
 * their login.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly config: ConfigService) {}

  private get resendKey() {
    return this.config.get<string>('RESEND_API_KEY')?.trim();
  }

  private get sendgridKey() {
    return this.config.get<string>('SENDGRID_API_KEY')?.trim();
  }

  /** `Name <address>` the mail goes out as. */
  private get from(): string {
    return this.config.get<string>('MAIL_FROM')?.trim() || 'Wedding Studio <onboarding@resend.dev>';
  }

  /** Lets callers tell an organiser whether a copy was actually emailed. */
  get configured(): boolean {
    return !!(this.resendKey || this.sendgridKey);
  }

  async send(message: MailMessage): Promise<MailResult> {
    if (!this.configured) {
      // Not an error: a deployment with no mail provider is a supported setup,
      // and the organiser hands the link over themselves.
      this.logger.log(`No mail provider configured; skipped "${message.subject}" to ${message.to}`);
      return { sent: false, reason: 'no-provider' };
    }
    try {
      const result = this.resendKey ? await this.sendResend(message) : await this.sendSendgrid(message);
      if (!result.sent) this.logger.warn(`Mail to ${message.to} failed: ${result.reason}`);
      return result;
    } catch (error) {
      // A provider outage must not turn into a 500 on the caller's request.
      this.logger.warn(`Mail to ${message.to} threw: ${(error as Error).message}`);
      return { sent: false, reason: 'provider-unreachable' };
    }
  }

  private async sendResend(message: MailMessage): Promise<MailResult> {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: this.from,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        html: message.html,
      }),
    });
    if (response.ok) return { sent: true };
    return { sent: false, reason: `resend ${response.status}: ${(await response.text()).slice(0, 200)}` };
  }

  private async sendSendgrid(message: MailMessage): Promise<MailResult> {
    // SendGrid wants the sender split into name and address; parse the same
    // `Name <address>` string the other provider takes verbatim.
    const match = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(this.from);
    const from = match ? { name: match[1], email: match[2] } : { email: this.from };
    const response = await fetch('https://api.sendgrid.com/v3/mail/send', {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.sendgridKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        personalizations: [{ to: [{ email: message.to }] }],
        from,
        subject: message.subject,
        content: [
          { type: 'text/plain', value: message.text },
          { type: 'text/html', value: message.html },
        ],
      }),
    });
    if (response.ok) return { sent: true };
    return { sent: false, reason: `sendgrid ${response.status}: ${(await response.text()).slice(0, 200)}` };
  }
}
