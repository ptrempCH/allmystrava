import { NextRequest, NextResponse } from 'next/server';
import { decryptSession, encryptSession, SessionData } from '@/lib/session';

async function refreshStravaToken(session: SessionData, sessionSecret: string): Promise<SessionData | null> {
  const clientId = process.env.STRAVA_CLIENT_ID;
  const clientSecret = process.env.STRAVA_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    console.error('Server configuration error: missing client credentials for token refresh');
    return null;
  }

  try {
    const response = await fetch('https://www.strava.com/oauth/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: 'refresh_token',
        refresh_token: session.refreshToken,
      }),
    });

    if (!response.ok) {
      console.error('Failed to refresh Strava token:', await response.text());
      return null;
    }

    const data = await response.json();
    return {
      ...session,
      accessToken: data.access_token,
      refreshToken: data.refresh_token || session.refreshToken, // Fallback if no new refresh token returned
      expiresAt: data.expires_at,
    };
  } catch (err) {
    console.error('Error during Strava token refresh:', err);
    return null;
  }
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const { path } = await params;
  const pathString = path.join('/');
  
  const sessionSecret = process.env.SESSION_SECRET;
  if (!sessionSecret) {
    return NextResponse.json({ error: 'Server misconfigured' }, { status: 500 });
  }

  const cookie = request.cookies.get('strava_session');
  if (!cookie) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let session = decryptSession(cookie.value, sessionSecret);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const now = Math.floor(Date.now() / 1000);
  let sessionUpdated = false;

  // Pre-emptive refresh if token is within 2 minutes of expiring
  if (session.expiresAt <= now + 120) {
    console.log('Token is expired or expiring soon. Refreshing token...');
    const refreshed = await refreshStravaToken(session, sessionSecret);
    if (!refreshed) {
      const errResponse = NextResponse.json(
        { error: 'Session expired. Please log in again.' },
        { status: 401 }
      );
      // Clear cookie
      errResponse.cookies.set({
        name: 'strava_session',
        value: '',
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        expires: new Date(0),
        path: '/',
      });
      return errResponse;
    }
    session = refreshed;
    sessionUpdated = true;
  }

  // Construct request to Strava v3 API
  const { searchParams } = new URL(request.url);
  const queryString = searchParams.toString();
  const stravaUrl = `https://www.strava.com/api/v3/${pathString}${queryString ? `?${queryString}` : ''}`;

  try {
    let stravaResponse = await fetch(stravaUrl, {
      headers: {
        'Authorization': `Bearer ${session.accessToken}`,
      },
    });

    // Handle sudden 401 (e.g. token revoked or out of sync)
    if (stravaResponse.status === 401) {
      console.log('Token rejected by Strava. Retrying token refresh...');
      const refreshed = await refreshStravaToken(session, sessionSecret);
      if (!refreshed) {
        const errResponse = NextResponse.json(
          { error: 'Unauthorized. Session is invalid.' },
          { status: 401 }
        );
        errResponse.cookies.set({
          name: 'strava_session',
          value: '',
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'lax',
          expires: new Date(0),
          path: '/',
        });
        return errResponse;
      }
      session = refreshed;
      sessionUpdated = true;

      // Retry the Strava fetch
      stravaResponse = await fetch(stravaUrl, {
        headers: {
          'Authorization': `Bearer ${session.accessToken}`,
        },
      });
    }

    const data = await stravaResponse.json().catch(() => ({}));
    const clientResponse = NextResponse.json(data, { status: stravaResponse.status });

    // Propagate rate limiting headers to the client
    const limitHeader = stravaResponse.headers.get('X-Ratelimit-Limit');
    const usageHeader = stravaResponse.headers.get('X-Ratelimit-Usage');
    if (limitHeader) {
      clientResponse.headers.set('X-Ratelimit-Limit', limitHeader);
    }
    if (usageHeader) {
      clientResponse.headers.set('X-Ratelimit-Usage', usageHeader);
    }

    // Save refreshed session cookie if updated
    if (sessionUpdated) {
      const encryptedSession = encryptSession(session, sessionSecret);
      clientResponse.cookies.set({
        name: 'strava_session',
        value: encryptedSession,
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 30 * 24 * 60 * 60, // 30 days
        path: '/',
      });
    }

    return clientResponse;
  } catch (err) {
    console.error('Strava API proxy execution error:', err);
    return NextResponse.json({ error: 'Failed to proxy request to Strava API' }, { status: 502 });
  }
}
