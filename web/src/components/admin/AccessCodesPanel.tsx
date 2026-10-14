'use client';

import { FormEvent, useState } from 'react';
import { KeyRound, ShieldCheck, Trash2, UserCheck, UserX } from 'lucide-react';
import type { AccessCode } from '@/lib/types';
import { formToValues, type FormValues } from '@/lib/admin-api';
import { ADMIN_SECTIONS } from '@/lib/admin-sections';
import { PanelTitle } from './PanelTitle';
import { Field } from './Field';
import { FormFlash, useFlash } from './FormFlash';

/**
 * Couple-only panel to create and manage the 4-digit logins that live in the
 * database. "Type" maps onto the backend role + attending flag:
 *   - Attending guest      → role guest,  attending true  (sees upload form)
 *   - Non-attending guest  → role guest,  attending false (no upload form)
 *   - Team member          → role organizer, restricted to the chosen sections
 *   - Full access          → role super_admin (everything, including logins)
 *
 * "super_admin" here means full access *to this one wedding* and nothing else.
 * It is unrelated to the platform administrator who runs the product, whose
 * role lives in a different table entirely and cannot be reached from a
 * wedding login — so the panel never uses the words "super admin", which only
 * ever invited that confusion.
 */
type LoginType = 'guest_attending' | 'guest_non_attending' | 'organizer';

const TYPE_LABELS: Record<LoginType, string> = {
  guest_attending: 'Attending guest',
  guest_non_attending: 'Non-attending guest',
  organizer: 'Team member (restricted)',
};

const SECTION_LABEL: Record<string, string> = Object.fromEntries(
  ADMIN_SECTIONS.map((s) => [s.id, s.label]),
);

function typeToValues(type: LoginType): { role: AccessCode['role']; attending: boolean } {
  switch (type) {
    case 'guest_attending': return { role: 'guest', attending: true };
    case 'guest_non_attending': return { role: 'guest', attending: false };
    case 'organizer': return { role: 'organizer', attending: true };
  }
}

/**
 * Whether the four-digit value is this login's actual credential.
 *
 * Guests type it, and a team member created here uses it as their password.
 * The organiser's and the couple's logins authenticate against their platform
 * password instead; their `code` column holds a random filler value that
 * grants nothing, and showing it only ever alarmed people.
 */
function signsInWithCode(code: AccessCode): boolean {
  return !code.managed && code.role !== 'super_admin';
}

/** Title shown for a login: who it is for, in this wedding's terms. */
function roleTitle(code: AccessCode): string {
  // A login that mirrors a platform account says whose it is: the organiser's
  // own login and the couple's used to read identically, which is how one of
  // them ends up deleted by mistake.
  if (code.managedFor === 'organizer') return 'Wedding organiser';
  if (code.managedFor === 'couple') return 'The couple';
  if (code.role === 'super_admin') return 'Full access';
  if (code.role === 'organizer') return code.designation?.trim() || 'Team member';
  return code.attending ? 'Attending guest' : 'Non-attending guest';
}

/** Sub-line summary of what a login can access, shown under its title. */
function describeAccess(code: AccessCode): string {
  if (code.managed) {
    const what = code.role === 'super_admin'
      ? 'Full access to this wedding'
      : code.permissions == null
        ? 'Full access to this wedding'
        : code.permissions.length
          ? code.permissions.map((id) => SECTION_LABEL[id] ?? id).join(', ')
          : 'Can view, cannot edit';
    return `${what} · managed from their account`;
  }
  if (code.role === 'super_admin') return 'Full access to this wedding · can manage logins';
  if (code.role === 'organizer') {
    const perms = code.permissions;
    if (perms == null) return 'Team member · full access';
    if (perms.length === 0) return 'Team member · no sections yet';
    return `Team member · ${perms.map((id) => SECTION_LABEL[id] ?? id).join(', ')}`;
  }
  return code.attending ? 'Can view & upload memories' : 'View only (no uploads)';
}

export function AccessCodesPanel({ codes, onCreate, onToggleActive, onDelete }: {
  codes: AccessCode[];
  onCreate: (values: FormValues) => Promise<boolean>;
  onToggleActive: (id: string, active: boolean) => void;
  onDelete: (id: string) => void;
}) {
  const ALL_SECTIONS = ADMIN_SECTIONS.map((s) => s.id);
  const [type, setType] = useState<LoginType>('guest_attending');
  // Sections granted to a new team member — all enabled by default.
  const [sections, setSections] = useState<string[]>(ALL_SECTIONS);
  const { flashing, flash } = useFlash();

  function toggleSection(id: string) {
    setSections((current) =>
      current.includes(id) ? current.filter((s) => s !== id) : [...current, id],
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const raw = formToValues(form);
    const { role, attending } = typeToValues(type);
    const values: FormValues = { label: raw.label, code: raw.code, role, attending };
    if (type === 'organizer') {
      values.designation = String(raw.designation ?? '').trim();
      // Keep canonical order so the stored list reads naturally.
      values.permissions = ALL_SECTIONS.filter((id) => sections.includes(id));
    }
    if (await onCreate(values)) {
      form.reset();
      setType('guest_attending');
      setSections(ALL_SECTIONS);
      flash();
    }
  }

  return (
    <section className="admin-panel" id="access-codes">
      <PanelTitle eyebrow="Admin only" title="Logins & access codes" icon={KeyRound} />
      {flashing ? <FormFlash message="Login created" /> : (
      <form className="editor-form" onSubmit={submit}>
        <Field label="Guest / group name" hint="Who this login is for, e.g. Smith Family.">
          <input name="label" placeholder="e.g. Smith Family" required />
        </Field>
        <Field label="4-digit code" hint="The numbers this guest types to log in.">
          <input name="code" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} placeholder="e.g. 1234" required />
        </Field>
        <Field label="Login type" hint="Controls what this login can see and do." wide>
          <select name="type" value={type} onChange={(e) => setType(e.target.value as LoginType)}>
            {(Object.keys(TYPE_LABELS) as LoginType[]).map((t) => (
              <option key={t} value={t}>{TYPE_LABELS[t]}</option>
            ))}
          </select>
        </Field>

        {type === 'organizer' && (
          <>
            <Field label="Designation (optional)" hint="Their role on the team — shown in this list." wide>
              <input name="designation" maxLength={64} placeholder="e.g. Photographer, Event Coordinator" />
            </Field>

            {/* Plain div (not a <label>) so the inner section checkboxes aren't
                nested inside another label, which breaks click behaviour. */}
            <div className="field wide">
              <div className="permission-head">
                <div>
                  <span className="field-label">Sections this team member can manage</span>
                  <span className="field-hint">Tick only what they should be able to edit — everything else stays hidden for them.</span>
                </div>
                <div className="permission-actions">
                  <button type="button" onClick={() => setSections(ALL_SECTIONS)}>Select all</button>
                  <button type="button" onClick={() => setSections([])}>Clear</button>
                </div>
              </div>
              <div className="permission-grid">
                {ADMIN_SECTIONS.map((s) => (
                  <label key={s.id} className="permission-check">
                    <input
                      type="checkbox"
                      checked={sections.includes(s.id)}
                      onChange={() => toggleSection(s.id)}
                    />
                    <span>{s.label}</span>
                  </label>
                ))}
              </div>
            </div>
          </>
        )}

        <button className="primary-button"><KeyRound size={17} />Create login</button>
      </form>
      )}
      <div className="content-records">
        {codes.length === 0 && <p className="admin-empty">No logins yet. Create one above.</p>}
        {codes.map((code) => (
          <article key={code.id} style={code.active ? undefined : { opacity: 0.55 }}>
            <div>
              {/* The four digits are only ever shown when they are actually
                  what gets typed. A password login keeps a random value in
                  that column to satisfy a unique index — printing it beside
                  the word "code" made a meaningless number look like the way
                  into the owner's dashboard. */}
              <strong>{code.label}{signsInWithCode(code) ? ` · ${code.code}` : ''}</strong>
              <span className="login-role">{roleTitle(code)}{code.active ? '' : ' · disabled'}</span>
              <span>{describeAccess(code)}</span>
              {!signsInWithCode(code) && (
                <span className="login-hint">Signs in with their own account password — no code</span>
              )}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              {/* A login that belongs to an account is granted and revoked
                  where that account is managed. Offering a delete button here
                  let one full-access login remove the organiser's own and lock
                  them out of the wedding they run. */}
              {code.managed ? (
                <span className="login-managed" title="Managed from the account it belongs to">
                  <ShieldCheck size={17} />
                </span>
              ) : (
                <>
                  <button
                    aria-label={code.active ? 'Disable login' : 'Enable login'}
                    title={code.active ? 'Disable' : 'Enable'}
                    onClick={() => onToggleActive(code.id, !code.active)}
                  >
                    {code.active ? <UserX size={17} /> : <UserCheck size={17} />}
                  </button>
                  <button aria-label="Delete login" onClick={() => onDelete(code.id)}><Trash2 size={17} /></button>
                </>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
