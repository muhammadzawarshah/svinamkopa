'use client';

import Link from 'next/link';
import { useSiteHome } from '@/lib/site-home';

/** "Back to the wedding site", from anywhere — including server-rendered pages. */
export function SiteHomeLink({ className, children }: {
  className?: string;
  children: React.ReactNode;
}) {
  const href = useSiteHome();
  return <Link className={className} href={href}>{children}</Link>;
}
