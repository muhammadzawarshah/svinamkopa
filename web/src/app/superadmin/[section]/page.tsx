import { notFound } from 'next/navigation';
import { SuperAdminConsole } from '@/components/platform/SuperAdminConsole';
import { ADMIN_SECTIONS, isAdminSection } from '@/lib/superadmin-sections';

type Props = { params: Promise<{ section: string }> };

export async function generateMetadata({ params }: Props) {
  const { section } = await params;
  return { title: isAdminSection(section) ? `${ADMIN_SECTIONS[section].title} | Super Admin` : 'Super Admin' };
}

/** /superadmin/accounts, /superadmin/payments, … — one URL per console section. */
export default async function SuperAdminSectionPage({ params }: Props) {
  const { section } = await params;
  // The overview lives at /superadmin itself.
  if (!isAdminSection(section) || section === 'overview') notFound();
  return <SuperAdminConsole section={section} />;
}
