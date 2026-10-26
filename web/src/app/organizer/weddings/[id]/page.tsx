import { WeddingDetailApp } from '@/components/platform/WeddingDetailApp';

/** Fonts and styles come from the organiser layout, which both pages share. */
export default async function OrganizerWeddingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <WeddingDetailApp key={id} weddingId={id} />;
}
