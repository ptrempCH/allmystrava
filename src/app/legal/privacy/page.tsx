import Link from 'next/link';

export default function PrivacyPolicy() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', padding: '4rem 0' }}>
      <main className="container" style={{ maxWidth: '800px' }}>
        <Link href="/" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.9rem', marginBottom: '2.5rem', fontWeight: 600 }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <line x1="19" y1="12" x2="5" y2="12"></line>
            <polyline points="12 19 5 12 12 5"></polyline>
          </svg>
          Back to Homepage
        </Link>

        <h1 style={{ marginBottom: '2.5rem', fontSize: '2.5rem' }}>Privacy Policy</h1>
        
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
          <div>
            <h3 style={{ marginBottom: '0.5rem', color: 'var(--color-brand)' }}>1. General Information</h3>
            <p style={{ color: 'var(--color-text)', lineHeight: '1.7' }}>
              We take the protection of your personal data very seriously. This privacy policy explains what data we collect when you use AllMyStrava, how we use it, and what controls you have over it in accordance with the General Data Protection Regulation (GDPR).
            </p>
          </div>

          <div>
            <h3 style={{ marginBottom: '0.5rem', color: 'var(--color-brand)' }}>2. Zero-Database Architecture</h3>
            <p style={{ color: 'var(--color-text)', lineHeight: '1.7', fontWeight: 500 }}>
              AllMyStrava operates as a completely stateless app with **no external database backend**. 
            </p>
            <p style={{ color: 'var(--color-text-subtle)', lineHeight: '1.7', marginTop: '0.5rem' }}>
              All of your athlete statistics, training logs, and segment PR history are loaded directly from the Strava API on your behalf and stored **exclusively in your browser's local cache** (localStorage). We do not save, collect, share, or sell any of your athletic data.
            </p>
          </div>

          <div>
            <h3 style={{ marginBottom: '0.5rem', color: 'var(--color-brand)' }}>3. Data Collected &amp; OAuth Authentication</h3>
            <p style={{ color: 'var(--color-text-subtle)', lineHeight: '1.7' }}>
              When you log in via Strava SSO, you authorize our app to access parts of your Strava profile under the `read` and `activity:read_all` scopes. The following items are processed:
            </p>
            <ul style={{ margin: '1rem 0 1rem 1.5rem', color: 'var(--color-text-subtle)', lineHeight: '1.7' }}>
              <li><strong>Authentication Tokens:</strong> Access tokens and refresh tokens are encrypted on the server using AES-256-GCM and stored in a secure, HTTP-only cookie (`strava_session`) in your browser. This cookie is not readable by client-side scripts.</li>
              <li><strong>Athlete Metadata:</strong> Your name and profile picture URL are used temporarily to customize your dashboard layout.</li>
              <li><strong>Activity Summary &amp; Details:</strong> Your activity times, distances, elevation profiles, gear IDs, and segment efforts are requested from Strava and stored locally in your browser's localStorage.</li>
            </ul>
          </div>

          <div>
            <h3 style={{ marginBottom: '0.5rem', color: 'var(--color-brand)' }}>4. Third-Party Services (Strava API)</h3>
            <p style={{ color: 'var(--color-text-subtle)', lineHeight: '1.7' }}>
              Our service acts as a visualizer proxy that requests data directly from Strava's servers. By using this service, you are subject to the terms and privacy conditions of Strava, Inc. You can revoke AllMyStrava's API authorization at any time in your Strava profile under settings (My Apps).
            </p>
          </div>

          <div>
            <h3 style={{ marginBottom: '0.5rem', color: 'var(--color-brand)' }}>5. Cookies</h3>
            <p style={{ color: 'var(--color-text-subtle)', lineHeight: '1.7' }}>
              We only use one essential first-party cookie: `strava_session`. This cookie is used strictly for authentication to keep you logged in and authorize API requests on the proxy route. We do not use any analytical, advertising, or tracking cookies.
            </p>
          </div>

          <div>
            <h3 style={{ marginBottom: '0.5rem', color: 'var(--color-brand)' }}>6. Your Rights &amp; "Right to be Forgotten"</h3>
            <p style={{ color: 'var(--color-text-subtle)', lineHeight: '1.7' }}>
              Under the GDPR, you have the right to access, rectify, or erase your personal data. Because we store no data on our servers, you have full direct control over your data:
            </p>
            <p style={{ color: 'var(--color-text-subtle)', lineHeight: '1.7', marginTop: '0.5rem' }}>
              To **completely erase all data** processed by this app, simply click the "Disconnect" (Logout) button on the dashboard. This instantly clears the secure session cookie, resets authorization, and deletes all cached activities and segment tables from your browser storage.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
