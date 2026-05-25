import { NextRequest, NextResponse } from 'next/server';
import { encryptSession } from '@/lib/session';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');
  const error = searchParams.get('error');
  
  const clientId = process.env.STRAVA_CLIENT_ID;
  const clientSecret = process.env.STRAVA_CLIENT_SECRET;
  const sessionSecret = process.env.SESSION_SECRET;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

  if (error) {
    return NextResponse.redirect(`${appUrl}/?error=${encodeURIComponent(error)}`);
  }

  if (!code) {
    return NextResponse.redirect(`${appUrl}/?error=no_code_provided`);
  }

  if (!clientId || !clientSecret || !sessionSecret) {
    return NextResponse.json(
      {
        error: 'OAuth environment configuration error.',
        details: 'Server is missing STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET, or SESSION_SECRET in env files.'
      },
      { status: 500 }
    );
  }

  try {
    const tokenResponse = await fetch('https://www.strava.com/oauth/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        grant_type: 'authorization_code',
      }),
    });

    if (!tokenResponse.ok) {
      const errorData = await tokenResponse.json().catch(() => ({}));
      const errorMsg = errorData.message || 'token_exchange_failed';
      return NextResponse.redirect(`${appUrl}/?error=${encodeURIComponent(errorMsg)}`);
    }

    const data = await tokenResponse.json();
    
    // Extract required athlete details
    const sessionData = {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: data.expires_at,
      athlete: data.athlete ? {
        id: data.athlete.id,
        username: data.athlete.username || null,
        firstname: data.athlete.firstname || '',
        lastname: data.athlete.lastname || '',
        profile: data.athlete.profile || null,
      } : undefined,
    };

    // Encrypt the session data using AES-256-GCM
    const encryptedSession = encryptSession(sessionData, sessionSecret);

    // Prepare redirect to dashboard
    const response = NextResponse.redirect(`${appUrl}/dashboard`);
    
    // Set secure HTTP-only cookie
    response.cookies.set({
      name: 'strava_session',
      value: encryptedSession,
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 30 * 24 * 60 * 60, // 30 days
      path: '/',
    });

    return response;
  } catch (err) {
    console.error('OAuth callback execution error:', err);
    return NextResponse.redirect(`${appUrl}/?error=callback_internal_error`);
  }
}
