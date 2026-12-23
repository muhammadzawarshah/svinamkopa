'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { ChevronDown, type LucideIcon } from 'lucide-react';
import styles from './RailNav.module.css';

export type RailChild = { href: string; label: string; current: boolean };
export type RailItem = {
  key: string;
  href: string;
  label: string;
  icon: LucideIcon;
  current?: boolean;
  badge?: ReactNode;
  /** With children the item is a dropdown; its own href is not used. */
  children?: RailChild[];
};
export type RailGroup = { label: string; items: RailItem[] };

/**
 * The workspace sidebar: labelled groups of links, where an item with children
 * opens as a dropdown. A dropdown starts open while one of its pages is shown;
 * after that the user's own open/close choice wins.
 */
export function RailNav({ groups, closeMenu }: { groups: RailGroup[]; closeMenu: () => void }) {
  const [openMenus, setOpenMenus] = useState<Record<string, boolean>>({});
  return groups.filter(group => group.items.length > 0).map(group => (
    <div key={group.label} className={styles.group}>
      <p className="studio-nav-label">{group.label}</p>
      <nav className={styles.rail} aria-label={`${group.label} sections`}>
        {group.items.map(({ key, href, label, icon: Icon, current, badge, children }) => {
          if (children?.length) {
            const childActive = children.some(child => child.current);
            const open = openMenus[key] ?? childActive;
            const listId = `rail-sub-${key}`;
            return (
              <div key={key} className={styles.dropdown} data-open={open ? 'true' : undefined}>
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={listId}
                  data-child-active={childActive ? 'true' : undefined}
                  onClick={() => setOpenMenus(prev => ({ ...prev, [key]: !open }))}
                >
                  <Icon size={18} />
                  <span>{label}</span>
                  <ChevronDown size={16} className={styles.chevron} aria-hidden="true" />
                </button>
                <div id={listId} className={styles.sublist} hidden={!open}>
                  {children.map(child => (
                    <Link key={child.href} href={child.href} aria-current={child.current ? 'page' : undefined} onClick={closeMenu}>
                      <span>{child.label}</span>
                    </Link>
                  ))}
                </div>
              </div>
            );
          }
          return (
            <Link key={key} href={href} aria-current={current ? 'page' : undefined} onClick={closeMenu}>
              <Icon size={18} />
              <span>{label}</span>
              {badge}
            </Link>
          );
        })}
      </nav>
    </div>
  ));
}
