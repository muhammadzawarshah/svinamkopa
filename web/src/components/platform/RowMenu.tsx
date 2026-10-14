'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export type MenuItem =
  | { kind: 'item'; label: string; href?: string; danger?: boolean; onClick?: () => void }
  | { kind: 'divider' };

interface PopProps {
  anchorRect: DOMRect;
  items: MenuItem[];
  onClose: () => void;
}

function MenuPop({ anchorRect, items, onClose }: PopProps) {
  const popRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Move focus to first item when the menu opens.
    const first = popRef.current?.querySelector<HTMLElement>('[data-menu-item]');
    first?.focus();

    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') { onClose(); return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const focusable = Array.from(
          popRef.current?.querySelectorAll<HTMLElement>('[data-menu-item]') ?? [],
        );
        const current = focusable.indexOf(document.activeElement as HTMLElement);
        const next = e.key === 'ArrowDown'
          ? Math.min(current + 1, focusable.length - 1)
          : Math.max(current - 1, 0);
        focusable[next]?.focus();
      }
    }
    function onMouse(e: MouseEvent) {
      if (popRef.current && !popRef.current.contains(e.target as Node)) onClose();
    }

    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onMouse);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onMouse);
    };
  }, [onClose]);

  // Position: open below the trigger; flip up if it would overflow.
  const GAP = 6;
  const ESTIMATED_POP_H = 220;
  const spaceBelow = window.innerHeight - anchorRect.bottom;
  const top = spaceBelow > ESTIMATED_POP_H
    ? anchorRect.bottom + GAP
    : anchorRect.top - ESTIMATED_POP_H - GAP;
  const left = Math.min(anchorRect.right - 4, window.innerWidth - 196);

  return createPortal(
    <div
      ref={popRef}
      className="pf-menu-pop"
      role="menu"
      aria-label="Row actions"
      style={{ top, left }}
    >
      {items.map((item, i) => {
        if (item.kind === 'divider') {
          return <div key={i} className="pf-menu-divider" role="separator" />;
        }
        if (item.href) {
          return (
            <a
              key={i}
              href={item.href}
              className={`pf-menu-item${item.danger ? ' pf-menu-item-danger' : ''}`}
              role="menuitem"
              data-menu-item=""
              onClick={onClose}
              target="_blank"
              rel="noopener noreferrer"
            >
              {item.label}
            </a>
          );
        }
        return (
          <button
            key={i}
            type="button"
            className={`pf-menu-item${item.danger ? ' pf-menu-item-danger' : ''}`}
            role="menuitem"
            data-menu-item=""
            onClick={() => { item.onClick?.(); onClose(); }}
          >
            {item.label}
          </button>
        );
      })}
    </div>,
    document.body,
  );
}

interface RowMenuProps {
  items: MenuItem[];
  label?: string;
}

/**
 * A ⋯ trigger button that opens a positioned row-action menu via a portal,
 * escaping `overflow: hidden` on the table container.
 *
 * Keyboard: Escape closes, Arrow keys move focus between items.
 */
export function RowMenu({ items, label = 'Row actions' }: RowMenuProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);

  function toggle() {
    if (rect) {
      setRect(null);
    } else {
      setRect(triggerRef.current?.getBoundingClientRect() ?? null);
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="pf-menu-trigger"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={rect !== null}
        onClick={toggle}
      >
        ⋯
      </button>
      {rect && <MenuPop anchorRect={rect} items={items} onClose={() => setRect(null)} />}
    </>
  );
}
