import type { MailMessage } from './mail.service';

/** Keeps user-supplied names from breaking (or injecting into) the markup. */
function escape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Absolute site address for links and the logo; emails cannot use relative URLs. */
const SITE_URL = (process.env.APP_URL || 'https://svinamkopa.lv').replace(/\/$/, '');

// The landing page's palette (web/src/styles/landing-sage.css), so an email
// reads as a page of the same site.
const C = {
  page: '#f2f0e9',
  card: '#fcfaf6',
  line: '#e5e1d8',
  ink: '#555c4c',
  heading: '#3f4537',
  muted: '#797b73',
  sage: '#7c8069',
  sageDark: '#60664f',
  wash: '#f2f0e9',
};
const SERIF = "'Cormorant Garamond', Georgia, 'Times New Roman', serif";
const SANS = "'DM Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

/**
 * One layout for every message we send, in the site's sage-and-cream style.
 * Tables and inline styles throughout: that is what Outlook, Gmail and Apple
 * Mail all render the same way. Web fonts load where the client allows it
 * (Apple Mail, iOS) and fall back to Georgia and the system sans elsewhere.
 */
function layout(input: {
  /** Small capitals above the heading, e.g. "Your invitation". */
  eyebrow: string;
  heading: string;
  body: string;
  /** The button; a code email has none. */
  ctaLabel?: string;
  ctaUrl?: string;
  /** A one-time code shown large in place of the button. */
  code?: string;
  /** Optional line in a soft box under the button, e.g. when a link expires. */
  note?: string;
  footer: string;
  /** Inbox preview text shown next to the subject. */
  preheader: string;
}): string {
  const action = input.code
    ? `<tr><td align="center" style="padding:26px 40px 22px;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
          <td align="center" style="padding:18px 30px;background:#ffffff;border:1px solid ${C.line};border-radius:16px;">
            <div style="font-family:${SANS};font-size:11px;font-weight:600;letter-spacing:3px;text-transform:uppercase;color:${C.sage};margin-bottom:8px;">Your code</div>
            <div style="font-family:${SERIF};font-size:42px;line-height:1;font-weight:600;letter-spacing:12px;color:${C.heading};padding-left:12px;">${escape(input.code)}</div>
          </td>
        </tr></table>
      </td></tr>`
    : input.ctaUrl && input.ctaLabel
      ? `<tr><td align="center" style="padding:28px 40px 26px;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
          <td align="center" bgcolor="${C.sageDark}" style="border-radius:999px;">
            <a href="${input.ctaUrl}" style="display:inline-block;padding:15px 34px;font-family:${SANS};font-size:15px;font-weight:600;letter-spacing:.3px;color:#ffffff;text-decoration:none;border-radius:999px;">${escape(input.ctaLabel)} &rarr;</a>
          </td>
        </tr></table>
      </td></tr>`
      : '';
  const fallback = !input.code && input.ctaUrl
    ? `<tr><td class="sv-pad" style="padding:14px 40px 34px;font-family:${SANS};font-size:12px;line-height:1.6;color:${C.muted};text-align:center;">
        If the button does not work, paste this into your browser:<br>
        <a href="${input.ctaUrl}" style="color:${C.sageDark};word-break:break-all;">${input.ctaUrl}</a>
      </td></tr>`
    : '<tr><td style="padding:0 0 26px;"></td></tr>';
  const note = input.note
    ? `<tr><td style="padding:0 40px 8px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        <td style="padding:14px 18px;background:${C.wash};border-radius:12px;font-family:${SANS};font-size:13px;line-height:1.6;color:${C.muted};text-align:center;">${input.note}</td>
      </tr></table></td></tr>`
    : '';
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<title>${escape(input.heading.replace(/<[^>]+>/g, ''))}</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500&family=DM+Sans:wght@400;600&display=swap');
  @media (max-width: 620px) {
    .sv-card { border-radius: 0 !important; }
    .sv-pad { padding-left: 24px !important; padding-right: 24px !important; }
    .sv-h1 { font-size: 28px !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background:${C.page};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escape(input.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.page};">
  <tr><td align="center" style="padding:32px 12px;">
    <table role="presentation" class="sv-card" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background:${C.card};border:1px solid ${C.line};border-radius:20px;overflow:hidden;">
      <tr><td align="center" style="padding:36px 40px 6px;">
        <a href="${SITE_URL}" style="text-decoration:none;"><img src="${SITE_URL}/brand/email-logo.jpg" width="96" height="96" alt="Svinamkopa" style="display:block;width:96px;height:96px;border-radius:50%;border:3px solid #ffffff;box-shadow:0 6px 18px rgba(63,69,55,.14);"></a>
      </td></tr>
      <tr><td align="center" style="padding:14px 40px 0;font-family:${SERIF};font-size:16px;letter-spacing:6px;color:${C.sage};">&mdash; &#10022; &mdash;</td></tr>
      <tr><td align="center" class="sv-pad" style="padding:18px 40px 0;font-family:${SANS};font-size:11px;font-weight:600;letter-spacing:3px;text-transform:uppercase;color:${C.sage};">${escape(input.eyebrow)}</td></tr>
      <tr><td align="center" class="sv-pad" style="padding:12px 40px 0;">
        <h1 class="sv-h1" style="margin:0;font-family:${SERIF};font-size:34px;line-height:1.15;font-weight:500;color:${C.heading};">${input.heading}</h1>
      </td></tr>
      <tr><td class="sv-pad" style="padding:20px 40px 0;font-family:${SANS};font-size:15px;line-height:1.75;color:${C.ink};text-align:center;">${input.body}</td></tr>
      ${action}
      ${note}
      ${fallback}
      <tr><td style="padding:0 40px;"><div style="height:1px;line-height:1px;background:${C.line};">&nbsp;</div></td></tr>
      <tr><td align="center" class="sv-pad" style="padding:24px 40px 30px;font-family:${SANS};font-size:12px;line-height:1.7;color:${C.muted};">
        <div style="font-family:${SERIF};font-size:20px;color:${C.heading};">Svinamkopa</div>
        <div style="font-family:${SERIF};font-style:italic;font-size:15px;color:${C.sage};margin:2px 0 12px;">Your story, beautifully together.</div>
        ${input.footer}<br>
        <a href="${SITE_URL}" style="color:${C.sageDark};text-decoration:none;">svinamkopa.lv</a>
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;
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
      eyebrow: 'Your invitation',
      note: `This link works until <strong>${escape(expires)}</strong>. If it has expired, ask your organiser to send a new one.`,
      footer: 'You are receiving this because your wedding organiser set up your wedding site on Svinamkopa.',
      preheader: `${from} set up your wedding site. Choose a password and it is yours.`,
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
      eyebrow: 'Team invitation',
      note: `This link works until <strong>${escape(expires)}</strong>.`,
      footer: 'You are receiving this because a wedding organiser invited you to their team on Svinamkopa.',
      preheader: `${who} invited you to join ${input.organizationName} on Svinamkopa.`,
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
      eyebrow: 'Wedding access',
      footer: 'You are receiving this because a wedding organiser added your account to their wedding.',
      preheader: `You now have access to ${input.weddingName} on Svinamkopa.`,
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
      eyebrow: 'Account security',
      note: `This link works for <strong>${input.expiresInMinutes} minutes</strong> and can be used once.`,
      footer: 'If you did not ask for this, ignore this email. Your password has not changed.',
      preheader: 'Choose a new password for your Svinamkopa account.',
    }),
  };
}

const CODE_COPY: Record<'signup' | 'login' | 'reset', { eyebrow: string; heading: string; lead: string; subject: string }> = {
  signup: {
    eyebrow: 'Welcome to Svinamkopa',
    heading: 'Confirm your email',
    lead: 'Enter this code to confirm your email address and open your new account.',
    subject: 'Your Svinamkopa confirmation code',
  },
  login: {
    eyebrow: 'Account security',
    heading: 'Your sign-in code',
    lead: 'Enter this code to finish signing in to your account.',
    subject: 'Your Svinamkopa sign-in code',
  },
  reset: {
    eyebrow: 'Account security',
    heading: 'Reset your password',
    lead: 'Enter this code to choose a new password for your account.',
    subject: 'Your Svinamkopa password reset code',
  },
};

/** A six-digit one-time code: confirming a new account, signing in, or resetting a password. */
export function authCodeEmail(input: {
  to: string;
  name: string | null;
  code: string;
  purpose: 'signup' | 'login' | 'reset';
  expiresInMinutes: number;
}): MailMessage {
  const copy = CODE_COPY[input.purpose];
  const greeting = input.name ? `Hi ${input.name},` : 'Hi,';
  return {
    to: input.to,
    sender: 'security',
    subject: `${copy.subject}: ${input.code}`,
    text:
      `${greeting}

${copy.lead}

${input.code}

` +
      `The code works for ${input.expiresInMinutes} minutes and can be used once. ` +
      'If this was not you, ignore this email and nobody can get in without the code.',
    html: layout({
      eyebrow: copy.eyebrow,
      heading: copy.heading,
      body: `<p style="margin:0 0 12px;">${escape(greeting)}</p><p style="margin:0;">${escape(copy.lead)}</p>`,
      code: input.code,
      note: `This code works for <strong>${input.expiresInMinutes} minutes</strong> and can be used once. Never share it with anyone.`,
      footer: 'If you did not ask for this code, ignore this email. Nobody can get in without it.',
      preheader: `${input.code} is your Svinamkopa code. It works for ${input.expiresInMinutes} minutes.`,
    }),
  };
}
