import { NextRequest, NextResponse } from 'next/server';
import { decryptSession } from '@/lib/session';

export async function GET(request: NextRequest) {
  const sessionSecret = process.env.SESSION_SECRET;
  if (!sessionSecret) {
    return NextResponse.json({ loggedIn: false, error: 'Server misconfigured' }, { status: 500 });
  }

  const cookie = request.cookies.get('strava_session');
  if (!cookie) {
    return NextResponse.json({ loggedIn: false });
  }

  const session = decryptSession(cookie.value, sessionSecret);
  if (!session) {
    return NextResponse.json({ loggedIn: false });
  }

  // Check if session tokens are completely expired and we cannot refresh (optional, but proxy handles refresh)
  return NextResponse.json({
    loggedIn: true,
    athlete: session.athlete || null,
  });
}
