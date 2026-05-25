import { StravaActivity, DetailedStravaActivity } from './stats';

const KEYS = {
  ACTIVITIES: 'allmystrava_activities',
  DETAILED: 'allmystrava_detailed_activities',
  GEAR: 'allmystrava_gear_names',
  LAST_SYNC: 'allmystrava_last_sync',
};

/**
 * Check if localStorage is available in the current environment (browser check)
 */
function isClient(): boolean {
  return typeof window !== 'undefined';
}

/**
 * Retrieve cached summary activities
 */
export function getCachedActivities(): StravaActivity[] {
  if (!isClient()) return [];
  try {
    const data = localStorage.getItem(KEYS.ACTIVITIES);
    return data ? JSON.parse(data) : [];
  } catch (e) {
    console.error('Failed to read activities cache:', e);
    return [];
  }
}

/**
 * Save summary activities to cache, preserving uniqueness by ID
 */
export function saveCachedActivities(newActivities: StravaActivity[]): void {
  if (!isClient()) return;
  try {
    const existing = getCachedActivities();
    
    // Merge lists, resolving duplicates by keeping new ones
    const map = new Map<number, StravaActivity>();
    existing.forEach((a) => map.set(a.id, a));
    newActivities.forEach((a) => map.set(a.id, a));
    
    const merged = Array.from(map.values()).sort(
      (a, b) => new Date(b.start_date).getTime() - new Date(a.start_date).getTime()
    );
    
    localStorage.setItem(KEYS.ACTIVITIES, JSON.stringify(merged));
  } catch (e) {
    console.error('Failed to write activities cache:', e);
  }
}

/**
 * Retrieve cached detailed activities (containing segment efforts)
 */
export function getCachedDetailedActivities(): Record<number, DetailedStravaActivity> {
  if (!isClient()) return {};
  try {
    const data = localStorage.getItem(KEYS.DETAILED);
    return data ? JSON.parse(data) : {};
  } catch (e) {
    console.error('Failed to read detailed activities cache:', e);
    return {};
  }
}

/**
 * Save detailed activities record, enforcing a maximum cap (e.g. latest 100 details) to limit storage size
 */
export function saveCachedDetailedActivities(detailed: Record<number, DetailedStravaActivity>): void {
  if (!isClient()) return;
  try {
    // Keep only the most recent activities to avoid exceeding localStorage quota
    const entries = Object.entries(detailed);
    
    if (entries.length > 100) {
      // Sort detailed entries by date descending
      const sorted = entries.sort(
        (a, b) => new Date(b[1].start_date).getTime() - new Date(a[1].start_date).getTime()
      );
      // Keep only top 100
      const trimmed: Record<number, DetailedStravaActivity> = {};
      sorted.slice(0, 100).forEach(([idStr, act]) => {
        trimmed[Number(idStr)] = act;
      });
      localStorage.setItem(KEYS.DETAILED, JSON.stringify(trimmed));
    } else {
      localStorage.setItem(KEYS.DETAILED, JSON.stringify(detailed));
    }
  } catch (e) {
    console.error('Failed to write detailed activities cache:', e);
  }
}

/**
 * Save a single detailed activity record to the cache
 */
export function saveSingleDetailedActivity(activityId: number, details: DetailedStravaActivity): void {
  const current = getCachedDetailedActivities();
  current[activityId] = details;
  saveCachedDetailedActivities(current);
}

/**
 * Retrieve cached gear mapping (gearId -> gearName)
 */
export function getCachedGearNames(): Record<string, string> {
  if (!isClient()) return {};
  try {
    const data = localStorage.getItem(KEYS.GEAR);
    return data ? JSON.parse(data) : {};
  } catch (e) {
    console.error('Failed to read gear cache:', e);
    return {};
  }
}

/**
 * Save gear mapping to the cache (merged with existing)
 */
export function saveCachedGearNames(gearMap: Record<string, string>): void {
  if (!isClient()) return;
  try {
    const existing = getCachedGearNames();
    const merged = { ...existing, ...gearMap };
    localStorage.setItem(KEYS.GEAR, JSON.stringify(merged));
  } catch (e) {
    console.error('Failed to write gear cache:', e);
  }
}

/**
 * Retrieve last sync timestamp (seconds)
 */
export function getLastSyncTimestamp(): number {
  if (!isClient()) return 0;
  try {
    const val = localStorage.getItem(KEYS.LAST_SYNC);
    return val ? Number(val) : 0;
  } catch (e) {
    return 0;
  }
}

/**
 * Save last sync timestamp (seconds)
 */
export function saveLastSyncTimestamp(timestamp: number): void {
  if (!isClient()) return;
  try {
    localStorage.setItem(KEYS.LAST_SYNC, String(timestamp));
  } catch (e) {
    console.error('Failed to write sync timestamp:', e);
  }
}

/**
 * Clear all cached data
 */
export function clearCache(): void {
  if (!isClient()) return;
  try {
    localStorage.removeItem(KEYS.ACTIVITIES);
    localStorage.removeItem(KEYS.DETAILED);
    localStorage.removeItem(KEYS.GEAR);
    localStorage.removeItem(KEYS.LAST_SYNC);
  } catch (e) {
    console.error('Failed to clear cache:', e);
  }
}
