import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

const VALID_CODES = new Set(['1234', '9001', '1001', '1002']);
const COOKIE_NAME = 'wedding_access';
const PREVIEW_SECONDS = 15;
const API_URL = process.env.API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';

declare global {
  var weddingIpPreviews: Map<string, number> | undefined;
}

const memoryPreviews = globalThis.weddingIpPreviews ?? new Map<string, number>();
globalThis.weddingIpPreviews = memoryPreviews;

function requestIp(request: Request) {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || request.headers.get('x-real-ip')
    || 'local-development';
}

export async function GET(request: Request) {
  const cookieStore = await cookies();
  const authenticated = cookieStore.get(COOKIE_NAME)?.value === 'granted';
  if (authenticated) return NextResponse.json({ authenticated: true, previewRemainingSeconds: 0 });

  const ip = requestIp(request);
  try {
    const response = await fetch(`${API_URL}/access/preview`, {
      headers: { 'x-client-ip': ip },
      cache: 'no-store',
      signal: AbortSignal.timeout(1500),
    });
    if (response.ok) {
      const preview = await response.json() as { previewRemainingSeconds: number };
      return NextResponse.json({ authenticated: false, previewRemainingSeconds: preview.previewRemainingSeconds });
    }
  } catch {
    // In-memory fallback keeps the rule active when PostgreSQL/API is temporarily unavailable.
  }

  const firstSeen = memoryPreviews.get(ip) ?? Date.now();
  memoryPreviews.set(ip, firstSeen);
  const elapsed = Math.floor((Date.now() - firstSeen) / 1000);
  return NextResponse.json({ authenticated: false, previewRemainingSeconds: Math.max(0, PREVIEW_SECONDS - elapsed) });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { code?: string };
  if (!body.code || !VALID_CODES.has(body.code)) {
    return NextResponse.json({ authenticated: false, message: 'The invitation code is not valid.' }, { status: 401 });
  }

  const response = NextResponse.json({ authenticated: true });
  response.cookies.set(COOKIE_NAME, 'granted', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 60 * 60 * 24 * 30,
    path: '/',
  });
  return response;
}
