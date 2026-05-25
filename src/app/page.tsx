'use client';

import { useEffect, useState, useRef } from 'react';
import Link from 'next/link';

export default function Home() {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [loggedIn, setLoggedIn] = useState<boolean>(false);
  const [loadingAuth, setLoadingAuth] = useState<boolean>(true);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Read initial theme and login status
  useEffect(() => {
    // Sync theme state with the html attribute
    const currentTheme = (document.documentElement.getAttribute('data-theme') as 'dark' | 'light') || 'dark';
    setTheme(currentTheme);

    // Fetch auth status
    fetch('/api/auth/status')
      .then((res) => res.json())
      .then((data) => {
        if (data.loggedIn) {
          setLoggedIn(true);
        }
        setLoadingAuth(false);
      })
      .catch(() => {
        setLoadingAuth(false);
      });
  }, []);

  const toggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', nextTheme);
    localStorage.setItem('theme', nextTheme);
    setTheme(nextTheme);
  };

  // Canvas telemetry animation representing a "raw data stream"
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    let width = (canvas.width = canvas.parentElement?.clientWidth || 600);
    let height = (canvas.height = 320);

    // Track resize
    const handleResize = () => {
      if (canvas && canvas.parentElement) {
        width = canvas.width = canvas.parentElement.clientWidth;
        height = canvas.height = 320;
      }
    };
    window.addEventListener('resize', handleResize);

    // Generate a mock GPX route and elevation profile
    const pointsCount = 180;
    const routePoints: { x: number; y: number; elevation: number }[] = [];
    let curX = 50;
    let curY = 160;
    let curElev = 250;

    for (let i = 0; i < pointsCount; i++) {
      // Simulate random but continuous path
      const angle = Math.sin(i * 0.08) * 0.5 + Math.cos(i * 0.03) * 0.3;
      const step = 4 + Math.random() * 2;
      curX += Math.cos(angle) * step;
      curY += Math.sin(angle) * step;
      
      // Elev changes smoothly
      curElev += Math.sin(i * 0.1) * 3 + (Math.random() - 0.5) * 4;
      if (curElev < 50) curElev = 50;

      routePoints.push({ x: curX, y: curY, elevation: curElev });
    }

    // Scale points to fit the canvas box
    const minX = Math.min(...routePoints.map((p) => p.x));
    const maxX = Math.max(...routePoints.map((p) => p.x));
    const minY = Math.min(...routePoints.map((p) => p.y));
    const maxY = Math.max(...routePoints.map((p) => p.y));

    const scaleX = (width - 100) / (maxX - minX || 1);
    const scaleY = (height / 2 - 40) / (maxY - minY || 1);

    const scaledRoute = routePoints.map((p) => ({
      x: 50 + (p.x - minX) * scaleX,
      y: 20 + (p.y - minY) * scaleY,
      elevation: p.elevation,
    }));

    // Animation variables
    let progress = 0;
    let speedValue = 30.2;
    let distanceValue = 0.0;
    let currentElev = scaledRoute[0].elevation;
    let hrValue = 138;

    const render = () => {
      ctx.clearRect(0, 0, width, height);

      // Draw Grid
      ctx.strokeStyle = theme === 'dark' ? 'rgba(255, 255, 255, 0.03)' : 'rgba(15, 23, 42, 0.03)';
      ctx.lineWidth = 1;
      const gridSize = 40;
      for (let x = 0; x < width; x += gridSize) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += gridSize) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      // Draw Route Path
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Draw traveled path
      if (progress > 0) {
        ctx.beginPath();
        ctx.strokeStyle = '#FC5200'; // Strava orange
        ctx.moveTo(scaledRoute[0].x, scaledRoute[0].y);
        for (let i = 1; i < Math.floor(progress); i++) {
          ctx.lineTo(scaledRoute[i].x, scaledRoute[i].y);
        }
        ctx.stroke();

        // Draw untraveled path (faded)
        ctx.beginPath();
        ctx.strokeStyle = theme === 'dark' ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.08)';
        ctx.moveTo(scaledRoute[Math.floor(progress)].x, scaledRoute[Math.floor(progress)].y);
        for (let i = Math.floor(progress); i < scaledRoute.length; i++) {
          ctx.lineTo(scaledRoute[i].x, scaledRoute[i].y);
        }
        ctx.stroke();

        // Draw current position dot
        const currentPos = scaledRoute[Math.floor(progress)];
        ctx.beginPath();
        ctx.fillStyle = '#FC5200';
        ctx.arc(currentPos.x, currentPos.y, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Draw Elevation Profile (Lower half)
      const elevYStart = height - 120;
      const elevHeight = 80;
      const maxElev = Math.max(...scaledRoute.map((p) => p.elevation));
      const minElev = Math.min(...scaledRoute.map((p) => p.elevation));

      // Draw fill
      ctx.beginPath();
      ctx.fillStyle = theme === 'dark' ? 'rgba(252, 82, 0, 0.08)' : 'rgba(252, 82, 0, 0.04)';
      ctx.moveTo(50, height - 20);
      for (let i = 0; i < scaledRoute.length; i++) {
        const p = scaledRoute[i];
        const pct = i / (scaledRoute.length - 1);
        const drawX = 50 + pct * (width - 100);
        const elevScaled = elevYStart + elevHeight - ((p.elevation - minElev) / (maxElev - minElev || 1)) * elevHeight;
        ctx.lineTo(drawX, elevScaled);
      }
      ctx.lineTo(width - 50, height - 20);
      ctx.closePath();
      ctx.fill();

      // Draw line
      ctx.beginPath();
      ctx.strokeStyle = theme === 'dark' ? 'rgba(255, 255, 255, 0.25)' : 'rgba(15, 23, 42, 0.2)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < scaledRoute.length; i++) {
        const p = scaledRoute[i];
        const pct = i / (scaledRoute.length - 1);
        const drawX = 50 + pct * (width - 100);
        const elevScaled = elevYStart + elevHeight - ((p.elevation - minElev) / (maxElev - minElev || 1)) * elevHeight;
        if (i === 0) ctx.moveTo(drawX, elevScaled);
        else ctx.lineTo(drawX, elevScaled);
      }
      ctx.stroke();

      // Draw progress indicator on elevation chart
      if (progress > 0) {
        const pct = Math.floor(progress) / (scaledRoute.length - 1);
        const drawX = 50 + pct * (width - 100);
        const currentP = scaledRoute[Math.floor(progress)];
        const elevScaled = elevYStart + elevHeight - ((currentP.elevation - minElev) / (maxElev - minElev || 1)) * elevHeight;

        ctx.beginPath();
        ctx.fillStyle = '#FC5200';
        ctx.arc(drawX, elevScaled, 4, 0, Math.PI * 2);
        ctx.fill();

        // Update real-time stats
        distanceValue = (pct * 42.2).toFixed(2) as any;
        currentElev = Math.floor(currentP.elevation);
        speedValue = (28.4 + Math.sin(progress * 0.1) * 3 + Math.cos(progress * 0.05) * 1.5).toFixed(1) as any;
        hrValue = Math.floor(135 + Math.sin(progress * 0.08) * 8 + Math.random() * 2);
      }

      // Draw telemetry texts (Monospace terminal style)
      ctx.font = '12px "Courier New", Courier, monospace';
      ctx.fillStyle = theme === 'dark' ? '#94a3b8' : '#475569';
      ctx.textAlign = 'left';

      // Labels & values
      ctx.fillText(`TELEMETRY STREAM // ACTIVE_LOG`, 50, height - 135);
      
      ctx.fillStyle = theme === 'dark' ? '#f8fafc' : '#0f172a';
      ctx.font = '13px "Courier New", Courier, monospace';
      ctx.fillText(`DIST: ${distanceValue} km`, 50, height - 5);
      ctx.fillText(`ELEV: ${currentElev} m`, 180, height - 5);
      ctx.fillText(`SPD:  ${speedValue} km/h`, 300, height - 5);
      ctx.fillText(`HR:   ${hrValue} bpm`, 440, height - 5);

      // Increment animation progress
      progress += 0.25;
      if (progress >= scaledRoute.length) {
        progress = 0;
      }

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
    };
  }, [theme]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      {/* Header */}
      <header className="header">
        <div className="container header-container">
          <div className="logo">
            AllMy<span>Strava</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            {loggedIn && (
              <Link href="/dashboard" className="btn btn-secondary" style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }}>
                Dashboard
              </Link>
            )}
            <button
              onClick={toggleTheme}
              className="theme-toggle"
              aria-label="Toggle visual theme"
              id="theme-toggler"
            >
              {theme === 'dark' ? (
                // Sun Icon for dark mode (swaps to light)
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="5"></circle>
                  <line x1="12" y1="1" x2="12" y2="3"></line>
                  <line x1="12" y1="21" x2="12" y2="23"></line>
                  <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line>
                  <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line>
                  <line x1="1" y1="12" x2="3" y2="12"></line>
                  <line x1="21" y1="12" x2="23" y2="12"></line>
                  <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line>
                  <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>
                </svg>
              ) : (
                // Moon Icon for light mode (swaps to dark)
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
                </svg>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main style={{ padding: '4rem 0' }}>
        <div className="container">
          <div className="grid grid-2" style={{ alignItems: 'center', gap: '3rem' }}>
            {/* Left Column: Title and Description */}
            <div>
              <h1 style={{ marginBottom: '1.5rem', lineHeight: '1.1' }}>
                Pure Raw Data for Athletic <span style={{ color: 'var(--color-brand)' }}>Purists</span>.
              </h1>
              <p style={{ fontSize: '1.15rem', marginBottom: '2.5rem', lineHeight: '1.6' }}>
                Ditch the AI generated coaching summaries and gamified reward loops. AllMyStrava extracts your exact training histories, gear performance, and segment PR achievements directly from the API and presents it clearly—no paywalls, no clutter.
              </p>

              {loadingAuth ? (
                <div style={{ height: '3rem', display: 'flex', alignItems: 'center' }}>
                  <p style={{ fontFamily: 'var(--font-mono)' }}>INITIALIZING TELEMETRY CONNECTION...</p>
                </div>
              ) : loggedIn ? (
                <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                  <Link href="/dashboard" className="btn btn-primary" id="btn-enter-dashboard">
                    Enter Dashboard
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <line x1="5" y1="12" x2="19" y2="12"></line>
                      <polyline points="12 5 19 12 12 19"></polyline>
                    </svg>
                  </Link>
                  <a href="/api/auth/logout" className="btn btn-secondary">
                    Disconnect
                  </a>
                </div>
              ) : (
                <a href="/api/auth/strava" className="btn btn-primary" id="btn-strava-connect" style={{ padding: '0.9rem 2rem' }}>
                  {/* Strava Icon svg */}
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" style={{ marginRight: '0.2rem' }}>
                    <path d="M15.387 17.944l-2.089-4.116h-3.065L15.387 24l5.15-10.172h-3.066m-7.108-3.66L12.3 2.056 17.45 12.11h-3.065l-2.085-4.116-2.085 4.116H7.155" />
                  </svg>
                  Connect with Strava
                </a>
              )}
            </div>

            {/* Right Column: Live telemetry path animation */}
            <div className="card" style={{ padding: '1rem', background: 'rgba(0,0,0,0.15)', borderColor: 'var(--color-card-border)', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--color-divider)', paddingBottom: '0.75rem' }}>
                <span style={{ fontSize: '0.75rem', fontFamily: 'var(--font-mono)', color: 'var(--color-text-subtle)' }}>
                  STREAM_ID: //AM_TELEM_PRV_01
                </span>
                <span style={{ fontSize: '0.75rem', fontFamily: 'var(--font-mono)', color: 'var(--color-brand)' }}>
                  ● LIVE RENDER
                </span>
              </div>
              <canvas ref={canvasRef} style={{ width: '100%', height: '320px', borderRadius: 'var(--border-radius-md)' }} />
            </div>
          </div>

          {/* Features Grid */}
          <div style={{ marginTop: '7rem' }}>
            <h2 style={{ textAlign: 'center', marginBottom: '3.5rem' }}>
              What gets visualized—exactly.
            </h2>
            <div className="grid grid-3">
              <div className="card">
                <div style={{ color: 'var(--color-brand)', marginBottom: '1.25rem' }}>
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path>
                  </svg>
                </div>
                <h3 style={{ marginBottom: '0.75rem' }}>Full Gear Tracking</h3>
                <p>
                  Break down total distance, time, and average speed aggregated by individual bikes and running shoes. Keep an exact log of mileage per gear item.
                </p>
              </div>

              <div className="card">
                <div style={{ color: 'var(--color-brand)', marginBottom: '1.25rem' }}>
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline>
                  </svg>
                </div>
                <h3 style={{ marginBottom: '0.75rem' }}>Elevation Profiles</h3>
                <p>
                  Monitor total vertical meters accomplished across activities. Filter by sport type (runs, rides, hikes) across weeks, months, or years to track climbing progress.
                </p>
              </div>

              <div className="card">
                <div style={{ color: 'var(--color-brand)', marginBottom: '1.25rem' }}>
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="12" cy="12" r="10"></circle>
                    <polyline points="12 6 12 12 16 14"></polyline>
                  </svg>
                </div>
                <h3 style={{ marginBottom: '0.75rem' }}>Segment Leaderboards</h3>
                <p>
                  Rank your segment efforts. See a custom hitlist of your highest scoring segments (PR rank 1/2/3) and identify your top 10 most travelled road sections.
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="footer">
        <div className="container footer-container">
          <div>
            <p style={{ fontSize: '0.9rem' }}>
              &copy; {new Date().getFullYear()} AllMyStrava. Built for the purist community.
            </p>
            <p style={{ fontSize: '0.75rem', marginTop: '0.25rem' }}>
              This app is not affiliated with or endorsed by Strava, Inc. All Strava logos and trademarks are property of their respective owners.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '1.5rem', fontSize: '0.9rem' }}>
            <Link href="/legal/impressum" id="link-impressum">Impressum</Link>
            <Link href="/legal/privacy" id="link-privacy">Privacy & GDPR</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
