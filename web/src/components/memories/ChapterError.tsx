export function ChapterError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="mem-chapter-error">
      <p>Couldn&apos;t load the photos.</p>
      <button type="button" className="primary-button" onClick={onRetry}>Retry</button>
    </div>
  );
}
