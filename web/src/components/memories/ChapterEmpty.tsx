export function ChapterEmpty({ eventTitle, onAdd }: { eventTitle: string; onAdd: () => void }) {
  return (
    <div className="mem-chapter-empty">
      <p className="mem-chapter-empty-title">No photos from {eventTitle} yet</p>
      <p className="mem-chapter-empty-body">Be the first to add a memory from this moment.</p>
      <button type="button" className="primary-button" onClick={onAdd}>Add the first one</button>
    </div>
  );
}
