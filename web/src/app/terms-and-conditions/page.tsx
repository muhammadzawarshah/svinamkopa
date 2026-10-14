import { SiteHomeLink } from '@/components/SiteHomeLink';

const sections = [
  {
    title: '1. Acceptance of Terms',
    body: [
      'By accessing or using A&A wedding, including our website, mobile applications, and related services, you agree to comply with these Terms and Conditions.',
      'If you do not agree with these Terms, you must not use the platform.',
    ],
  },
  {
    title: '2. About the Service',
    body: [
      'A&A wedding is a wedding and event management platform that allows event hosts, guests, suppliers, and authorised participants to organise, manage, and communicate regarding events.',
      'Features may include:',
    ],
    items: [
      'Event planning',
      'Guest management',
      'Invitations',
      'RSVP management',
      'Event schedules',
      'Messaging',
      'Media sharing',
      'Subscription services',
      'Supplier and vendor coordination',
    ],
  },
  {
    title: '3. Eligibility',
    body: [
      'You must be at least 18 years old or have the consent of a parent or legal guardian to use the platform.',
      'You must provide accurate and truthful information when creating an account.',
    ],
  },
  {
    title: '4. User Responsibilities',
    body: ['You agree to:'],
    items: [
      'Provide accurate information.',
      'Keep your account secure.',
      'Respect other users.',
      'Use the platform only for lawful purposes.',
      'Ensure any guest information you upload has been obtained lawfully.',
    ],
    after: ['You are responsible for all activities conducted through your account.'],
  },
  {
    title: '5. Event Organiser Responsibilities',
    body: ['Event organisers are responsible for:'],
    items: [
      'Managing invitations appropriately.',
      'Obtaining permission where required to upload guest information.',
      'Ensuring event information is accurate.',
      'Respecting privacy rights of guests and attendees.',
    ],
  },
  {
    title: '6. Prohibited Activities',
    body: ['Users must not:'],
    items: [
      'Harass, threaten, intimidate, or abuse others.',
      'Upload unlawful, offensive, discriminatory, or harmful content.',
      'Send spam or unsolicited communications.',
      'Impersonate another person or organisation.',
      'Attempt to gain unauthorised access to the platform.',
      'Upload malware, viruses, or malicious code.',
      'Use the platform for fraudulent activity.',
      'Interfere with platform security or operation.',
    ],
  },
  {
    title: '7. User Content',
    body: [
      'Users retain ownership of content they upload.',
      'By uploading content, you grant A&A wedding a limited licence to store, process, display, and distribute that content solely for providing platform services.',
      'You warrant that you have the rights necessary to upload such content.',
    ],
  },
  {
    title: '8. Intellectual Property',
    body: [
      'All platform software, branding, logos, designs, features, and content remain the property of A&A team or its licensors.',
      'Users may not copy, modify, distribute, or reverse engineer any part of the platform without written permission.',
    ],
  },
  {
    title: '9. Subscriptions and Payments',
    body: [
      'Certain features may require a paid subscription.',
      'Subscription fees, billing periods, and renewal terms will be displayed before purchase.',
      'Users may cancel subscriptions according to the cancellation process provided through the platform or app store.',
      'Refunds are subject to applicable laws and platform policies.',
    ],
  },
  {
    title: '10. Account Suspension and Termination',
    body: ['We may suspend or terminate accounts if users:'],
    items: [
      'Breach these Terms.',
      'Engage in abusive behaviour.',
      'Misuse the platform.',
      'Create security risks.',
      'Engage in unlawful activities.',
    ],
    after: ['Serious breaches may result in permanent account termination.'],
  },
  {
    title: '11. Limitation of Liability',
    body: ['To the fullest extent permitted by law, A&A wedding shall not be liable for:'],
    items: [
      'Event cancellations.',
      'Disputes between users.',
      'Loss of business opportunities.',
      'Indirect or consequential damages.',
      'User-generated content.',
    ],
    after: ['Our total liability shall not exceed the amount paid by the user during the previous 12 months.'],
  },
  {
    title: '12. Service Availability',
    body: [
      'We strive to maintain continuous service but do not guarantee uninterrupted access.',
      'Maintenance, upgrades, outages, or technical issues may occasionally affect availability.',
    ],
  },
  {
    title: '13. Privacy',
    body: ['Use of the platform is also governed by our Privacy Policy.'],
  },
  {
    title: '14. Changes to Terms',
    body: [
      'We may modify these Terms from time to time.',
      'Continued use of the platform after updates constitutes acceptance of the revised Terms.',
    ],
  },
  {
    title: '15. Governing Law',
    body: [
      'These Terms shall be governed by the laws of England and Wales unless otherwise required by applicable consumer protection laws.',
    ],
  },
  {
    title: '16. Contact',
    body: ['Legal enquiries may be directed to:', 'abbz@gmx.co.uk'],
  },
];

export default function TermsAndConditionsPage() {
  return (
    <main className="legal-page">
      <section className="legal-hero">
        <SiteHomeLink className="legal-back">Back to wedding site</SiteHomeLink>
        <span className="eyebrow">Guest policy</span>
        <h1>Terms and Conditions</h1>
        <p>
          Last Updated: June 2026
        </p>
      </section>
      <section className="legal-content" aria-label="Terms and Conditions content">
        {sections.map((section) => (
          <article key={section.title}>
            <h2>{section.title}</h2>
            {section.body.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
            {section.items && (
              <ul>
                {section.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
            {section.after?.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </article>
        ))}
      </section>
    </main>
  );
}
