import Link from 'next/link';
import { resolveMedia } from '@/lib/config';
import { SiteHomeLink } from '@/components/SiteHomeLink';
import { avatarColorFor, AVATAR_COLORS } from '@/lib/memory-model';
import type { WeddingEvent } from '@/lib/types';
import type { Contributor } from './Cover';
import { LockIcon, PeopleSimpleIcon, PhotosIcon, StarIcon } from './icons';

/** The reference's `.ico` label for an event: a compact time glyph. The
 *  reference assumed "14:15" -> "1415"; real event times are free text like
 *  "8:00 pm", so this keeps the digits only and never overflows the 36px
 *  circle. No time at all renders the reference's dash. */
function eventBadge(time: string): string {
  const digits = (time ?? '').replace(/\D/g, '').slice(0, 4);
  return digits || '—';
}

/**
 * Left rail: profile link, the events list with times, and the way back to the
 * wedding site. Sticky, and hidden below 1250px along with the right rail.
 *
 * "Everyone who shared", "All photos" and "Biggest moments" are the
 * reference's links and have no destination yet.
 */
export function LeftRail({
  coupleNames,
  avatarUrl,
  events,
  onSelectEvent,
}: {
  coupleNames: string;
  avatarUrl?: string;
  events: WeddingEvent[];
  onSelectEvent: (eventId: string) => void;
}) {
  const avatar = resolveMedia(avatarUrl ?? '');
  return (
    <aside className="lrail">
      <div className="fb-nav">
        <button type="button" onClick={() => onSelectEvent('all')}>
          <span className="ico" style={avatar ? undefined : { background: AVATAR_COLORS[0] }}>
            {avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatar} alt="" />
            ) : (
              coupleNames.slice(0, 1).toUpperCase()
            )}
          </span>
          {coupleNames}
        </button>
        <button type="button" onClick={() => onSelectEvent('all')}>
          <span className="ico" style={{ background: AVATAR_COLORS[0] }}><PeopleSimpleIcon /></span>
          Everyone who shared
        </button>
        <button type="button" onClick={() => onSelectEvent('all')}>
          <span className="ico" style={{ background: AVATAR_COLORS[1] }}><PhotosIcon /></span>
          All photos
        </button>
        <button type="button" onClick={() => onSelectEvent('all')}>
          <span className="ico" style={{ background: AVATAR_COLORS[5] }}><StarIcon /></span>
          Biggest moments
        </button>

        <div className="sep" />
        <p className="rail-h">Events</p>
        {events.map((event, index) => (
          <button key={event.id} type="button" onClick={() => onSelectEvent(event.id)}>
            <span className="ico" style={{ background: avatarColorFor(index) }}>{eventBadge(event.eventTime)}</span>
            {event.title}
          </button>
        ))}

        <div className="sep" />
        <SiteHomeLink>
          <span className="ico" style={{ background: AVATAR_COLORS[2] }}>→</span>
          The wedding site
        </SiteHomeLink>
      </div>
      <p className="foot">
        <Link href="/terms-and-conditions">Terms</Link> · <Link href="/community-guidelines">Guidelines</Link>
        <br />
        Made for {coupleNames}
      </p>
    </aside>
  );
}

/**
 * Right rail: who has shared the most, and the time capsule card.
 *
 * The capsule's countdown is real when the wedding date parses; the sentence
 * under it describes a feature that does not exist yet.
 */
export function RightRail({ contributors, capsuleDays }: { contributors: Contributor[]; capsuleDays: number | null }) {
  return (
    <aside className="rrail">
      <div className="rh">Shared the most</div>
      {contributors.slice(0, 8).map((person) => (
        <div className="rrow" key={person.name}>
          <span className="av" style={{ background: avatarColorFor(person.colorSeed) }}>
            {person.name.trim().slice(0, 2).toUpperCase()}
          </span>
          <span className="n">{person.name}</span>
          <span className="s">{person.photos} photo{person.photos === 1 ? '' : 's'}</span>
        </div>
      ))}
      {contributors.length === 0 && <p className="rail-empty">Nobody has shared yet.</p>}

      <div className="sep" />
      <div className="cap-card">
        <LockIcon className="k" />
        <h4>{capsuleDays === null ? 'Opens on the first anniversary' : `Opens in ${capsuleDays} days`}</h4>
        <p>Guests will be able to leave a message that unlocks a year after the wedding.</p>
      </div>
    </aside>
  );
}
