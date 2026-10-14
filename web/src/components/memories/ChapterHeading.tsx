/** Display-face chapter name + subtitle, sitting on the translucent scroll band
 *  (backdrop-filter blur, applied in CSS) — the album's page-turn tissue interleave. */
export function ChapterHeading({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="mem-chapter-heading">
      <div className="mem-chapter-heading-text">
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      <span className="mem-chapter-rule" aria-hidden="true" />
    </div>
  );
}
