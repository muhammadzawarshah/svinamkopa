import type { LucideIcon } from 'lucide-react';

/**
 * A primary guest-action card. Renders a link by default, or a button when
 * `onAction` is given (e.g. to open the gift popup instead of navigating).
 */
export function ActionCard({ icon: Icon, title, text, href, action, onAction }: {
  icon: LucideIcon;
  title: string;
  text: string;
  href?: string;
  action: string;
  onAction?: () => void;
}) {
  return (
    <article className="action-card">
      <div className="action-icon"><Icon /></div>
      <div><h3>{title}</h3><p>{text}</p></div>
      {onAction ? (
        <button type="button" className="action-link" onClick={onAction}>{action}</button>
      ) : (
        <a href={href} target="_blank" rel="noreferrer">{action}</a>
      )}
    </article>
  );
}
