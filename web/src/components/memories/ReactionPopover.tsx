'use client';

import { REACTIONS, REACTION_NAMES } from '@/lib/reactions';

/** The five-reaction picker. A reactor has at most one active choice. */
export function ReactionPopover({ myReaction, onPick, className }: {
  myReaction: string | null;
  onPick: (emoji: string) => void;
  className?: string;
}) {
  return (
    <div className={className ? `mem-reaction-popover ${className}` : 'mem-reaction-popover'} role="menu">
      {REACTIONS.map((emoji) => {
        const active = myReaction === emoji;
        return (
          <button
            key={emoji}
            type="button"
            role="menuitemradio"
            aria-checked={active}
            aria-label={`React ${REACTION_NAMES[emoji] ?? emoji}`}
            className={active ? 'active' : undefined}
            onClick={(event) => { event.stopPropagation(); onPick(emoji); }}
          >
            {emoji}
          </button>
        );
      })}
    </div>
  );
}
