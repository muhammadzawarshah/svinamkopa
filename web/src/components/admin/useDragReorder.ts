'use client';

import { DragEvent, useEffect, useState } from 'react';
import type { Item } from '@/lib/types';

/**
 * HTML5 drag-and-drop reordering for an admin list. Renders in the given order,
 * updates optimistically on drop, and calls `onReorder` with the new id order to
 * persist. If the props change (e.g. after a server reload) the order re-syncs.
 */
export function useDragReorder(items: Item[], onReorder: (ids: string[]) => void) {
  const [order, setOrder] = useState<Item[]>(items);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  // Keep the displayed order in sync with the latest server data.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOrder(items);
  }, [items]);

  function rowProps(index: number) {
    return {
      draggable: true,
      onDragStart: (event: DragEvent) => {
        setDragIndex(index);
        event.dataTransfer.effectAllowed = 'move';
      },
      onDragOver: (event: DragEvent) => {
        event.preventDefault();
        if (index !== overIndex) setOverIndex(index);
      },
      onDrop: (event: DragEvent) => {
        event.preventDefault();
        if (dragIndex !== null && dragIndex !== index) {
          const next = [...order];
          const [moved] = next.splice(dragIndex, 1);
          next.splice(index, 0, moved);
          setOrder(next);
          onReorder(next.map((item) => String(item.id)));
        }
        reset();
      },
      onDragEnd: reset,
      'data-dragging': dragIndex === index ? '' : undefined,
      'data-drop-target': overIndex === index && dragIndex !== index ? '' : undefined,
    };
  }

  function reset() {
    setDragIndex(null);
    setOverIndex(null);
  }

  return { order, rowProps };
}

export type RowProps = ReturnType<ReturnType<typeof useDragReorder>['rowProps']>;
