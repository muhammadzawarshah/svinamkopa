'use client';

import { useRef, useState } from 'react';
import { Eye, EyeOff, KeyRound } from 'lucide-react';

/**
 * A password input with the two things that stop a correct password from
 * appearing to fail: somewhere to look at what you typed, and a warning when
 * Caps Lock is on.
 *
 * The toggle is a real button with `aria-pressed`, and focus returns to the
 * input afterwards — otherwise revealing the password costs you your place in
 * the field.
 */
export function PasswordField({
  id,
  name,
  label,
  value,
  onChange,
  autoComplete,
  disabled,
  error,
  describedBy,
  labelExtra,
}: {
  id: string;
  name: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: 'current-password' | 'new-password';
  disabled?: boolean;
  error?: string;
  /** Extra ids to announce with the field, e.g. a rules list. */
  describedBy?: string;
  /** Rendered on the right of the label row, e.g. a "Forgot it?" link. */
  labelExtra?: React.ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [shown, setShown] = useState(false);
  const [capsLock, setCapsLock] = useState(false);

  const capsId = `${id}-caps`;
  const errorId = `${id}-error`;
  const described = [describedBy, capsLock ? capsId : null, error ? errorId : null]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="au-field">
      <div className="au-labelrow">
        <label className="au-label" htmlFor={id}>{label}</label>
        {labelExtra}
      </div>

      <div className="au-control">
        <KeyRound size={15} />
        <input
          ref={input}
          id={id}
          name={name}
          type={shown ? 'text' : 'password'}
          className="au-input has-toggle"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyUp={(event) => setCapsLock(event.getModifierState('CapsLock'))}
          onKeyDown={(event) => setCapsLock(event.getModifierState('CapsLock'))}
          onBlur={() => setCapsLock(false)}
          autoComplete={autoComplete}
          placeholder={autoComplete === 'new-password' ? 'Create a strong password' : 'Enter your password'}
          disabled={disabled}
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={described || undefined}
        />
        <button
          type="button"
          className="au-toggle"
          aria-pressed={shown}
          aria-label={shown ? 'Hide password' : 'Show password'}
          disabled={disabled}
          onClick={() => {
            setShown((on) => !on);
            input.current?.focus();
          }}
        >
          {shown ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>

      {capsLock && <p className="au-note" id={capsId}>Caps Lock is on.</p>}
      {error && <p className="au-fielderror" id={errorId}>{error}</p>}
    </div>
  );
}
