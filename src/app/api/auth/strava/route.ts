import { NextResponse } from 'next/server';

export async function GET() {
  const clientId = process.env.STRAVA_CLIENT_ID;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

  if (!clientId || clientId.trim() === '') {
    return NextResponse.json(
      {
        error: 'Strava Client ID is not configured.',
        details: 'Please set STRAVA_CLIENT_ID and STRAVA_CLIENT_SECRET in your .env.local file. See .env.example for details.'
      },
      { status: 500 }
    );
  }

  const redirectUri = `${appUrl}/api/auth/callback`;
  const stravaAuthUrl = `https://www.strava.com/oauth/authorize?client_id=${clientId}&redirect_uri=${encodeURIComponent(
    redirectUri
  )}&response_type=code&scope=read,activity:read_all`;

  return NextResponse.redirect(stravaAuthUrl);
}
