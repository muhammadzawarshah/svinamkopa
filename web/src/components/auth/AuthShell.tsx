import Image from 'next/image';
import Link from 'next/link';

const PRODUCT_NAME = 'Wedding Studio';

/**
 * The two-column frame every auth screen sits in.
 *
 * The left panel is decorative — the photograph and its line say nothing the
 * form does not — so it is hidden from assistive technology entirely rather
 * than merely being given an empty alt. A screen-reader user tabbing into
 * this page should land on the form, not on scenery.
 */
export function AuthShell({
  photo,
  line,
  label,
  children,
}: {
  photo: string;
  line: string;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="au">
      <aside className="au-panel" aria-hidden="true">
        <Image src={photo} alt="" fill priority sizes="(max-width: 900px) 100vw, 52vw" />
        <div className="au-panel-inner">
          <span className="au-brand">
            <span className="au-seal">W</span>
            <span>{PRODUCT_NAME}</span>
          </span>
          <div className="au-panel-foot">
            <p className="au-panel-line">{line}</p>
            <hr className="au-panel-rule" />
            <p className="au-panel-label">{label}</p>
          </div>
        </div>
      </aside>

      <main className="au-side">
        <Link href="/pricing" className="au-help">Need help signing in?</Link>
        <div className="au-form">{children}</div>
      </main>
    </div>
  );
}

/** The line under every form. Same wording on all four screens. */
export function AuthLegal() {
  return (
    <p className="au-legal">
      By continuing you agree to our{' '}
      <Link href="/terms-and-conditions">Terms</Link> and{' '}
      <Link href="/community-guidelines">Guidelines</Link>.
    </p>
  );
}
