import type { LucideIcon } from 'lucide-react';

export function ActionCard({ icon: Icon, title, text, href, action }: { icon: LucideIcon; title: string; text: string; href: string; action: string }) {
  return <article className="action-card"><div className="action-icon"><Icon /></div><div><h3>{title}</h3><p>{text}</p></div><a href={href} target="_blank" rel="noreferrer">{action}</a></article>;
}
