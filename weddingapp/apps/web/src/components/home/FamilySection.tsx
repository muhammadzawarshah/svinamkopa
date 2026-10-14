import Image from 'next/image';
import { resolveMedia } from '@/lib/config';
import { classifyFamilySide, type FamilySideGroup } from '@/lib/family';
import type { FamilyMember, WeddingOverview } from '@/lib/types';

type Group = { key: FamilySideGroup; eyebrow: string; title: string; members: FamilyMember[] };

/** Couple & family, split into the groom's side and the bride's side. */
export function FamilySection({ members, overview }: {
  members: FamilyMember[];
  overview: WeddingOverview;
}) {
  const groom = overview.groomName?.trim() || '';
  const bride = overview.brideName?.trim() || '';

  const buckets: Record<FamilySideGroup, FamilyMember[]> = { couple: [], groom: [], bride: [], other: [] };
  for (const member of members) {
    buckets[classifyFamilySide(member.side, groom, bride)].push(member);
  }

  // Render order: the couple first, then groom's side, bride's side, and any
  // members that haven't been assigned a side yet.
  const groups: Group[] = [
    { key: 'couple', eyebrow: 'Where it begins', title: 'The Couple', members: buckets.couple },
    { key: 'groom', eyebrow: "Groom's side", title: groom ? `${groom}'s Family` : "Groom's Family", members: buckets.groom },
    { key: 'bride', eyebrow: "Bride's side", title: bride ? `${bride}'s Family` : "Bride's Family", members: buckets.bride },
    { key: 'other', eyebrow: 'With love', title: 'Family & friends', members: buckets.other },
  ];

  return (
    <section className="content-section" id="family">
      <div className="section-heading">
        <span className="eyebrow">Our people</span>
        <h2>Couple &amp; family</h2>
      </div>

      {groups.map((group) =>
        group.members.length === 0 ? null : (
          <div className="family-group" key={group.key}>
            <div className="family-group-head">
              <span className="eyebrow">{group.eyebrow}</span>
              <h3>{group.title}</h3>
            </div>
            <div className="family-grid">
              {group.members.map((member) => (
                <article className="family-card" key={member.id}>
                  <div className="family-image">
                    <Image src={resolveMedia(member.imageUrl)} alt={member.name} fill unoptimized />
                  </div>
                  <span>{member.side}</span>
                  <h3>{member.name}</h3>
                  <p>{member.relation}</p>
                </article>
              ))}
            </div>
          </div>
        ),
      )}
    </section>
  );
}
