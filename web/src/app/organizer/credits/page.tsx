import { Suspense } from 'react';
import { OrganizerCreditsApp } from '@/components/platform/OrganizerCreditsApp';
export const metadata = { title: 'Credits & packages | Svinamkopa' };
export default function Page() { return <Suspense fallback={<p>Loading credits...</p>}><OrganizerCreditsApp /></Suspense>; }
