export interface StravaActivity {
  id: number;
  name: string;
  distance: number; // in meters
  moving_time: number; // in seconds
  elapsed_time: number; // in seconds
  total_elevation_gain: number; // in meters
  type: string; // e.g. Ride, Run
  sport_type: string;
  start_date: string; // ISO date string
  gear_id: string | null;
}

export interface Segment {
  id: number;
  name: string;
  activity_type: string;
  distance: number; // meters
  average_grade: number;
}

export interface SegmentEffort {
  id: number;
  name: string;
  elapsed_time: number;
  moving_time: number;
  start_date: string;
  pr_rank: number | null; // 1 = PR, 2 = 2nd best, 3 = 3rd best
  kom_rank: number | null;
  segment: Segment;
}

export interface DetailedStravaActivity extends StravaActivity {
  segment_efforts?: SegmentEffort[];
}

export interface GearSummary {
  id: string;
  name: string;
  distance: number; // in km
  movingTime: number; // in hours
  count: number;
}

export interface ActivityTypeSummary {
  type: string;
  distance: number; // in km
  movingTime: number; // in hours
  count: number;
}

export interface SegmentVisitSummary {
  segmentId: number;
  name: string;
  activityType: string;
  distance: number; // in meters
  averageGrade: number;
  visits: number;
  bestTime: number; // in seconds
}

export interface SegmentPRSummary {
  segmentId: number;
  name: string;
  activityType: string;
  distance: number;
  rank: number; // 1, 2, or 3
  bestTime: number; // in seconds
  date: string;
}

/**
 * Filter activities based on a specific timespan relative to a reference date (default: now).
 */
export function filterActivitiesByTimeRange(
  activities: StravaActivity[],
  range: '7d' | '30d' | '365d' | 'all',
  referenceDate: Date = new Date()
): StravaActivity[] {
  if (range === 'all') {
    return activities;
  }

  const cutoff = new Date(referenceDate);
  if (range === '7d') {
    cutoff.setDate(cutoff.getDate() - 7);
  } else if (range === '30d') {
    cutoff.setDate(cutoff.getDate() - 30);
  } else if (range === '365d') {
    cutoff.setDate(cutoff.getDate() - 365);
  }

  const cutoffTime = cutoff.getTime();

  return activities.filter((act) => {
    const actTime = new Date(act.start_date).getTime();
    return actTime >= cutoffTime;
  });
}

/**
 * Calculate high-level totals (distance in km, elevation in m, moving time in hours, count).
 */
export function calculateTotals(activities: StravaActivity[]) {
  let totalDistance = 0; // meters
  let totalElevation = 0; // meters
  let totalMovingTime = 0; // seconds

  for (const act of activities) {
    totalDistance += act.distance || 0;
    totalElevation += act.total_elevation_gain || 0;
    totalMovingTime += act.moving_time || 0;
  }

  return {
    count: activities.length,
    distanceKm: Math.round((totalDistance / 1000) * 10) / 10,
    elevationM: Math.round(totalElevation),
    movingTimeHours: Math.round((totalMovingTime / 3600) * 10) / 10,
    movingTimeSeconds: totalMovingTime,
  };
}

/**
 * Group activity stats (distance, time, count) by sport/activity type.
 */
export function groupStatsByActivityType(activities: StravaActivity[]): ActivityTypeSummary[] {
  const groups: Record<string, { distance: number; time: number; count: number }> = {};

  for (const act of activities) {
    // Normalise activity type names (e.g. sport_type or type)
    const type = act.sport_type || act.type || 'Other';
    if (!groups[type]) {
      groups[type] = { distance: 0, time: 0, count: 0 };
    }
    groups[type].distance += act.distance || 0;
    groups[type].time += act.moving_time || 0;
    groups[type].count += 1;
  }

  return Object.entries(groups)
    .map(([type, stats]) => ({
      type,
      distance: Math.round((stats.distance / 1000) * 10) / 10,
      movingTime: Math.round((stats.time / 3600) * 10) / 10,
      count: stats.count,
    }))
    .sort((a, b) => b.distance - a.distance);
}

/**
 * Group stats by gear ID, mapping gear IDs to human-readable names when available.
 */
export function groupStatsByGear(
  activities: StravaActivity[],
  gearNames: Record<string, string> = {}
): GearSummary[] {
  const groups: Record<string, { distance: number; time: number; count: number }> = {};

  for (const act of activities) {
    const gearId = act.gear_id || 'unassigned';
    if (!groups[gearId]) {
      groups[gearId] = { distance: 0, time: 0, count: 0 };
    }
    groups[gearId].distance += act.distance || 0;
    groups[gearId].time += act.moving_time || 0;
    groups[gearId].count += 1;
  }

  return Object.entries(groups)
    .map(([id, stats]) => {
      const name = id === 'unassigned' ? 'No Gear Assigned' : gearNames[id] || `Gear (${id})`;
      return {
        id,
        name,
        distance: Math.round((stats.distance / 1000) * 10) / 10,
        movingTime: Math.round((stats.time / 3600) * 10) / 10,
        count: stats.count,
      };
    })
    .sort((a, b) => b.distance - a.distance);
}

/**
 * Extract all segment efforts from detailed activities.
 */
export function extractSegmentEfforts(detailedActivities: DetailedStravaActivity[]): SegmentEffort[] {
  const efforts: SegmentEffort[] = [];
  for (const act of detailedActivities) {
    if (act.segment_efforts && Array.isArray(act.segment_efforts)) {
      efforts.push(...act.segment_efforts);
    }
  }
  return efforts;
}

/**
 * Get the 10 most travelled segments.
 */
export function calculateMostTravelledSegments(efforts: SegmentEffort[]): SegmentVisitSummary[] {
  const segmentStats: Record<
    number,
    {
      name: string;
      activityType: string;
      distance: number;
      averageGrade: number;
      visits: number;
      bestTime: number;
    }
  > = {};

  for (const eff of efforts) {
    if (!eff.segment) continue;
    const sId = eff.segment.id;
    if (!segmentStats[sId]) {
      segmentStats[sId] = {
        name: eff.segment.name || eff.name,
        activityType: eff.segment.activity_type || 'Other',
        distance: eff.segment.distance || 0,
        averageGrade: eff.segment.average_grade || 0,
        visits: 0,
        bestTime: Infinity,
      };
    }

    segmentStats[sId].visits += 1;
    if (eff.moving_time < segmentStats[sId].bestTime) {
      segmentStats[sId].bestTime = eff.moving_time;
    }
  }

  return Object.entries(segmentStats)
    .map(([idStr, stats]) => ({
      segmentId: Number(idStr),
      ...stats,
    }))
    .sort((a, b) => b.visits - a.visits || a.bestTime - b.bestTime)
    .slice(0, 10);
}

/**
 * Calculate high-scoring segments (PR/KOM achievements).
 * Sorts them chronologically (most recent first) or by rank.
 */
export function calculateSegmentHitlist(efforts: SegmentEffort[]): SegmentPRSummary[] {
  const prs: SegmentPRSummary[] = [];

  for (const eff of efforts) {
    if (!eff.segment) continue;

    // We consider PR rank 1, 2, 3 or a KOM rank
    const isPR = eff.pr_rank !== null && [1, 2, 3].includes(eff.pr_rank);
    const isKOM = eff.kom_rank !== null && eff.kom_rank === 1;

    if (isPR || isKOM) {
      prs.push({
        segmentId: eff.segment.id,
        name: eff.segment.name || eff.name,
        activityType: eff.segment.activity_type || 'Other',
        distance: eff.segment.distance || 0,
        rank: isKOM ? 1 : (eff.pr_rank || 1), // treat KOM as rank 1 or standard PR rank
        bestTime: eff.moving_time,
        date: eff.start_date,
      });
    }
  }

  // Sort by date descending (most recent scores first)
  return prs.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}
