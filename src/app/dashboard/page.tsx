'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  StravaActivity,
  DetailedStravaActivity,
  SegmentPRSummary,
  SegmentVisitSummary,
  ActivityTypeSummary,
  GearSummary,
  filterActivitiesByTimeRange,
  calculateTotals,
  groupStatsByActivityType,
  groupStatsByGear,
  extractSegmentEfforts,
  calculateMostTravelledSegments,
  calculateSegmentHitlist
} from '@/lib/stats';
import {
  getCachedActivities,
  saveCachedActivities,
  getCachedDetailedActivities,
  saveSingleDetailedActivity,
  getCachedGearNames,
  saveCachedGearNames,
  getLastSyncTimestamp,
  saveLastSyncTimestamp,
  clearCache
} from '@/lib/cache';

export default function Dashboard() {
  const router = useRouter();

  // Theme & Auth state
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [athlete, setAthlete] = useState<any>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);

  // Syncing states
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStatusText, setSyncStatusText] = useState('Idle');
  const [detailedSyncProgress, setDetailedSyncProgress] = useState(0); // 0 to 100%
  const [rateLimit, setRateLimit] = useState<{ limit: string; usage: string } | null>(null);

  // Core Data states
  const [activities, setActivities] = useState<StravaActivity[]>([]);
  const [detailedActivities, setDetailedActivities] = useState<Record<number, DetailedStravaActivity>>({});
  const [gearNames, setGearNames] = useState<Record<string, string>>({});

  // Display states
  const [timeRange, setTimeRange] = useState<'7d' | '30d' | '365d' | 'all'>('30d');

  // Load cache and check authentication on mount
  useEffect(() => {
    // 1. Theme sync
    const currentTheme = (document.documentElement.getAttribute('data-theme') as 'dark' | 'light') || 'dark';
    setTheme(currentTheme);

    // 2. Load Local Storage Cache
    setActivities(getCachedActivities());
    setDetailedActivities(getCachedDetailedActivities());
    setGearNames(getCachedGearNames());

    // 3. Auth Check
    fetch('/api/auth/status')
      .then((res) => res.json())
      .then((data) => {
        if (!data.loggedIn) {
          router.push('/');
        } else {
          setAthlete(data.athlete);
          setLoadingAuth(false);
          // Trigger sync after auth is confirmed
          triggerDataSync();
        }
      })
      .catch(() => {
        router.push('/');
      });
  }, []);

  const toggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', nextTheme);
    localStorage.setItem('theme', nextTheme);
    setTheme(nextTheme);
  };

  const handleLogout = () => {
    clearCache();
    window.location.href = '/api/auth/logout';
  };

  // Extract rate limiting headers
  const updateRateLimits = (headers: Headers) => {
    const limitHeader = headers.get('X-Ratelimit-Limit');
    const usageHeader = headers.get('X-Ratelimit-Usage');
    if (limitHeader && usageHeader) {
      setRateLimit({
        limit: limitHeader,
        usage: usageHeader,
      });
    }
  };

  // Sync routine (fetches new activities, athlete profile for gear, and detailed activities)
  const triggerDataSync = async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    setSyncStatusText('Fetching activity logs...');

    try {
      const lastSync = getLastSyncTimestamp();
      let page = 1;
      let newActivitiesList: StravaActivity[] = [];
      let fetchMore = true;

      // 1. Fetch Summary Activities in batches
      while (fetchMore) {
        setSyncStatusText(`Fetching activities page ${page}...`);
        
        // Fetch activities since lastSync
        const url = `/api/strava/athlete/activities?page=${page}&per_page=200${lastSync > 0 ? `&after=${lastSync}` : ''}`;
        const res = await fetch(url);
        
        if (!res.ok) {
          throw new Error(`Failed to fetch activities: ${res.status}`);
        }

        updateRateLimits(res.headers);
        const data = await res.json();
        
        if (!Array.isArray(data) || data.length === 0) {
          fetchMore = false;
        } else {
          newActivitiesList.push(...data);
          if (data.length < 200) {
            fetchMore = false;
          } else {
            page++;
          }
        }
      }

      // Merge and save summary activities
      if (newActivitiesList.length > 0) {
        saveCachedActivities(newActivitiesList);
        const updatedActivities = getCachedActivities();
        setActivities(updatedActivities);
        
        // Update last sync timestamp to current time (seconds)
        const currentEpoch = Math.floor(Date.now() / 1000);
        saveLastSyncTimestamp(currentEpoch);
      }

      // 2. Fetch Athlete Profile once to retrieve Gear Names
      setSyncStatusText('Syncing gear definitions...');
      const profileRes = await fetch('/api/strava/athlete');
      if (profileRes.ok) {
        updateRateLimits(profileRes.headers);
        const profileData = await profileRes.json();
        const gearMap: Record<string, string> = {};

        // Parse bikes
        if (profileData.bikes && Array.isArray(profileData.bikes)) {
          profileData.bikes.forEach((bike: any) => {
            if (bike.id && bike.name) gearMap[bike.id] = bike.name;
          });
        }
        // Parse shoes
        if (profileData.shoes && Array.isArray(profileData.shoes)) {
          profileData.shoes.forEach((shoe: any) => {
            if (shoe.id && shoe.name) gearMap[shoe.id] = shoe.name;
          });
        }

        if (Object.keys(gearMap).length > 0) {
          saveCachedGearNames(gearMap);
          setGearNames(getCachedGearNames());
        }
      }

      // 3. Detailed Syncing for Segments (limited to last 50 activities to avoid rate limits)
      setSyncStatusText('Preparing segment synchronization...');
      const currentDetailedCache = getCachedDetailedActivities();
      
      // Get the last 50 activities
      const totalActivities = getCachedActivities();
      const last50 = totalActivities.slice(0, 50);
      
      // Determine which of the last 50 are missing detailed records
      const missingDetails = last50.filter((act) => !currentDetailedCache[act.id]);

      if (missingDetails.length > 0) {
        let syncedCount = 0;
        setDetailedSyncProgress(1);

        for (const act of missingDetails) {
          const pct = Math.round(((syncedCount + 1) / missingDetails.length) * 100);
          setSyncStatusText(`Syncing segments for "${act.name}"...`);
          setDetailedSyncProgress(pct);

          // Rate limit protection: delay 400ms between calls
          await new Promise((resolve) => setTimeout(resolve, 400));

          const detailRes = await fetch(`/api/strava/activities/${act.id}?include_all_efforts=true`);
          if (detailRes.ok) {
            updateRateLimits(detailRes.headers);
            const detailData = (await detailRes.json()) as DetailedStravaActivity;
            
            // Save immediately to cache
            saveSingleDetailedActivity(act.id, detailData);
            
            // Update react state incrementally
            setDetailedActivities((prev) => {
              const updated = { ...prev, [act.id]: detailData };
              return updated;
            });
          } else {
            console.warn(`Failed to fetch details for activity ${act.id}:`, detailRes.status);
            // If we hit a rate limit (429), break out of detailed sync
            if (detailRes.status === 429) {
              setSyncStatusText('Rate limit reached. Pausing segment sync.');
              break;
            }
          }
          syncedCount++;
        }
      }

      setSyncStatusText('Synchronized');
      setDetailedSyncProgress(0);
    } catch (err) {
      console.error('Data synchronization failed:', err);
      setSyncStatusText('Sync Failed');
    } finally {
      setIsSyncing(false);
    }
  };

  if (loadingAuth) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', backgroundColor: 'var(--color-bg)' }}>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1rem', letterSpacing: '0.05em' }}>
          VERIFYING CONNECTED ATHLETE IDENTITY...
        </div>
      </div>
    );
  }

  // Filter activities based on date toggle
  const filteredActivities = filterActivitiesByTimeRange(activities, timeRange);
  const totals = calculateTotals(filteredActivities);

  // Grouped stats
  const activityTypeStats = groupStatsByActivityType(filteredActivities);
  const gearStats = groupStatsByGear(filteredActivities, gearNames);

  // Segment stats (extracted from details cache for the latest 50 activities)
  const last50Ids = activities.slice(0, 50).map((a) => a.id);
  const detailedListForSegments: DetailedStravaActivity[] = [];
  last50Ids.forEach((id) => {
    if (detailedActivities[id]) {
      detailedListForSegments.push(detailedActivities[id]);
    }
  });

  const segmentEfforts = extractSegmentEfforts(detailedListForSegments);
  const segmentHitlist = calculateSegmentHitlist(segmentEfforts);
  const mostTravelledSegments = calculateMostTravelledSegments(segmentEfforts);

  // Render Elevation Profile Area Chart
  const renderElevationChart = () => {
    if (filteredActivities.length < 2) {
      return (
        <div style={{ display: 'flex', height: '220px', alignItems: 'center', justifyContent: 'center', color: 'var(--color-text-subtle)', fontFamily: 'var(--font-mono)' }}>
          NO CLIMBING DATA FOR THIS RANGE
        </div>
      );
    }

    // Sort chronologically (ascending) for line plotting
    const chronological = [...filteredActivities].sort(
      (a, b) => new Date(a.start_date).getTime() - new Date(b.start_date).getTime()
    );

    // Calculate cumulative elevation
    let cumulative = 0;
    const dataPoints = chronological.map((act) => {
      cumulative += act.total_elevation_gain || 0;
      return {
        date: new Date(act.start_date),
        elevation: cumulative,
        label: act.name,
      };
    });

    const maxElev = cumulative || 10;
    const width = 800;
    const height = 220;
    const paddingX = 60;
    const paddingY = 20;

    const points = dataPoints.map((dp, i) => {
      const pctX = i / (dataPoints.length - 1);
      const pctY = dp.elevation / maxElev;
      
      const x = paddingX + pctX * (width - paddingX * 2);
      const y = height - paddingY - pctY * (height - paddingY * 2);
      return { x, y, val: dp.elevation, date: dp.date };
    });

    // Construct SVG path strings
    const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
    const fillPath = `${linePath} L ${points[points.length - 1].x} ${height - paddingY} L ${points[0].x} ${height - paddingY} Z`;

    return (
      <div style={{ position: 'relative', width: '100%' }}>
        <svg viewBox={`0 0 ${width} ${height}`} width="100%" height={height} style={{ overflow: 'visible' }}>
          <defs>
            <linearGradient id="chartGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-brand)" stopOpacity="0.25" />
              <stop offset="100%" stopColor="var(--color-brand)" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Grid lines */}
          <line x1={paddingX} y1={paddingY} x2={width - paddingX} y2={paddingY} stroke="var(--color-grid-line)" strokeWidth="1" />
          <line x1={paddingX} y1={height / 2} x2={width - paddingX} y2={height / 2} stroke="var(--color-grid-line)" strokeWidth="1" />
          <line x1={paddingX} y1={height - paddingY} x2={width - paddingX} y2={height - paddingY} stroke="var(--color-grid-line)" strokeWidth="1" />

          {/* Gradients and Lines */}
          <path d={fillPath} fill="url(#chartGrad)" />
          <path d={linePath} fill="none" stroke="var(--color-brand)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

          {/* Data Points Dots */}
          {points.length <= 40 && points.map((p, i) => (
            <circle
              key={i}
              cx={p.x}
              cy={p.y}
              r="3.5"
              fill="var(--color-bg)"
              stroke="var(--color-brand)"
              strokeWidth="2"
            />
          ))}

          {/* Axis text values */}
          <text x={paddingX - 10} y={paddingY + 4} textAnchor="end" fill="var(--color-text-subtle)" fontSize="10" fontFamily="var(--font-mono)">
            {Math.round(maxElev)}m
          </text>
          <text x={paddingX - 10} y={height / 2 + 4} textAnchor="end" fill="var(--color-text-subtle)" fontSize="10" fontFamily="var(--font-mono)">
            {Math.round(maxElev / 2)}m
          </text>
          <text x={paddingX - 10} y={height - paddingY + 4} textAnchor="end" fill="var(--color-text-subtle)" fontSize="10" fontFamily="var(--font-mono)">
            0m
          </text>

          {/* Bottom Dates */}
          <text x={paddingX} y={height - 4} textAnchor="start" fill="var(--color-text-subtle)" fontSize="10" fontFamily="var(--font-mono)">
            {points[0].date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
          </text>
          <text x={width - paddingX} y={height - 4} textAnchor="end" fill="var(--color-text-subtle)" fontSize="10" fontFamily="var(--font-mono)">
            {points[points.length - 1].date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
          </text>
        </svg>
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      {/* Dashboard Header */}
      <header className="header">
        <div className="container header-container">
          <div className="logo">
            AllMy<span>Strava</span> <span style={{ fontSize: '0.65rem', border: '1px solid var(--color-brand-subtle)', padding: '0.15rem 0.4rem', borderRadius: '3px', fontFamily: 'var(--font-mono)', verticalAlign: 'middle', fontWeight: 'normal', color: 'var(--color-brand)' }}>RAW_VER_1</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem' }}>
            {athlete && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                {athlete.profile && (
                  <img
                    src={athlete.profile}
                    alt={`${athlete.firstname} profile`}
                    style={{ width: '2rem', height: '2rem', borderRadius: '50%', border: '1px solid var(--color-card-border)' }}
                  />
                )}
                <span style={{ fontSize: '0.9rem', fontWeight: '600' }} className="athlete-name">
                  {athlete.firstname} {athlete.lastname}
                </span>
              </div>
            )}

            <button
              onClick={toggleTheme}
              className="theme-toggle"
              aria-label="Toggle theme"
              id="theme-switcher-dashboard"
            >
              {theme === 'dark' ? (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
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
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
                </svg>
              )}
            </button>

            <button onClick={handleLogout} className="btn btn-secondary" style={{ padding: '0.4rem 0.9rem', fontSize: '0.85rem' }} id="btn-logout">
              Disconnect
            </button>
          </div>
        </div>
      </header>

      {/* Main Panel */}
      <main style={{ padding: '2rem 0' }}>
        <div className="container">
          
          {/* Telemetry Status Bar */}
          <div className="card" style={{ marginBottom: '1.5rem', padding: '1rem 1.5rem', background: 'rgba(0,0,0,0.05)', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }} id="sync-telemetry-panel">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.80rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.75rem', fontFamily: 'var(--font-mono)', color: 'var(--color-text-subtle)' }}>
                TELEMETRY STATUS:
              </span>
              <span
                style={{
                  fontSize: '0.75rem',
                  fontFamily: 'var(--font-mono)',
                  fontWeight: 'bold',
                  color: isSyncing ? 'var(--color-brand)' : 'var(--color-success)',
                }}
              >
                {isSyncing ? '● SYNCING_IN_PROGRESS' : '● CACHE_SYNCHRONIZED'}
              </span>
              <span style={{ fontSize: '0.75rem', fontFamily: 'var(--font-mono)', color: 'var(--color-text-subtle)' }}>
                // {syncStatusText}
              </span>

              {detailedSyncProgress > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', width: '200px' }}>
                  <div className="bar-track" style={{ height: '4px' }}>
                    <div className="bar-fill" style={{ width: `${detailedSyncProgress}%` }}></div>
                  </div>
                  <span style={{ fontSize: '0.7rem', fontFamily: 'var(--font-mono)' }}>{detailedSyncProgress}%</span>
                </div>
              )}
            </div>

            {/* Rate limit diagnostics */}
            <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
              {rateLimit && (
                <span style={{ fontSize: '0.7rem', fontFamily: 'var(--font-mono)', color: 'var(--color-text-subtle)' }}>
                  API_QUOTA (15m/1d): {rateLimit.usage.replace(',', ' / ')} OF {rateLimit.limit.replace(',', ' / ')}
                </span>
              )}
              <button
                onClick={triggerDataSync}
                disabled={isSyncing}
                className="btn btn-secondary"
                style={{ padding: '0.25rem 0.75rem', fontSize: '0.75rem', borderRadius: '4px', fontFamily: 'var(--font-mono)' }}
                id="btn-sync-now"
              >
                FORCE_RELOAD
              </button>
            </div>
          </div>

          {/* Time range tab filters */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', flexWrap: 'wrap', gap: '1rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.75rem' }}>Raw Log Summary</h2>
            <div style={{ display: 'flex', background: 'var(--color-panel-header)', padding: '0.25rem', borderRadius: 'var(--border-radius-md)', border: '1px solid var(--color-card-border)' }} id="time-range-tabs">
              {(['7d', '30d', '365d', 'all'] as const).map((range) => {
                const isActive = timeRange === range;
                const labels = { '7d': '7 Days', '30d': '30 Days', '365d': 'Year', all: 'All Time' };
                return (
                  <button
                    key={range}
                    onClick={() => setTimeRange(range)}
                    style={{
                      border: 'none',
                      background: isActive ? 'var(--color-brand)' : 'transparent',
                      color: isActive ? '#ffffff' : 'var(--color-text-subtle)',
                      padding: '0.4rem 1rem',
                      borderRadius: '6px',
                      cursor: 'pointer',
                      fontSize: '0.85rem',
                      fontWeight: isActive ? '600' : '500',
                      transition: 'all var(--transition-fast)',
                    }}
                    id={`tab-range-${range}`}
                  >
                    {labels[range]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Metrics Grid */}
          <div className="grid grid-4" style={{ marginBottom: '2.5rem' }} id="metrics-summary-grid">
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <span style={{ fontSize: '0.75rem', fontFamily: 'var(--font-mono)', color: 'var(--color-text-subtle)' }}>
                LOGGED_ACTIVITIES
              </span>
              <span style={{ fontSize: '2rem', fontWeight: '800', lineHeight: 1 }}>{totals.count}</span>
              <span style={{ fontSize: '0.7rem', color: 'var(--color-text-subtle)' }}>total uploads</span>
            </div>

            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <span style={{ fontSize: '0.75rem', fontFamily: 'var(--font-mono)', color: 'var(--color-text-subtle)' }}>
                ACCUMULATED_DISTANCE
              </span>
              <span style={{ fontSize: '2rem', fontWeight: '800', lineHeight: 1 }}>
                {totals.distanceKm.toLocaleString()}<span style={{ fontSize: '1rem', fontWeight: '500', marginLeft: '0.2rem' }}>km</span>
              </span>
              <span style={{ fontSize: '0.7rem', color: 'var(--color-text-subtle)' }}>running, cycling, hiking</span>
            </div>

            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <span style={{ fontSize: '0.75rem', fontFamily: 'var(--font-mono)', color: 'var(--color-text-subtle)' }}>
                VERTICAL_METERS
              </span>
              <span style={{ fontSize: '2rem', fontWeight: '800', lineHeight: 1 }}>
                {totals.elevationM.toLocaleString()}<span style={{ fontSize: '1rem', fontWeight: '500', marginLeft: '0.2rem' }}>m</span>
              </span>
              <span style={{ fontSize: '0.7rem', color: 'var(--color-text-subtle)' }}>altitude gain</span>
            </div>

            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <span style={{ fontSize: '0.75rem', fontFamily: 'var(--font-mono)', color: 'var(--color-text-subtle)' }}>
                MOVING_DURATION
              </span>
              <span style={{ fontSize: '2rem', fontWeight: '800', lineHeight: 1 }}>
                {totals.movingTimeHours.toLocaleString()}<span style={{ fontSize: '1rem', fontWeight: '500', marginLeft: '0.2rem' }}>hrs</span>
              </span>
              <span style={{ fontSize: '0.7rem', color: 'var(--color-text-subtle)' }}>active log duration</span>
            </div>
          </div>

          {/* Visualisations Layout */}
          <div className="grid grid-2" style={{ gap: '2rem', marginBottom: '2rem' }}>
            {/* Elevation Climbing Trend */}
            <div className="card" style={{ gridColumn: 'span 1' }}>
              <h3 style={{ marginBottom: '1.25rem', fontSize: '1.1rem', borderBottom: '1px solid var(--color-divider)', paddingBottom: '0.75rem' }}>
                Cumulative Elevation Climb (m)
              </h3>
              {renderElevationChart()}
            </div>

            {/* Activity Type Breakdown */}
            <div className="card">
              <h3 style={{ marginBottom: '1.25rem', fontSize: '1.1rem', borderBottom: '1px solid var(--color-divider)', paddingBottom: '0.75rem' }}>
                Breakdown by Sport Type
              </h3>
              {activityTypeStats.length === 0 ? (
                <p style={{ fontFamily: 'var(--font-mono)', fontSize: '0.9rem', color: 'var(--color-text-subtle)' }}>NO ACTIVITIES DETECTED</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  {activityTypeStats.map((item) => {
                    const maxDist = Math.max(...activityTypeStats.map((a) => a.distance)) || 1;
                    const fillPct = (item.distance / maxDist) * 100;
                    return (
                      <div key={item.type}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: '0.35rem', fontWeight: 5 }}>
                          <span style={{ fontWeight: '600' }}>{item.type}</span>
                          <span style={{ color: 'var(--color-text-subtle)', fontFamily: 'var(--font-mono)' }}>
                            {item.distance.toLocaleString()} km ({item.movingTime} hrs) &bull; {item.count} items
                          </span>
                        </div>
                        <div className="bar-track">
                          <div className="bar-fill" style={{ width: `${fillPct}%` }}></div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-2" style={{ gap: '2rem', marginBottom: '2rem' }}>
            {/* Gear Utilization */}
            <div className="card">
              <h3 style={{ marginBottom: '1.25rem', fontSize: '1.1rem', borderBottom: '1px solid var(--color-divider)', paddingBottom: '0.75rem' }}>
                Gear Allocation &amp; Mileage
              </h3>
              {gearStats.length === 0 ? (
                <p style={{ fontFamily: 'var(--font-mono)', fontSize: '0.9rem', color: 'var(--color-text-subtle)' }}>NO GEAR ALLOCATED</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  {gearStats.map((item) => {
                    const maxGearDist = Math.max(...gearStats.map((g) => g.distance)) || 1;
                    const fillPct = (item.distance / maxGearDist) * 100;
                    return (
                      <div key={item.id}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: '0.35rem', fontWeight: 5 }}>
                          <span style={{ fontWeight: '600' }}>{item.name}</span>
                          <span style={{ color: 'var(--color-text-subtle)', fontFamily: 'var(--font-mono)' }}>
                            {item.distance.toLocaleString()} km &bull; {item.count} activities
                          </span>
                        </div>
                        <div className="bar-track">
                          <div className="bar-fill" style={{ width: `${fillPct}%`, backgroundColor: '#3b82f6' }}></div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Travelled Segments */}
            <div className="card">
              <h3 style={{ marginBottom: '1.25rem', fontSize: '1.1rem', borderBottom: '1px solid var(--color-divider)', paddingBottom: '0.75rem' }}>
                10 Most Travelled Segments (Sections)
              </h3>
              {mostTravelledSegments.length === 0 ? (
                <p style={{ fontFamily: 'var(--font-mono)', fontSize: '0.85rem', color: 'var(--color-text-subtle)' }}>
                  SYNCING SEGMENTS FROM DETAILED ACTIVITY HISTORIES...
                </p>
              ) : (
                <div className="table-wrapper">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Segment</th>
                        <th>Type</th>
                        <th style={{ textAlign: 'right' }}>Visits</th>
                        <th style={{ textAlign: 'right' }}>Best Time</th>
                      </tr>
                    </thead>
                    <tbody>
                      {mostTravelledSegments.map((item) => (
                        <tr key={item.segmentId}>
                          <td style={{ fontWeight: '600' }}>{item.name}</td>
                          <td>{item.activityType === 'Ride' ? 'Cycle' : item.activityType === 'Run' ? 'Run' : item.activityType}</td>
                          <td className="table-num" style={{ textAlign: 'right' }}>{item.visits}</td>
                          <td className="table-num" style={{ textAlign: 'right' }}>
                            {Math.floor(item.bestTime / 60)}m {item.bestTime % 60}s
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* PR Score Hitlist */}
          <div className="card" style={{ marginBottom: '2rem' }}>
            <h3 style={{ marginBottom: '1.25rem', fontSize: '1.1rem', borderBottom: '1px solid var(--color-divider)', paddingBottom: '0.75rem' }}>
              Segment Scoreboard (PR / KOM Records)
            </h3>
            {segmentHitlist.length === 0 ? (
              <p style={{ fontFamily: 'var(--font-mono)', fontSize: '0.85rem', color: 'var(--color-text-subtle)' }}>
                NO PR ACHIEVEMENTS RECORDED IN THE DETAILED ACTIVITY CACHE.
              </p>
            ) : (
              <div className="table-wrapper">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Segment / Section</th>
                      <th>Type</th>
                      <th>Rank Score</th>
                      <th style={{ textAlign: 'right' }}>Distance</th>
                      <th style={{ textAlign: 'right' }}>Duration</th>
                      <th style={{ textAlign: 'right' }}>Date Achieved</th>
                    </tr>
                  </thead>
                  <tbody>
                    {segmentHitlist.slice(0, 15).map((item, i) => (
                      <tr key={i}>
                        <td style={{ fontWeight: '600' }}>{item.name}</td>
                        <td>{item.activityType === 'Ride' ? 'Cycle' : item.activityType === 'Run' ? 'Run' : item.activityType}</td>
                        <td>
                          <span
                            style={{
                              fontSize: '0.75rem',
                              fontWeight: 'bold',
                              padding: '0.2rem 0.5rem',
                              borderRadius: '3px',
                              backgroundColor: item.rank === 1 ? 'rgba(252, 82, 0, 0.15)' : 'var(--color-panel-header)',
                              color: item.rank === 1 ? 'var(--color-brand)' : 'var(--color-text)',
                              border: item.rank === 1 ? '1px solid var(--color-brand-subtle)' : '1px solid var(--color-card-border)',
                            }}
                          >
                            PR RANK {item.rank}
                          </span>
                        </td>
                        <td className="table-num" style={{ textAlign: 'right' }}>{(item.distance / 1000).toFixed(2)} km</td>
                        <td className="table-num" style={{ textAlign: 'right' }}>
                          {Math.floor(item.bestTime / 60)}m {item.bestTime % 60}s
                        </td>
                        <td className="table-num" style={{ textAlign: 'right' }}>
                          {new Date(item.date).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

        </div>
      </main>

      {/* Dashboard Footer */}
      <footer className="footer">
        <div className="container footer-container">
          <div>
            <p style={{ fontSize: '0.9rem' }}>
              &copy; {new Date().getFullYear()} AllMyStrava. Raw visualization module.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '1.5rem', fontSize: '0.9rem' }}>
            <Link href="/legal/impressum">Impressum</Link>
            <Link href="/legal/privacy">Privacy & GDPR</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
