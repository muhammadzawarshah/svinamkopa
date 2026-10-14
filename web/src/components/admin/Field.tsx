import type { ReactNode } from 'react';

/**
 * Wraps a form control with a bold heading and an optional one-line hint so the
 * admin knows exactly what to enter. Pass `wide` to span the full form width.
 */
export function Field({ label, hint, wide, children }: {
  label: string;
  hint?: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <label className={wide ? 'field wide' : 'field'}>
      <span className="field-label">{label}</span>
      {hint && <span className="field-hint">{hint}</span>}
      {children}
    </label>
  );
}
