import { publicPageMetadata } from '@/lib/seo';
import { LegalDocument } from '@/components/legal/LegalDocument';

const guidelines = [
  {
    title: 'Our Purpose',
    body: [
      "A&A wedding exists to help people celebrate life's important moments through weddings, parties, family gatherings, and special events.",
      'We expect all users to contribute positively and respectfully.',
    ],
  },
  {
    title: 'Be Respectful',
    body: ['Users must:'],
    items: [
      'Treat others with courtesy and respect.',
      'Communicate professionally.',
      'Respect cultural, religious, and personal differences.',
      'Avoid offensive or inappropriate behaviour.',
    ],
  },
  {
    title: 'Harassment and Abuse',
    body: ['The following are prohibited:'],
    items: [
      'Bullying',
      'Harassment',
      'Hate speech',
      'Threats',
      'Intimidation',
      'Discriminatory language',
      'Stalking',
      'Repeated unwanted contact',
    ],
  },
  {
    title: 'Authentic Information',
    body: ['Users must not:'],
    items: [
      'Create fake accounts.',
      'Misrepresent identities.',
      'Provide false event information.',
      'Mislead guests or suppliers.',
    ],
  },
  {
    title: 'Privacy and Confidentiality',
    body: ['Users must respect the privacy of others.', 'Do not:'],
    items: [
      'Share personal information without permission.',
      'Publish private contact details.',
      'Access event information you are not authorised to view.',
      'Download or distribute private event content without consent.',
    ],
  },
  {
    title: 'Appropriate Content',
    body: ['Content must not include:'],
    items: [
      'Illegal material.',
      'Pornographic content.',
      'Violent or graphic content.',
      'Hate speech.',
      'Fraudulent material.',
      'Copyright infringement.',
      'Malicious software.',
    ],
  },
  {
    title: 'Event Integrity',
    body: ['Users must not:'],
    items: [
      'Create fake events.',
      'Manipulate RSVP responses.',
      'Abuse invitation systems.',
      'Use the platform for scams or fraudulent fundraising.',
    ],
  },
  {
    title: 'Platform Security',
    body: ['Users must not:'],
    items: [
      'Attempt to hack or disrupt the platform.',
      'Circumvent security controls.',
      'Access accounts belonging to others.',
      'Exploit bugs or vulnerabilities.',
    ],
  },
  {
    title: 'Reporting Concerns',
    body: [
      'Users may report inappropriate behaviour, content, or security concerns through the platform support channels.',
      'Reports will be reviewed promptly and fairly.',
    ],
  },
  {
    title: 'Enforcement',
    body: ['Depending on severity, violations may result in:'],
    items: [
      'Warnings',
      'Content removal',
      'Temporary restrictions',
      'Account suspension',
      'Permanent account termination',
      'Reporting to relevant authorities',
    ],
  },
  {
    title: 'Building a Positive Community',
    body: ['We encourage users to:'],
    items: [
      'Support fellow users.',
      'Share accurate information.',
      'Celebrate respectfully.',
      'Help create safe and welcoming events for everyone.',
    ],
  },
];

export function generateMetadata() {
  return publicPageMetadata('community');
}

export default function CommunityGuidelinesPage() {
  return <LegalDocument kind="community" title="Community Guidelines and Acceptable Use Policy" accent="and Acceptable Use Policy" intro="Guidance for a respectful, welcoming community." sections={guidelines} />;
}
