import type { MailMessage } from './mail.service';

/** Keeps user-supplied names from breaking (or injecting into) the markup. */
function escape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Absolute site address for links; emails cannot use relative URLs. */
const SITE_URL = (process.env.APP_URL || 'https://svinamkopa.lv').replace(/\/$/, '');

const INK = '#3f4537';
const MUTED = '#797b73';
const SAGE = '#60664f';
const LINE = '#e5e1d8';
const PAGE = '#f4f2ec';
const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const SERIF = "Georgia, 'Times New Roman', serif";

/**
 * One light layout for every message: a small logo and name, a white card
 * with the heading, a few lines and one button or code, and a short footer.
 * Fluid all the way down (it holds together at a 150px-wide preview pane):
 * no fixed widths, small padding, and long links break onto the next line.
 */
function layout(input: {
  language?: 'en' | 'lv';
  heading: string;
  body: string;
  /** The button; a code email has none. */
  ctaLabel?: string;
  ctaUrl?: string;
  /** A one-time code shown in place of the button. */
  code?: string;
  /** A short line under the button, e.g. when a link expires. */
  note?: string;
  footer: string;
  /** Inbox preview text shown next to the subject. */
  preheader: string;
}): string {
  const action = input.code
    ? `<div style="margin:18px 0;padding:12px 4px;border-radius:10px;background:${PAGE};text-align:center;font-size:22px;line-height:1.2;font-weight:700;letter-spacing:2px;color:${INK};white-space:nowrap;">${escape(input.code)}</div>`
    : input.ctaUrl && input.ctaLabel
      ? `<p style="margin:18px 0;"><a href="${input.ctaUrl}" style="display:inline-block;max-width:100%;box-sizing:border-box;padding:11px 20px;border-radius:999px;background:${SAGE};color:#ffffff;font-weight:600;text-decoration:none;word-break:break-word;">${escape(input.ctaLabel)}</a></p>`
      : '';
  const note = input.note ? `<p style="margin:0 0 10px;font-size:13px;color:${MUTED};">${input.note}</p>` : '';
  const fallback = !input.code && input.ctaUrl
    ? `<p style="margin:0;font-size:12px;color:${MUTED};word-break:break-all;">Or open: <a href="${input.ctaUrl}" style="color:${SAGE};">${input.ctaUrl}</a></p>`
    : '';
  return `<!DOCTYPE html>
<html lang="${input.language ?? 'en'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(input.heading.replace(/<[^>]+>/g, ''))}</title>
</head>
<body style="margin:0;padding:0;background:${PAGE};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escape(input.preheader)}</div>
<div style="max-width:480px;margin:0 auto;padding:20px 8px;font-family:${FONT};font-size:15px;line-height:1.55;color:${INK};word-wrap:break-word;overflow-wrap:break-word;">
  <div style="text-align:center;margin:0 0 14px;">
    <a href="${SITE_URL}" style="text-decoration:none;color:${SAGE};">
      <img src="${SITE_URL}/brand/email-logo.jpg" width="44" height="44" alt="" style="display:inline-block;width:44px;height:44px;border-radius:50%;border:0;">
      <div style="margin-top:4px;font-family:${SERIF};font-size:16px;color:${SAGE};">Svinamkopa</div>
    </a>
  </div>
  <div style="background:#ffffff;border:1px solid ${LINE};border-radius:12px;padding:20px 16px;">
    <h1 style="margin:0 0 12px;font-family:${SERIF};font-size:22px;line-height:1.3;font-weight:normal;color:${INK};">${input.heading}</h1>
    ${input.body}
    ${action}
    ${note}
    ${fallback}
  </div>
  <p style="margin:14px 8px 0;text-align:center;font-size:12px;line-height:1.5;color:${MUTED};">${input.footer}<br><a href="${SITE_URL}" style="color:${SAGE};">svinamkopa.lv</a></p>
</div>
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
        `<p style="margin:0 0 10px;">${escape(from)} set up your wedding site.</p>` +
        `<p style="margin:0;">Choose a password and it is yours — your guest code, your photos and your schedule, all in one place.</p>`,
      ctaLabel: 'Set up my account',
      ctaUrl: input.inviteUrl,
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
        `<p style="margin:0 0 10px;">${escape(who)} invited you to help run weddings on Svinamkopa.</p>` +
        `<p style="margin:0;">You will see the weddings you are put on — and nothing else.</p>`,
      ctaLabel: 'Join the team',
      ctaUrl: input.inviteUrl,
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
        `<p style="margin:0 0 10px;">${escape(greeting)}</p>` +
        '<p style="margin:0;">Someone asked to reset the password on this account. If that was you, choose a new one now.</p>',
      ctaLabel: 'Choose a new password',
      ctaUrl: input.resetUrl,
      note: `This link works for <strong>${input.expiresInMinutes} minutes</strong> and can be used once.`,
      footer: 'If you did not ask for this, ignore this email. Your password has not changed.',
      preheader: 'Choose a new password for your Svinamkopa account.',
    }),
  };
}

const CODE_COPY: Record<'signup' | 'login' | 'reset', { heading: string; lead: string; subject: string }> = {
  signup: {
    heading: 'Confirm your email',
    lead: 'Enter this code to confirm your email address and open your new account.',
    subject: 'Your Svinamkopa confirmation code',
  },
  login: {
    heading: 'Your sign-in code',
    lead: 'Enter this code to finish signing in to your account.',
    subject: 'Your Svinamkopa sign-in code',
  },
  reset: {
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
      heading: copy.heading,
      body: `<p style="margin:0 0 10px;">${escape(greeting)}</p><p style="margin:0;">${escape(copy.lead)}</p>`,
      code: input.code,
      note: `This code works for <strong>${input.expiresInMinutes} minutes</strong> and can be used once. Never share it with anyone.`,
      footer: 'If you did not ask for this code, ignore this email. Nobody can get in without it.',
      preheader: `${input.code} is your Svinamkopa code. It works for ${input.expiresInMinutes} minutes.`,
    }),
  };
}

/** Meeting messages use the same branded shell as invitations and account mail. */
export function meetingEmailHtml(input: {
  language: 'en' | 'lv';
  reminder: boolean;
  title: string;
  organizerName: string;
  startsAt: string;
  timeZone: string;
}): string {
  const lv = input.language === 'lv', locale = lv ? 'lv-LV' : 'en-GB';
  const date = new Date(input.startsAt);
  const day = new Intl.DateTimeFormat(locale, { dateStyle: 'full', timeZone: input.timeZone }).format(date);
  const time = new Intl.DateTimeFormat(locale, { timeStyle: 'short', timeZone: input.timeZone }).format(date);
  const heading = input.reminder
    ? (lv ? 'Tikšanās atgādinājums' : 'Meeting reminder')
    : (lv ? 'Tikšanās ir rezervēta' : 'Your meeting is booked');
  const lead = input.reminder
    ? (lv ? `Atgādinājums par tikšanos ar ${input.organizerName}.` : `A reminder for your meeting with ${input.organizerName}.`)
    : (lv ? `Jūsu tikšanās ar ${input.organizerName} ir apstiprināta.` : `Your meeting with ${input.organizerName} is confirmed.`);
  const details = [
    [lv ? 'Tikšanās' : 'Meeting', input.title],
    [lv ? 'Organizators' : 'Organiser', input.organizerName],
    [lv ? 'Datums' : 'Date', day],
    [lv ? 'Laiks' : 'Time', time],
    [lv ? 'Laika josla' : 'Time zone', input.timeZone],
  ];
  return layout({
    language: input.language,
    heading,
    body: `<p style="margin:0 0 16px;">${escape(lead)}</p>` +
      `<div style="padding:4px 14px;border:1px solid ${LINE};border-radius:10px;background:${PAGE};">` +
      details.map(([label, value]) => `<p style="margin:12px 0;overflow-wrap:anywhere;"><span style="display:block;font-size:12px;color:${MUTED};">${escape(label)}</span><strong style="font-size:15px;font-weight:600;color:${INK};">${escape(value)}</strong></p>`).join('') + '</div>',
    note: lv ? 'Ja vēlaties mainīt tikšanās laiku, sazinieties ar organizatoru.' : 'To change your meeting, please contact your organiser.',
    footer: lv ? 'Jūs saņemat šo e-pastu, jo organizators rezervēja jums tikšanos platformā Svinamkopa.' : 'You are receiving this because an organiser booked a meeting with you on Svinamkopa.',
    preheader: `${input.title} — ${day}, ${time} (${input.timeZone}).`,
  });
}

/** Confirmation sent right after a user deletes their Svinamkopa account. */
export function accountDeletedEmail(input: {
  to: string;
  fullName: string;
}): MailMessage {
  const firstName = input.fullName.trim().split(/\s+/)[0] || 'there';
  return {
    to: input.to,
    sender: 'security',
    subject: 'Your Svinamkopa account has been deleted',
    text:
      `Hi ${firstName},\n\n` +
      `This email confirms that your Svinamkopa account (${input.to}) has been permanently deleted.\n\n` +
      `If you ever decide to come back, you are always welcome to create a new account anytime at ${SITE_URL}/signup.`,
    html: layout({
      heading: 'Your account has been deleted',
      body:
        `<p style="margin:0 0 10px;">Hi ${escape(firstName)},</p>` +
        `<p style="margin:0 0 10px;">This email confirms that your Svinamkopa account (<strong>${escape(input.to)}</strong>) has been deleted.</p>` +
        `<p style="margin:0;">We are sorry to see you go. If you ever want to plan or celebrate with us again, you are always welcome back.</p>`,
      ctaLabel: 'Visit Svinamkopa',
      ctaUrl: SITE_URL,
      footer: 'You are receiving this email to confirm the deletion of your Svinamkopa account.',
      preheader: 'Confirmation that your Svinamkopa account has been deleted.',
    }),
  };
}

/** Sent when a previously deleted account signs up again. */
export function welcomeBackRejoinedEmail(input: {
  to: string;
  fullName: string;
}): MailMessage {
  const firstName = input.fullName.trim().split(/\s+/)[0] || 'there';
  return {
    to: input.to,
    sender: 'security',
    subject: 'Welcome back! Thanks for rejoining Svinamkopa',
    text:
      `Hi ${firstName},\n\n` +
      `Welcome back — thanks for rejoining Svinamkopa! Your new account is ready with a fresh 2-day free trial.\n\n` +
      `Open your dashboard at ${SITE_URL}/dashboard.`,
    html: layout({
      heading: 'Welcome back! Thanks for rejoining',
      body:
        `<p style="margin:0 0 10px;">Hi ${escape(firstName)},</p>` +
        `<p style="margin:0 0 10px;">We are so glad to have you back on Svinamkopa. Thank you for rejoining us!</p>` +
        `<p style="margin:0;">Your new workspace is ready with a fresh 2-day free trial so you can pick up right where you left off.</p>`,
      ctaLabel: 'Open Svinamkopa',
      ctaUrl: `${SITE_URL}/dashboard`,
      footer: 'You are receiving this because you rejoined Svinamkopa.',
      preheader: 'Welcome back! Thanks for rejoining Svinamkopa.',
    }),
  };
}
