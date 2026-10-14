import { Plus } from 'lucide-react';

/** Always the last item in a chapter's grid, including when the chapter is empty. */
export function AddTile({ eventTitle, onOpen }: { eventTitle: string; onOpen: () => void }) {
  return (
    <li className="mem-add-tile-item">
      <button type="button" className="mem-add-tile" onClick={onOpen}>
        <Plus size={22} />
        <span>Add to {eventTitle}</span>
      </button>
    </li>
  );
}
