import type { MailMessage } from './mail.service';

/** Keeps user-supplied names from breaking (or injecting into) the markup. */
function escape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * One layout for every message we send. Inline styles and a table-free single
 * column, because that is what survives Outlook and Gmail's clipping alike;
 * anything cleverer is a rendering bug waiting for a customer to report it.
 */
function layout(input: { heading: string; body: string; ctaLabel: string; ctaUrl: string; footer: string }): string {
  return `<div style="margin:0;padding:24px;background:#f4f2f8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e6e2ef;">
    <div style="padding:26px 30px;background:#17141f;color:#f4f1fa;">
      <div style="font-size:18px;font-weight:700;letter-spacing:.02em;">Svinamkopa</div>
    </div>
    <div style="padding:30px;">
      <h1 style="margin:0 0 14px;font-size:22px;line-height:1.3;color:#1c1e21;">${input.heading}</h1>
      <div style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#4a4a55;">${input.body}</div>
      <a href="${input.ctaUrl}" style="display:inline-block;padding:13px 24px;border-radius:999px;background:#c9a227;color:#201a05;font-weight:700;font-size:15px;text-decoration:none;">${escape(input.ctaLabel)}</a>
      <p style="margin:22px 0 0;font-size:13px;line-height:1.6;color:#8b8798;">
        If the button does not work, paste this into your browser:<br>
        <span style="word-break:break-all;color:#5b5668;">${input.ctaUrl}</span>
      </p>
    </div>
    <div style="padding:18px 30px;background:#faf9fc;border-top:1px solid #e6e2ef;font-size:12px;line-height:1.6;color:#8b8798;">
      ${input.footer}
    </div>
  </div>
</div>`;
}

/** "Your wedding site is ready" — the couple's invitation from their organiser. */
export function clientInviteEmail(input: {
  to: string;
  weddingName: string;
  organizerName: string | null;
  inviteUrl: string;
  expiresAt: Date;
}): MailMessage {
  const from = input.organizerName ? `${input.organizerName} has` : 'Your wedding organiser has';
  const expires = input.expiresAt.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  return {
    to: input.to,
    sender: 'invites',
    subject: `Your wedding site for ${input.weddingName} is ready`,
    text:
      `${from} set up your wedding site for ${input.weddingName}.\n\n` +
      `Choose a password and it is yours:\n${input.inviteUrl}\n\n` +
      `This link works until ${expires}. If it has expired, ask your organiser to send a new one.`,
    html: layout({
      heading: `${escape(input.weddingName)} is ready`,
      body:
        `<p style="margin:0 0 12px;">${escape(from)} set up your wedding site.</p>` +
        `<p style="margin:0;">Choose a password and it is yours — your guest code, your photos and your schedule, all in one place.</p>`,
      ctaLabel: 'Set up my account',
      ctaUrl: input.inviteUrl,
      footer: `This link works until ${escape(expires)}. If it has expired, ask your organiser to send a new one.`,
    }),
  };
}

/** "Join the team" — an organiser adding somebody to their business. */
export function staffInviteEmail(input: {
  to: string;
  organizationName: string;
  inviterName: string | null;
  inviteUrl: string;
  expiresAt: Date;
}): MailMessage {
  const who = input.inviterName ? `${input.inviterName} has` : 'You have been';
  const expires = input.expiresAt.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  return {
    to: input.to,
    sender: 'invites',
    subject: `Join ${input.organizationName} on Svinamkopa`,
    text:
      `${who} invited you to join ${input.organizationName} on Svinamkopa.\n\n` +
      `Choose a password to get started:\n${input.inviteUrl}\n\n` +
      `This link works until ${expires}.`,
    html: layout({
      heading: `Join ${escape(input.organizationName)}`,
      body:
        `<p style="margin:0 0 12px;">${escape(who)} invited you to help run weddings on Svinamkopa.</p>` +
        `<p style="margin:0;">You will see the weddings you are put on — and nothing else.</p>`,
      ctaLabel: 'Join the team',
      ctaUrl: input.inviteUrl,
      footer: `This link works until ${escape(expires)}.`,
    }),
  };
}

/** Sent when an existing account is added straight to a wedding. */
export function joinedWeddingEmail(input: { to: string; weddingName: string; appUrl: string }): MailMessage {
  return {
    to: input.to,
    sender: 'invites',
    subject: `You have been added to ${input.weddingName}`,
    text:
      `You now have access to ${input.weddingName} on Svinamkopa.\n\n` +
      `Sign in with your existing password:\n${input.appUrl}/login`,
    html: layout({
      heading: `You are on ${escape(input.weddingName)}`,
      body: '<p style="margin:0;">Sign in with the password you already use — the wedding is waiting in your dashboard.</p>',
      ctaLabel: 'Sign in',
      ctaUrl: `${input.appUrl}/login`,
      footer: 'You are receiving this because a wedding organiser added your account to their wedding.',
    }),
  };
}

/** "Set a new password" — the only way back in when a password is forgotten. */
export function passwordResetEmail(input: {
  to: string;
  name: string | null;
  resetUrl: string;
  expiresInMinutes: number;
}): MailMessage {
  const greeting = input.name ? `Hi ${input.name},` : 'Hi,';
  return {
    to: input.to,
    sender: 'security',
    subject: 'Set a new Svinamkopa password',
    text:
      `${greeting}\n\nSomeone asked to reset the password on this account. ` +
      `Choose a new one here:\n${input.resetUrl}\n\n` +
      `The link works for ${input.expiresInMinutes} minutes and can be used once. ` +
      `If this wasn't you, ignore this email — nothing has changed.`,
    html: layout({
      heading: 'Set a new password',
      body:
        `<p style="margin:0 0 12px;">${escape(greeting)}</p>` +
        '<p style="margin:0;">Someone asked to reset the password on this account. If that was you, choose a new one now.</p>',
      ctaLabel: 'Choose a new password',
      ctaUrl: input.resetUrl,
      footer:
        `This link works for ${input.expiresInMinutes} minutes and can be used once. ` +
        "If you did not ask for it, ignore this email — nothing has changed.",
    }),
  };
}
