import { notFound } from 'next/navigation';
import { DeveloperDashboard, type DeveloperSection } from '@/components/developer/DeveloperDashboard';
const sections = ['system', 'credits', 'activity', 'account'];
export const metadata = { title: 'Developer console | Svinamkopa', robots: { index: false, follow: false } };
export default async function Page({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (!sections.includes(section)) notFound();
  return <DeveloperDashboard section={section as DeveloperSection} />;
}
