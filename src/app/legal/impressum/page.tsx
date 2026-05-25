import Link from 'next/link';

export default function Impressum() {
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

        <h1 style={{ marginBottom: '2.5rem', fontSize: '2.5rem' }}>Impressum</h1>
        
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
          <div>
            <h3 style={{ marginBottom: '0.5rem', color: 'var(--color-brand)' }}>Information according to § 5 TMG (Germany) / EU regulations</h3>
            <p style={{ color: 'var(--color-text)', lineHeight: '1.7' }}>
              Patrick Tremp<br />
              Switzerland / Europe<br />
              Email: patrick.tremp@example.com (Placeholder - update with your actual contact address)
            </p>
          </div>

          <div>
            <h3 style={{ marginBottom: '0.5rem', color: 'var(--color-brand)' }}>Responsible for Content</h3>
            <p style={{ color: 'var(--color-text)', lineHeight: '1.7' }}>
              Patrick Tremp
            </p>
          </div>

          <div>
            <h3 style={{ marginBottom: '0.5rem', color: 'var(--color-brand)' }}>Disclaimer (Haftungsausschluss)</h3>
            <h4 style={{ fontSize: '0.95rem', margin: '1rem 0 0.25rem 0', fontWeight: 'bold' }}>Liability for Content</h4>
            <p style={{ fontSize: '0.9rem', lineHeight: '1.6' }}>
              As a service provider, we are responsible for our own content on these pages under general laws. However, we are not obligated to monitor transmitted or stored third-party information or to investigate circumstances that indicate illegal activity. Obligations to remove or block the use of information under general laws remain unaffected.
            </p>

            <h4 style={{ fontSize: '0.95rem', margin: '1rem 0 0.25rem 0', fontWeight: 'bold' }}>Liability for Links</h4>
            <p style={{ fontSize: '0.9rem', lineHeight: '1.6' }}>
              Our service contains links to external third-party websites over whose content we have no influence. Therefore, we cannot assume any liability for these external contents. The respective provider or operator of the pages is always responsible for the content of the linked pages.
            </p>

            <h4 style={{ fontSize: '0.95rem', margin: '1rem 0 0.25rem 0', fontWeight: 'bold' }}>Copyright</h4>
            <p style={{ fontSize: '0.9rem', lineHeight: '1.6' }}>
              The content and works created by the site operators on these pages are subject to copyright law. Duplication, processing, distribution, or any form of commercialization of such material beyond the scope of the copyright law requires the prior written consent of its respective author or creator.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
