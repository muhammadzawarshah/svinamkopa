'use client';

import { ADMIN_SECTIONS, type AccessLevel } from '@/lib/platform-api';

/**
 * How much of their own wedding site the couple may change.
 *
 * The three levels map onto exactly what the site's admin guard already
 * understands: full access is the site super-admin, a list of sections is a
 * restricted organiser login, and view-only is that same login with no
 * sections granted.
 */
export const ACCESS_LEVELS: Array<{ key: AccessLevel; label: string; blurb: string }> = [
  { key: 'view', label: 'View only', blurb: 'They can see the site and share the guest code, but change nothing.' },
  { key: 'sections', label: 'Some sections', blurb: 'They can edit only the panels you tick below.' },
  { key: 'full', label: 'Full access', blurb: 'They get the same dashboard you do for this wedding.' },
];

export function AccessPicker({
  level,
  sections,
  onLevel,
  onSections,
}: {
  level: AccessLevel;
  sections: string[];
  onLevel: (level: AccessLevel) => void;
  onSections: (sections: string[]) => void;
}) {
  return (
    <>
      <div className="pf-field">
        <span className="pf-label">What can they change?</span>
        <div className="pf-switch pf-switch-wide" role="group" aria-label="Client access level">
          {ACCESS_LEVELS.map((option) => (
            <button
              key={option.key}
              type="button"
              aria-pressed={level === option.key}
              onClick={() => onLevel(option.key)}
            >
              {option.label}
            </button>
          ))}
        </div>
        <span className="pf-hint">{ACCESS_LEVELS.find((option) => option.key === level)?.blurb}</span>
      </div>

      {level === 'sections' && <SectionChecklist sections={sections} onChange={onSections} />}
    </>
  );
}

/**
 * Just the section checkboxes, without the level switch above them.
 *
 * Split out because the two are not always wanted together: a screen that
 * already asks for the access level in its own control would otherwise show
 * two ways to set the same thing, and a member who is switched to "some
 * sections" needs to pick which ones without being asked the level again.
 */
export function SectionChecklist({
  sections,
  onChange,
  label = 'Sections they can edit',
}: {
  sections: string[];
  onChange: (sections: string[]) => void;
  label?: string;
}) {
  const toggle = (key: string) =>
    onChange(sections.includes(key) ? sections.filter((s) => s !== key) : [...sections, key]);

  return (
    <div className="pf-field">
      <span className="pf-label">{label}</span>
      <div className="pf-checks">
        {ADMIN_SECTIONS.map((section) => (
          <label key={section.key} className="pf-check">
            <input
              type="checkbox"
              checked={sections.includes(section.key)}
              onChange={() => toggle(section.key)}
            />
            {section.label}
          </label>
        ))}
      </div>
    </div>
  );
}
