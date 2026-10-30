'use client';

import { useEffect } from 'react';

/**
 * Copies each `.pf-table` column heading onto its cells as `data-label`, so on
 * phones the stylesheet can turn every row into a card that still says what
 * each value is. Watches the DOM because the tables render after their data
 * loads and re-render on every filter or page change.
 */
export function useTableLabels() {
  useEffect(() => {
    let frame = 0;
    const label = () => {
      frame = 0;
      document.querySelectorAll<HTMLTableElement>('.pf-table').forEach((table) => {
        const headings = [...table.querySelectorAll('thead th')].map(
          (th) => th.textContent?.trim() || th.getAttribute('aria-label') || '',
        );
        table.querySelectorAll('tbody tr').forEach((row) => {
          const cells = row.querySelectorAll<HTMLTableCellElement>(':scope > td');
          // A full-width message row (empty state, error) gets no labels.
          if (cells.length !== headings.length) return;
          cells.forEach((cell, index) => {
            if (cell.dataset.label !== headings[index]) cell.dataset.label = headings[index];
          });
        });
      });
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(label);
    };
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });
    schedule();
    return () => {
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
}
