import { EMPTY_REACTIONS, type ReactionState } from '@/lib/reactions';
import type { GuestUpload } from '@/lib/types';
import { MemoryTile } from './MemoryTile';
import { AddTile } from './AddTile';

/** CSS-columns masonry: 3 columns desktop, 2 tablet, 1 mobile (see globals.css). */
export function MemoryGrid({ memories, reactions, onReactionChange, onOpen, eventTitle, onAdd }: {
  memories: GuestUpload[];
  reactions: Record<string, ReactionState>;
  onReactionChange: (id: string, next: ReactionState) => void;
  onOpen: (id: string) => void;
  eventTitle: string;
  onAdd: () => void;
}) {
  return (
    <ul className="mem-grid">
      {memories.map((memory, index) => (
        <MemoryTile
          key={memory.id}
          memory={memory}
          featured={index === 0}
          staggerIndex={index % 12}
          reaction={reactions[memory.id] ?? EMPTY_REACTIONS}
          onReactionChange={(next) => onReactionChange(memory.id, next)}
          onOpen={() => onOpen(memory.id)}
        />
      ))}
      <AddTile eventTitle={eventTitle} onOpen={onAdd} />
    </ul>
  );
}
