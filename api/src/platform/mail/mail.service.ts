import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, type Transporter } from 'nodemailer';

/**
 * Which of the platform's mailboxes a message goes out from: invitations from
 * invites@, account security (password resets, codes) from support@. Each has
 * its own SMTP login; anything without a sender uses the default account.
 */
export type MailSender = 'invites' | 'security';

export type MailMessage = {
  to: string;
  sender?: MailSender;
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
 * Resend and SendGrid are called over their HTTP APIs with the platform's own
 * `fetch`. SMTP (nodemailer) is the third option, for a mailbox on the
 * platform's own domain such as no-reply@svinamkopa.lv hosted by Mango Mail.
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

  private get smtpHost() {
    return this.config.get<string>('SMTP_HOST')?.trim();
  }

  private readonly smtpTransports = new Map<string, Transporter>();

  /** The sender's own setting (SMTP_INVITES_USER…), else the default one (SMTP_USER…). */
  private senderSetting(sender: MailSender | undefined, key: string): string | undefined {
    const own = sender ? this.config.get<string>(key.replace(/^(SMTP|MAIL)_/, `$1_${sender.toUpperCase()}_`))?.trim() : undefined;
    return own || this.config.get<string>(key)?.trim();
  }

  /** One transport per SMTP login, built on first use; port 465 is implicit TLS, anything else STARTTLS. */
  private smtp(sender: MailSender | undefined): Transporter {
    const user = this.senderSetting(sender, 'SMTP_USER') ?? '';
    let transport = this.smtpTransports.get(user);
    if (!transport) {
      const port = Number(this.config.get<string>('SMTP_PORT') ?? 465);
      transport = createTransport({
        host: this.smtpHost,
        port,
        secure: port === 465,
        auth: { user, pass: this.senderSetting(sender, 'SMTP_PASS') },
      });
      this.smtpTransports.set(user, transport);
    }
    return transport;
  }

  /** `Name <address>` the mail goes out as. */
  private from(sender?: MailSender): string {
    return this.senderSetting(sender, 'MAIL_FROM') || 'Svinamkopa <onboarding@resend.dev>';
  }

  /** Lets callers tell an organiser whether a copy was actually emailed. */
  get configured(): boolean {
    return !!(this.resendKey || this.sendgridKey || this.smtpHost);
  }

  async send(message: MailMessage): Promise<MailResult> {
    if (!this.configured) {
      // Not an error: a deployment with no mail provider is a supported setup,
      // and the organiser hands the link over themselves.
      this.logger.log(`No mail provider configured; skipped "${message.subject}" to ${message.to}`);
      return { sent: false, reason: 'no-provider' };
    }
    try {
      const result = this.resendKey
        ? await this.sendResend(message)
        : this.sendgridKey
          ? await this.sendSendgrid(message)
          : await this.sendSmtp(message);
      if (!result.sent) this.logger.warn(`Mail to ${message.to} failed: ${result.reason}`);
      return result;
    } catch (error) {
      // A provider outage must not turn into a 500 on the caller's request.
      this.logger.warn(`Mail to ${message.to} threw: ${(error as Error).message}`);
      return { sent: false, reason: 'provider-unreachable' };
    }
  }

  private async sendSmtp(message: MailMessage): Promise<MailResult> {
    const info = await this.smtp(message.sender).sendMail({
      from: this.from(message.sender),
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });
    if (info.rejected.length === 0) return { sent: true };
    return { sent: false, reason: `smtp rejected: ${info.response}` };
  }

  private async sendResend(message: MailMessage): Promise<MailResult> {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: this.from(message.sender),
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
    const match = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(this.from(message.sender));
    const from = match ? { name: match[1], email: match[2] } : { email: this.from(message.sender) };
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
