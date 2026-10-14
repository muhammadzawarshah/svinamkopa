const HEIGHT_RATIOS = [1.2, 0.8, 1.4, 1, 0.9, 1.3, 1.1, 0.75];

/** Skeleton tiles at varied heights matching the masonry rhythm — never a spinner. */
export function MemorySkeleton({ count = 8 }: { count?: number }) {
  return (
    <ul className="mem-grid" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className="mem-skeleton-item" style={{ aspectRatio: `1 / ${HEIGHT_RATIOS[i % HEIGHT_RATIOS.length]}` }}>
          <div className="mem-skeleton-tile" />
        </li>
      ))}
    </ul>
  );
}
