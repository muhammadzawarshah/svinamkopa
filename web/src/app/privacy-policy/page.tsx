import { publicPageMetadata } from '@/lib/seo';
import { LegalDocument } from '@/components/legal/LegalDocument';

const sections = [
  {
    title: '1. Who We Are',
    body: [
      'Svinamkopa is a wedding planning and guest platform made up of the svinamkopa.lv website and the Svinamkopa mobile app.',
      'This policy explains what personal data we collect, why we collect it, who we share it with, and the choices you have.',
    ],
  },
  {
    title: '2. Information We Collect',
    body: ['Depending on how you use Svinamkopa, we collect:'],
    items: [
      'Account details: your name, email address, phone number (optional), job role (optional) and a securely hashed password.',
      'Wedding details entered by couples and organisers: names, dates, venues, schedules, family information, guest lists, budgets, tasks and planning notes.',
      'Guest content: the name you enter, and the photos, videos, voice notes, captions, comments and reactions you share.',
      'Questions you ask the wedding assistant.',
      'Payment records: the package bought, amount and status. Card and PayPal details are entered directly with Stripe or PayPal and never reach our servers.',
      'Technical data: sign-in times, IP address, browser or device type, and a device token used to deliver push notifications.',
    ],
  },
  {
    title: '3. How We Use Your Information',
    body: ['We use this information:'],
    items: [
      'To run your wedding website and app, and show guests the content the couple has chosen to share.',
      'To display guest photos and videos in the wedding gallery and memories feed, and let couples and organisers manage or remove shared content.',
      'To send sign-in codes, invitations, meeting confirmations and notifications you have asked for.',
      'To process package purchases and keep payment records.',
      'To answer guest questions with the wedding assistant and to translate content between English and Latvian.',
      'To keep the service secure, prevent abuse and investigate reported content.',
    ],
  },
  {
    title: '4. AI Features',
    body: [
      'The wedding assistant and automatic translation are powered by third-party AI models accessed through OpenRouter (with OpenAI as a fallback).',
      'When you use them, your question or the text being translated, together with the public details of the wedding needed to answer it, is sent to that provider to generate a response. We do not send your password, payment details or private planning records.',
      'The mobile app asks for your permission before your first question is sent. You can use every other part of Svinamkopa without using the assistant.',
    ],
  },
  {
    title: '5. Who We Share Data With',
    body: ['We do not sell your personal data. We share it only with the service providers that help us run Svinamkopa:'],
    items: [
      'Stripe and PayPal, to take payments.',
      'OpenRouter and OpenAI, for the wedding assistant and translation.',
      'Google Firebase Cloud Messaging, to deliver push notifications.',
      'Our email provider, to send sign-in codes and notifications.',
      'Our hosting provider, on whose servers Svinamkopa runs.',
    ],
  },
  {
    title: '6. Who Can See Wedding Content',
    body: [
      'Wedding content is visible to the couple, the organiser and team members they invite, and guests who join with that wedding\'s code.',
      'Guest photos and videos are published to the wedding gallery and memories feed after upload. The couple or organiser can manage or remove shared content.',
    ],
  },
  {
    title: '7. How Long We Keep Data',
    body: [
      'We keep your data while your account or wedding is active. When an account is deleted, its personal data and the content it owns are removed from our live systems straight away. Copies in our backups are overwritten as those backups are replaced.',
      'Payment records may be kept for longer where accounting law requires it.',
    ],
  },
  {
    title: '8. Deleting Your Account',
    body: [
      'You can delete your account at any time in the app: open the account menu and choose "Delete account".',
      'Deleting a couple\'s own account also deletes their wedding, its guest content and its guest logins. Deleting an organiser or team member account removes that login; weddings built for couples remain available to those couples.',
      'Guests do not have an account. To remove something you shared, ask the couple, or contact us below.',
    ],
  },
  {
    title: '9. Your Rights',
    body: [
      'Under the GDPR you may ask to access, correct, export or delete your personal data, and object to or restrict how we use it. You may also complain to your data protection authority; in Latvia this is the Data State Inspectorate (Datu valsts inspekcija).',
    ],
  },
  {
    title: '10. Reporting Content',
    body: [
      'Guests can report any photo, video or comment from the app. Reports go to the couple and organiser, who can remove the content. We act on reports of illegal or abusive content within 24 hours.',
    ],
  },
  {
    title: '11. Children',
    body: ['Svinamkopa is not directed at children under 16, and we do not knowingly collect their personal data.'],
  },
  {
    title: '12. Security',
    body: [
      'Passwords are stored only as secure hashes, connections are encrypted with HTTPS, and wedding content is separated so each wedding sees only its own data.',
      'You are responsible for keeping your password, access codes and wedding links confidential. We are not responsible for access that results from them being shared or leaked from your side, unless it was caused by a failure of our own security.',
    ],
  },
  {
    title: '13. Changes to This Policy',
    body: ['We may update this policy. We will change the date below and, for significant changes, tell signed-in users.', 'Last updated: 5 November 2026.'],
  },
  {
    title: '14. Contact',
    body: ['Privacy questions and requests may be directed to:', 'abbz@gmx.co.uk'],
  },
];

export function generateMetadata() {
  return publicPageMetadata('privacy');
}

export default function PrivacyPolicyPage() {
  return <LegalDocument kind="privacy" title="Privacy Policy" accent="Policy" intro="How Svinamkopa collects, uses and protects your personal data." sections={sections} />;
}
