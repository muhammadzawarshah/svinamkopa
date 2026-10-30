'use client';

import { useState } from 'react';
import Image from 'next/image';
import { isLocalAsset, resolveMedia } from '@/lib/config';
import { Lightbox } from '@/components/Lightbox';
import type { FamilyMember } from '@/lib/types';

/** One family member; clicking the photo opens it full-screen in a lightbox. */
export function FamilyCard({ member, showRelation }: {
  member: FamilyMember;
  showRelation: boolean;
}) {
  const [open, setOpen] = useState(false);
  // All photos for this member (fall back to the single cover image), resolved.
  const rawImages = member.images && member.images.length ? member.images : [member.imageUrl];
  const images = rawImages.filter(Boolean).map(resolveMedia);
  const src = images[0] ?? resolveMedia(member.imageUrl);

  return (
    <article className="family-card">
      <button
        type="button"
        className="family-image"
        onClick={() => setOpen(true)}
        aria-label={`View photo of ${member.name}`}
      >
        <Image
          src={src}
          alt={member.name}
          fill
          sizes="(max-width: 560px) 100vw, (max-width: 900px) 50vw, 25vw"
          unoptimized={!isLocalAsset(src)}
        />
      </button>
      {showRelation ? <span>{(member.relation ?? '').trim()}</span> : null}
      <h3>{member.name}</h3>
      {open && (
        <Lightbox
          src={src}
          images={images}
          isVideo={false}
          alt={member.name}
          title={member.name}
          description={member.description}
          justify
          onClose={() => setOpen(false)}
        />
      )}
    </article>
  );
}
