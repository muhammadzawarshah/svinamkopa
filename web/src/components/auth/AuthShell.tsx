import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, LockKeyhole } from 'lucide-react';
import { BrandLogo } from '@/components/brand/BrandLogo';

const PRODUCT_NAME = 'Wedding Studio';

/** Shared frame for sign-in, signup and password recovery. */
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
        <Image src={photo} alt="" fill priority sizes="(max-width: 900px) 1px, 48vw" />
        <div className="au-panel-inner">
          <span className="au-brand">
            <span className="au-seal"><BrandLogo priority /></span>
            <span>{PRODUCT_NAME}<small>Your moments. Forever.</small></span>
          </span>
          <div className="au-panel-foot">
            <p className="au-panel-kicker">THE BEGINNING OF YOUR FOREVER</p>
            <p className="au-panel-line">{line}</p>
            <p className="au-panel-label"><span />{label}</p>
          </div>
        </div>
      </aside>

      <main className="au-side">
        <div className="au-topbar">
          <Link href="/pricing" className="au-mobile-brand">
            <span className="au-seal" aria-hidden="true"><BrandLogo /></span><span>{PRODUCT_NAME}</span>
          </Link>
          <Link href="/pricing" className="au-back"><ArrowLeft aria-hidden="true" />Back to website</Link>
          <span className="au-safe"><LockKeyhole aria-hidden="true" />Your own private space</span>
        </div>
        <div className="au-form">{children}</div>
      </main>
    </div>
  );
}

export function AuthLegal() {
  return (
    <p className="au-legal">
      By continuing you agree to our{' '}
      <Link href="/terms-and-conditions">Terms</Link> and{' '}
      <Link href="/community-guidelines">Guidelines</Link>.
    </p>
  );
}
