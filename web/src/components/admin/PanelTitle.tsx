import type { LucideIcon } from 'lucide-react';

/**
 * Small icon badge + eyebrow + heading shown at the top of each admin panel.
 *
 * `description` says where the things in this panel actually end up on the
 * guest-facing site. Someone uploading a photo can otherwise only guess
 * whether it lands on the home page, the gallery, or nowhere they will see.
 */
export function PanelTitle({ eyebrow, title, description, icon: Icon }: {
  eyebrow: string;
  title: string;
  description?: string;
  icon?: LucideIcon;
}) {
  return (
    <div className="panel-heading">
      <div className="panel-heading-main">
        {Icon && <span className="panel-icon"><Icon size={18} /></span>}
        <div>
          <span className="eyebrow">{eyebrow}</span>
          <h2>{title}</h2>
          {description && <p className="panel-description">{description}</p>}
        </div>
      </div>
    </div>
  );
}
