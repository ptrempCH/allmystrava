import { describe, it, expect } from 'vitest';
import {
  filterActivitiesByTimeRange,
  calculateTotals,
  groupStatsByActivityType,
  groupStatsByGear,
  extractSegmentEfforts,
  calculateMostTravelledSegments,
  calculateSegmentHitlist,
  StravaActivity,
  DetailedStravaActivity,
  SegmentEffort
} from '../stats';

describe('Stats Aggregation Engine', () => {
  const refDate = new Date('2026-05-25T12:00:00Z');

  const mockActivities: StravaActivity[] = [
    {
      id: 1,
      name: 'Morning Run',
      distance: 10000, // 10km
      moving_time: 3600, // 1 hour
      elapsed_time: 3800,
      total_elevation_gain: 150,
      type: 'Run',
      sport_type: 'Run',
      start_date: '2026-05-23T08:00:00Z', // 2 days ago
      gear_id: 'shoes1',
    },
    {
      id: 2,
      name: 'Evening Ride',
      distance: 40000, // 40km
      moving_time: 5400, // 1.5 hours
      elapsed_time: 5600,
      total_elevation_gain: 450,
      type: 'Ride',
      sport_type: 'Ride',
      start_date: '2026-05-15T18:00:00Z', // 10 days ago
      gear_id: 'bike1',
    },
    {
      id: 3,
      name: 'Hike in the hills',
      distance: 8000, // 8km
      moving_time: 7200, // 2 hours
      elapsed_time: 8000,
      total_elevation_gain: 600,
      type: 'Hike',
      sport_type: 'Hike',
      start_date: '2025-10-01T10:00:00Z', // ~8 months ago
      gear_id: null,
    },
  ];

  describe('filterActivitiesByTimeRange', () => {
    it('should return all activities for "all"', () => {
      const res = filterActivitiesByTimeRange(mockActivities, 'all', refDate);
      expect(res).toHaveLength(3);
    });

    it('should return only activities in the last 7 days', () => {
      const res = filterActivitiesByTimeRange(mockActivities, '7d', refDate);
      expect(res).toHaveLength(1);
      expect(res[0].id).toBe(1);
    });

    it('should return activities in the last 30 days', () => {
      const res = filterActivitiesByTimeRange(mockActivities, '30d', refDate);
      expect(res).toHaveLength(2);
      expect(res.map(a => a.id)).toContain(1);
      expect(res.map(a => a.id)).toContain(2);
    });

    it('should return activities in the last 365 days', () => {
      const res = filterActivitiesByTimeRange(mockActivities, '365d', refDate);
      expect(res).toHaveLength(3);
    });
  });

  describe('calculateTotals', () => {
    it('should compute exact totals correctly', () => {
      const res = calculateTotals(mockActivities);
      expect(res.count).toBe(3);
      expect(res.distanceKm).toBe(58); // 10 + 40 + 8
      expect(res.elevationM).toBe(1200); // 150 + 450 + 600
      expect(res.movingTimeHours).toBe(4.5); // 1 + 1.5 + 2 = 4.5 hours
      expect(res.movingTimeSeconds).toBe(3600 + 5400 + 7200);
    });
  });

  describe('groupStatsByActivityType', () => {
    it('should group activities by type and sort by distance descending', () => {
      const res = groupStatsByActivityType(mockActivities);
      expect(res).toHaveLength(3);
      
      expect(res[0].type).toBe('Ride');
      expect(res[0].distance).toBe(40);
      expect(res[0].movingTime).toBe(1.5);
      expect(res[0].count).toBe(1);

      expect(res[1].type).toBe('Run');
      expect(res[1].distance).toBe(10);
      expect(res[1].movingTime).toBe(1);
      expect(res[1].count).toBe(1);
    });
  });

  describe('groupStatsByGear', () => {
    it('should group by gear ID and resolve human readable names', () => {
      const gearNames = {
        shoes1: 'Nike Pegasus 39',
        bike1: 'Specialized Allez',
      };
      const res = groupStatsByGear(mockActivities, gearNames);
      expect(res).toHaveLength(3);

      const bikeGear = res.find(g => g.id === 'bike1');
      expect(bikeGear).toBeDefined();
      expect(bikeGear!.name).toBe('Specialized Allez');
      expect(bikeGear!.distance).toBe(40);

      const unassignedGear = res.find(g => g.id === 'unassigned');
      expect(unassignedGear).toBeDefined();
      expect(unassignedGear!.name).toBe('No Gear Assigned');
      expect(unassignedGear!.distance).toBe(8);
    });
  });

  describe('Segment Calculations', () => {
    const mockDetailedActivities: DetailedStravaActivity[] = [
      {
        id: 101,
        name: 'Short Run',
        distance: 5000,
        moving_time: 1200,
        elapsed_time: 1300,
        total_elevation_gain: 20,
        type: 'Run',
        sport_type: 'Run',
        start_date: '2026-05-20T08:00:00Z',
        gear_id: 'shoes1',
        segment_efforts: [
          {
            id: 9001,
            name: 'Hill Climb Segment',
            elapsed_time: 150,
            moving_time: 150,
            start_date: '2026-05-20T08:05:00Z',
            pr_rank: 1,
            kom_rank: null,
            segment: {
              id: 5001,
              name: 'Hill Climb Segment',
              activity_type: 'Run',
              distance: 400,
              average_grade: 8.5,
            },
          },
          {
            id: 9002,
            name: 'Flat Dash',
            elapsed_time: 45,
            moving_time: 45,
            start_date: '2026-05-20T08:10:00Z',
            pr_rank: 2,
            kom_rank: null,
            segment: {
              id: 5002,
              name: 'Flat Dash',
              activity_type: 'Run',
              distance: 300,
              average_grade: 0.1,
            },
          },
        ],
      },
      {
        id: 102,
        name: 'Another Run',
        distance: 6000,
        moving_time: 1500,
        elapsed_time: 1600,
        total_elevation_gain: 30,
        type: 'Run',
        sport_type: 'Run',
        start_date: '2026-05-22T08:00:00Z',
        gear_id: 'shoes1',
        segment_efforts: [
          {
            id: 9003,
            name: 'Hill Climb Segment',
            elapsed_time: 160,
            moving_time: 160,
            start_date: '2026-05-22T08:05:00Z',
            pr_rank: null,
            kom_rank: null,
            segment: {
              id: 5001,
              name: 'Hill Climb Segment',
              activity_type: 'Run',
              distance: 400,
              average_grade: 8.5,
            },
          },
        ],
      },
    ];

    it('should extract segment efforts correctly', () => {
      const efforts = extractSegmentEfforts(mockDetailedActivities);
      expect(efforts).toHaveLength(3);
      expect(efforts.map(e => e.id)).toEqual([9001, 9002, 9003]);
    });

    it('should calculate most travelled segments', () => {
      const efforts = extractSegmentEfforts(mockDetailedActivities);
      const res = calculateMostTravelledSegments(efforts);
      
      expect(res).toHaveLength(2);
      expect(res[0].segmentId).toBe(5001);
      expect(res[0].visits).toBe(2);
      expect(res[0].bestTime).toBe(150); // min of 150 and 160

      expect(res[1].segmentId).toBe(5002);
      expect(res[1].visits).toBe(1);
    });

    it('should filter and sort PR records for hitlist', () => {
      const efforts = extractSegmentEfforts(mockDetailedActivities);
      const res = calculateSegmentHitlist(efforts);

      expect(res).toHaveLength(2); // Only PR 1 and PR 2, non-PR is ignored
      
      // Sorted chronologically (descending), 9002 (08:10) comes before 9001 (08:05)
      expect(res[0].segmentId).toBe(5002); 
      expect(res[0].rank).toBe(2);

      expect(res[1].segmentId).toBe(5001); 
      expect(res[1].rank).toBe(1);
    });
  });
});
