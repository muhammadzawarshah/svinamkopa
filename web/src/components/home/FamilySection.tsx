import { classifyFamilySide, type FamilySideGroup } from '@/lib/family';
import type { FamilyMember, WeddingOverview } from '@/lib/types';
import { t, type Lang } from '@/lib/i18n';
import { FamilyCard } from './FamilyCard';

type Group = { key: FamilySideGroup; eyebrow: string; title: string; members: FamilyMember[] };

/** Couple & family, split into the groom's side and the bride's side. */
export function FamilySection({ members, overview, lang = 'en' }: {
  members: FamilyMember[];
  overview: WeddingOverview;
  lang?: Lang;
}) {
  const groom = overview.groomName?.trim() || '';
  const bride = overview.brideName?.trim() || '';

  const buckets: Record<FamilySideGroup, FamilyMember[]> = { couple: [], pet: [], groom: [], bride: [], other: [] };
  for (const member of members) {
    buckets[classifyFamilySide(member.side, groom, bride)].push(member);
  }

  // Render order: the couple first, then their pets, groom's side, bride's side,
  // and any members that haven't been assigned a side yet.
  const groups: Group[] = [
    { key: 'couple', eyebrow: t(lang, 'family.coupleEyebrow'), title: t(lang, 'family.couple'), members: buckets.couple },
    { key: 'pet', eyebrow: t(lang, 'family.petEyebrow'), title: t(lang, 'family.pets'), members: buckets.pet },
    { key: 'groom', eyebrow: t(lang, 'family.groomEyebrow'), title: groom ? `${groom} ${t(lang, 'family.familyOf')}` : t(lang, 'family.groomFamily'), members: buckets.groom },
    { key: 'bride', eyebrow: t(lang, 'family.brideEyebrow'), title: bride ? `${bride} ${t(lang, 'family.familyOf')}` : t(lang, 'family.brideFamily'), members: buckets.bride },
    { key: 'other', eyebrow: t(lang, 'family.otherEyebrow'), title: t(lang, 'family.other'), members: buckets.other },
  ];

  return (
    <section className="content-section" id="family">
      <div className="section-heading">
        <span className="eyebrow">{t(lang, 'family.eyebrow')}</span>
        <h2>{t(lang, 'family.title')}</h2>
      </div>

      {groups.map((group) =>
        group.members.length === 0 ? null : (
          <div className="family-group" key={group.key}>
            <div className="family-group-head">
              <span className="eyebrow">{group.eyebrow}</span>
              <h3>{group.title}</h3>
            </div>
            <div className="family-grid">
              {group.members.map((member) => {
                // The relation tag shows when it has text and the admin hasn't
                // hidden it for this member (member.showRelation toggle).
                const showRelation = member.showRelation !== false && (member.relation ?? '').trim() !== '';
                return <FamilyCard key={member.id} member={member} showRelation={showRelation} />;
              })}
            </div>
          </div>
        ),
      )}
    </section>
  );
}
