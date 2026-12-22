'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Heart, Mail, UserRound } from 'lucide-react';
import { platformApi, type AccountType, type CodeChallenge } from '@/lib/platform-api';
import { homePathFor, storePlatformSession } from '@/lib/platform-session';
import { AuthLegal } from './AuthShell';
import { CodeStep } from './CodeStep';
import { PasswordField } from './PasswordField';
import { friendlyAuthError } from './errors';

/**
 * The rules the API actually enforces, not a guess.
 *
 * Taken from SignupDto: eight characters, at least one letter, at least one
 * digit. They are shown before anyone types rather than thrown back after a
 * failed submit.
 */
const RULES: Array<{ label: string; met: (value: string) => boolean }> = [
  { label: 'At least 8 characters', met: (value) => value.length >= 8 },
  { label: 'A letter', met: (value) => /[A-Za-z]/.test(value) },
  { label: 'A number', met: (value) => /\d/.test(value) },
];

function Form() {
  const router = useRouter();
  const params = useSearchParams();
  // Set when signup was reached from a package choice, so the customer is
  // returned to that checkout instead of a dashboard they did not ask for.
  const next = params.get('next');

  const nameRef = useRef<HTMLInputElement>(null);
  const [accountType, setAccountType] = useState<AccountType>(
    params.get('type') === 'organizer' ? 'organizer' : 'couple',
  );
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [spaceName, setSpaceName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [challenge, setChallenge] = useState<CodeChallenge | null>(null);

  const isOrganizer = accountType === 'organizer';
  const rules = useMemo(() => RULES.map((rule) => ({ ...rule, ok: rule.met(password) })), [password]);

  useEffect(() => {
    if (window.matchMedia('(pointer: fine)').matches) nameRef.current?.focus();
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const result = await platformApi.signup({
        fullName,
        email,
        password,
        accountType,
        // The couple's wedding name seeds their site; an organiser's is their
        // business. Same input, different meaning, so only one is ever sent.
        workspaceName: isOrganizer ? undefined : spaceName.trim() || undefined,
        organizationName: isOrganizer ? spaceName.trim() || undefined : undefined,
      });
      // The account exists; the code emailed to it confirms the address and opens it.
      setChallenge(result);
      setBusy(false);
    } catch (signupError) {
      setError(friendlyAuthError(signupError));
      setBusy(false);
    }
  }

  async function verify(code: string) {
    if (!challenge) return;
    const result = await platformApi.verifyCode(challenge.challenge, code);
    storePlatformSession(result.accessToken, result.user);
    router.push(next ?? homePathFor(result.user));
  }

  if (challenge) {
    // Back goes to sign in: the account is already created, signing up again
    // with the same email would be refused.
    return (
      <>
        {challenge.rejoined && (
          <p className="au-banner" role="status" style={{ background: 'rgba(79, 98, 62, 0.12)', color: '#2f3d23', borderColor: 'rgba(79, 98, 62, 0.3)', marginBottom: 14 }}>
            {challenge.welcomeBackMessage || 'Welcome back! Thanks for rejoining Svinamkopa.'}
          </p>
        )}
        <CodeStep challenge={challenge} onSubmit={verify} onBack={() => router.push('/login')} />
      </>
    );
  }

  return (
    <form onSubmit={submit} noValidate data-auth="signup">
      <p className="au-eyebrow">A LITTLE SPACE FOR YOUR BIG DAY</p>
      <h1 className="au-title">Your story<br /><em>starts here.</em></h1>
      <p className="au-intro">Create your wedding space. Enjoy 2 days on us, with no card needed.</p>

      <div aria-live="polite">
        {error && <p className="au-banner">{error}</p>}
      </div>

        <fieldset className="au-account-choice">
          <legend className="au-label">
            Make it yours
          </legend>
          <div className="au-types">
            <label className="au-type">
              <input
                type="radio"
                name="accountType"
                value="couple"
                checked={!isOrganizer}
                onChange={() => setAccountType('couple')}
                disabled={busy}
              />
              <b>Our wedding</b>
              <span>A space for your own day.</span>
            </label>
            <label className="au-type">
              <input
                type="radio"
                name="accountType"
                value="organizer"
                checked={isOrganizer}
                onChange={() => setAccountType('organizer')}
                disabled={busy}
              />
              <b>Wedding planner</b>
              <span>Manage client celebrations.</span>
            </label>
          </div>
        </fieldset>

      <div className="au-fields">
        <div className="au-field">
          <label className="au-label" htmlFor="fullName">Your name</label>
          <div className="au-control">
            <UserRound size={15} />
            <input
              ref={nameRef}
              id="fullName"
              name="fullName"
              className="au-input"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              autoComplete="name"
              placeholder="Your full name"
              disabled={busy}
              minLength={2}
              required
            />
          </div>
        </div>

        <div className="au-field">
          <label className="au-label" htmlFor="email">Email</label>
          <div className="au-control">
            <Mail size={15} />
            <input
              id="email"
              name="email"
              type="email"
              className="au-input"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              placeholder="you@example.com"
              disabled={busy}
              required
            />
          </div>
        </div>

        <div>
          <PasswordField
            id="password"
            name="password"
            label="Password"
            value={password}
            onChange={setPassword}
            autoComplete="new-password"
            disabled={busy}
            describedBy="password-rules"
          />
          <ul className="au-rules" id="password-rules" style={{ marginTop: 8 }}>
            {rules.map((rule) => (
              <li key={rule.label} className={`au-rule${rule.ok ? ' is-met' : ''}`}>
                <i aria-hidden="true" />
                {rule.label}
              </li>
            ))}
          </ul>
        </div>



        <div className="au-field">
          <label className="au-label" htmlFor="spaceName">
            {isOrganizer ? 'Business name' : 'Wedding name'}
          </label>
          <div className="au-control">
            <Heart size={15} />
            <input
              id="spaceName"
              name="spaceName"
              className="au-input"
              value={spaceName}
              onChange={(event) => setSpaceName(event.target.value)}
              placeholder={isOrganizer ? 'e.g. Rose & Co. Weddings' : 'e.g. Emma & James'}
              disabled={busy}
            />
          </div>
          <p className="au-fielderror" style={{ color: 'var(--text-45)' }}>
            {isOrganizer
              ? 'Shown to your clients on their invitations. You can change it later.'
              : 'Shown on your site and used for its web address. You can change it later.'}
          </p>
        </div>
      </div>

      <button className="au-submit" disabled={busy}>
        {/* Both children are elements on purpose. With a bare string here,
            flipping `busy` asked React to insert the spinner and replace the
            neighbouring text node in one commit, reconciled by index with
            nothing stable to anchor to — which is what threw
            "insertBefore: the node ... is not a child of this node". */}
        {busy && <span className="au-spinner" aria-hidden="true" />}
        <span>{busy ? 'Creating your account…' : 'Create my account'}</span>
        {!busy && <ArrowRight aria-hidden="true" />}
      </button>

      <p className="au-alt">
        Already have an account? <Link href="/login">Sign in</Link>
      </p>
      <AuthLegal />
    </form>
  );
}

export function SignUpForm() {
  return <Suspense fallback={<p className="au-intro">Loading…</p>}><Form /></Suspense>;
}
