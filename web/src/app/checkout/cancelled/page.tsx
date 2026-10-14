import Link from 'next/link';
import { PlatformShell } from '@/components/platform/PlatformShell';

export default function CheckoutCancelledPage() {
  return (
    <PlatformShell>
      <div className="pf-auth" style={{ maxWidth: 520, textAlign: 'center' }}>
        <h1 className="pf-title" style={{ fontSize: 30 }}>Checkout cancelled</h1>
        <p className="pf-lede" style={{ fontSize: 15 }}>
          Nothing was charged. Your workspace and everything in it is exactly as you left it.
        </p>
        <p style={{ marginTop: 22 }} className="pf-row" >
          <Link href="/pricing" className="pf-btn">Back to packages</Link>
          <Link href="/dashboard" className="pf-btn pf-btn-primary">My dashboard</Link>
        </p>
      </div>
    </PlatformShell>
  );
}
