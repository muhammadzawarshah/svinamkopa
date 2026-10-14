import type { Metadata } from 'next';
import { Cormorant_Garamond, Montserrat } from 'next/font/google';
import { AccessGate } from '@/components/AccessGate';
import './globals.css';
const serif = Cormorant_Garamond({ subsets: ['latin'], variable: '--font-serif', weight: ['400', '500', '600', '700'] });
const sans = Montserrat({ subsets: ['latin'], variable: '--font-sans', weight: ['400', '500', '600', '700'] });
export const metadata: Metadata = { title: 'Aija & Abhi | Passport Invitation', description: 'Wedding celebration, live stream, itinerary, gallery, and guest memories.' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang='en'><body className={`${serif.variable} ${sans.variable}`}><AccessGate>{children}</AccessGate></body></html>; }
