'use client';

import { avatarColorFor } from '@/lib/memory-model';

export type Contributor = { name: string; colorSeed: number; photos: number };

/**
 * Cover photo and profile block.
 *
 * These two have no counterpart in memories-fb-wedding-colors.html — the
 * reference opens straight into the stories row. Everything here is therefore
 * built from the reference's own vocabulary (card surface, var(--sh), the
 * 10px radius, the same type scale) rather than invented: cover, a 120px
 * crest overlapping it, a memories title, a keepsake line, and the faces of the guests
 * who have shared.
 *
 * The cover image is intentionally fixed to the memories banner in public.
 * It is not editable from the memories page, including by a super-admin.
 */
export function Cover({
  coupleNames,
  contributors,
}: {
  coupleNames: string;
  contributors: Contributor[];
}) {
  const cover = '/banner.jpg';

  return (
    <section className="cover-block">
      <div className="cover">
        {cover ? (
          <picture style={{ display: 'block', width: '100%', height: '100%' }}>
            <source srcSet="/banner.webp" type="image/webp" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={cover} alt="" fetchPriority="high" />
          </picture>
        ) : (
          <span className="cover-blank" aria-hidden />
        )}
      </div>

      <div className="profile">
        <h1 className="profile-name">{`${coupleNames}'s Memories`}</h1>

        {contributors.length > 0 && (
          <div className="faces" hidden style={{ display: 'none' }}>
            <div className="faces-row">
              {contributors.slice(0, 8).map((person) => (
                <span
                  key={person.name}
                  className="face"
                  style={{ background: avatarColorFor(person.colorSeed) }}
                  title={`${person.name} — ${person.photos} photo${person.photos === 1 ? '' : 's'}`}
                >
                  {person.name.trim().slice(0, 2).toUpperCase()}
                </span>
              ))}
            </div>
            <span className="faces-label">
              {contributors.length} {contributors.length === 1 ? 'guest has' : 'guests have'} shared
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
