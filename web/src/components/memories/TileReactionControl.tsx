'use client';

import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Heart } from 'lucide-react';
import { getReactorId, toggleReaction, totalReactionsOf, myReactionOf, type ReactionState } from '@/lib/reactions';
import { ReactionPopover } from './ReactionPopover';

const LOVE = '❤️';
const LONG_PRESS_MS = 500;
const DOUBLE_TAP_MS = 300;
const DEBOUNCE_MS = 400;

/**
 * `variant="corner"` (default): the small heart affordance on a tile — click
 * opens the 5-reaction popover; on touch, double-tap loves it directly and
 * long-press opens the popover.
 * `variant="row"`: the always-visible reaction row inside the lightbox — no
 * gesture handling needed, every option is already a direct tap target.
 * Both commit optimistically and debounce the network write by 400ms so a
 * quick change of mind only sends the final choice.
 */
export function TileReactionControl({ uploadId, state, onChange, variant = 'corner' }: {
  uploadId: string;
  state: ReactionState;
  onChange: (next: ReactionState) => void;
  variant?: 'corner' | 'row';
}) {
  const [open, setOpen] = useState(false);
  const lastTap = useRef(0);
  const pressTimer = useRef<number | undefined>(undefined);
  const debounceTimer = useRef<number | undefined>(undefined);
  const myReaction = myReactionOf(state);
  const total = totalReactionsOf(state);

  function commit(emoji: string) {
    const had = myReaction === emoji;
    const counts = { ...state.counts };
    if (myReaction) counts[myReaction] = Math.max(0, (counts[myReaction] ?? 0) - 1);
    if (!had) counts[emoji] = (counts[emoji] ?? 0) + 1;
    onChange({ counts, mine: had ? [] : [emoji] });

    window.clearTimeout(debounceTimer.current);
    debounceTimer.current = window.setTimeout(() => {
      void (async () => {
        const fresh = await toggleReaction(uploadId, emoji, getReactorId());
        if (fresh) onChange(fresh);
      })();
    }, DEBOUNCE_MS);
  }

  if (variant === 'row') {
    return (
      <div className="mem-reaction-row">
        <ReactionPopover myReaction={myReaction} onPick={commit} />
        {total > 0 && <span className="mem-reaction-total">{total}</span>}
      </div>
    );
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    event.stopPropagation();
    pressTimer.current = window.setTimeout(() => setOpen(true), LONG_PRESS_MS);
  }
  function handlePointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    event.stopPropagation();
    window.clearTimeout(pressTimer.current);
    const now = Date.now();
    if (now - lastTap.current < DOUBLE_TAP_MS) {
      commit(LOVE);
      lastTap.current = 0;
    } else {
      lastTap.current = now;
    }
  }

  return (
    <div
      className="mem-tile-reaction"
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => window.clearTimeout(pressTimer.current)}
    >
      <button
        type="button"
        className="mem-tile-reaction-btn"
        aria-label={myReaction ? 'Change your reaction' : 'React'}
        aria-pressed={!!myReaction}
        onClick={(event) => { event.stopPropagation(); setOpen((o) => !o); }}
      >
        <Heart size={14} fill={myReaction ? 'currentColor' : 'none'} />
        {total > 0 && <span>{total}</span>}
      </button>
      {open && (
        <ReactionPopover
          myReaction={myReaction}
          onPick={(emoji) => { commit(emoji); setOpen(false); }}
        />
      )}
    </div>
  );
}
