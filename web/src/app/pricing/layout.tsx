import { DM_Sans, Italiana } from 'next/font/google';
import '@/styles/landing.css';

// The supplied Swinamkopa reference uses Italiana headings and DM Sans text.
const display = Italiana({
  subsets: ['latin'],
  weight: '400',
  variable: '--font-spark-display',
  display: 'swap',
});
const body = DM_Sans({
  subsets: ['latin'],
  variable: '--font-spark-body',
  display: 'swap',
});

export default function PricingLayout({ children }: { children: React.ReactNode }) {
  return <div className={`${display.variable} ${body.variable}`}>{children}</div>;
}
