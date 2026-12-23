import { NextResponse, type NextRequest } from 'next/server';

/**
 * Keeps the wrong people off the admin routes before a page renders.
 *
 * This is a routing gate, not the authorisation boundary. The boundary is the
 * API: every admin endpoint is guarded by PlatformSuperAdminGuard and answers
 * 403 to anyone else, so forging this cookie buys an empty console and nothing
 * more. What it fixes is the console flashing into view for a fraction of a
 * second before a client-side check redirects — on a screen that can suspend
 * and delete real customer accounts, that flash is worth removing.
 *
 * The token stays in localStorage, where it was; only the role is readable
 * here, because a server cannot see localStorage at all.
 */
const ROLE_COOKIE = 'platform-role';

/** Where each role belongs; mirrors homePathFor in lib/platform-session.ts (client-only, so not importable here). */
const ROLE_HOME: Record<string, string> = {
  platform_super_admin: '/superadmin', platform_support: '/support', platform_developer: '/developer',
  platform_sales: '/sales', platform_marketing: '/marketing', platform_finance: '/finance', platform_accounts: '/accounts',
  organizer_owner: '/organizer', organizer_staff: '/organizer',
};

const RULES: Array<{ prefix: string; allow: string[]; fallback: string }> = [
  ...['sales', 'marketing', 'finance', 'accounts'].map(name => ({ prefix: `/${name}`, allow: [`platform_${name}`, 'platform_super_admin'], fallback: '/login' })),
  { prefix: '/developer', allow: ['platform_developer'], fallback: '/developer/login' },
  { prefix: '/superadmin', allow: ['platform_super_admin'], fallback: '/dashboard' },
  { prefix: '/support', allow: ['platform_support', 'platform_super_admin'], fallback: '/dashboard' },
  { prefix: '/organizer', allow: ['organizer_owner', 'organizer_staff'], fallback: '/dashboard' },
];

export function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (path === '/developer/login') return NextResponse.next();
  const rule = RULES.find((candidate) => path === candidate.prefix || path.startsWith(`${candidate.prefix}/`));
  if (!rule) return NextResponse.next();

  const role = request.cookies.get(ROLE_COOKIE)?.value;

  // Not signed in at all: send them to sign in, and back here afterwards.
  if (!role) {
    const login = new URL(rule.prefix === '/developer' ? '/developer/login' : '/login', request.url);
    login.searchParams.set('next', path);
    return NextResponse.redirect(login);
  }
  // Signed in with another role: back to that role's own console. The fallback is
  // only for roles without one (couples), so a support agent never lands in a
  // wedding owner's dashboard.
  if (!rule.allow.includes(role)) return NextResponse.redirect(new URL(ROLE_HOME[role] ?? rule.fallback, request.url));
  return NextResponse.next();
}

export const config = { matcher: ['/developer/:path*', '/superadmin/:path*', '/support/:path*', '/organizer/:path*', '/sales', '/sales/profile', '/marketing', '/marketing/profile', '/finance', '/finance/profile', '/accounts', '/accounts/profile'] };
