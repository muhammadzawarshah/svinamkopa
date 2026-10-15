import { DM_Sans, Italiana } from 'next/font/google';
import '@/styles/auth.css';
import '@/styles/auth-editorial.css';

const display = Italiana({
  subsets: ['latin'],
  weight: '400',
  variable: '--font-auth-display',
  display: 'swap',
});
const body = DM_Sans({
  subsets: ['latin'],
  variable: '--font-auth-body',
  display: 'swap',
});

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <div className={`${display.variable} ${body.variable}`}>{children}</div>;
}
