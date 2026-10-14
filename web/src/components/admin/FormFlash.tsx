'use client';

import { useCallback, useRef, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';

/**
 * Transient "just saved" state for an add form. `flash()` shows the confirmation
 * for a moment; `flashing` tells the panel to render <FormFlash/> in place of
 * the form, which then reappears.
 */
export function useFlash(ms = 1900) {
  const [flashing, setFlashing] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flash = useCallback(() => {
    setFlashing(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setFlashing(false), ms);
  }, [ms]);
  return { flashing, flash };
}

/** White success panel with a green tick, shown where the form was. */
export function FormFlash({ message = 'Saved successfully' }: { message?: string }) {
  return (
    <div className="form-flash" role="status" aria-live="polite">
      <CheckCircle2 size={44} />
      <strong>{message}</strong>
    </div>
  );
}
