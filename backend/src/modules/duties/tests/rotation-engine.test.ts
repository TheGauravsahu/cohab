import { describe, expect, it } from 'vitest';
import { mergeDutyTemplates } from '../domain/duty-templates.js';
import {
  buildMonthlySchedule,
  redistributeAssignments,
} from '../domain/rotation-engine.js';

describe('duty templates & monthly rotation engine', () => {
  it('merges built-in templates with custom room tasks without duplicates', () => {
    const merged = mergeDutyTemplates([
      { title: '  fill   water ', difficultyPoints: 4 },
      { title: 'Take Out Garbage', difficultyPoints: 2 },
    ]);

    expect(merged.map((t) => t.title)).toEqual([
      'Fill Water',
      'Clean Room',
      'Clean Utensils',
      'Take Out Garbage',
    ]);
    expect(merged[0]?.defaultDifficultyPoints).toBe(2);
    expect(merged[3]?.isBuiltIn).toBe(false);
  });

  it('equally distributes a full future month across 3 members', () => {
    const schedule = buildMonthlySchedule({
      month: '2027-01',
      todayIsoDate: '2026-12-30',
      members: [
        { id: 'm1', displayName: 'Prince' },
        { id: 'm2', displayName: 'Vishwanath' },
        { id: 'm3', displayName: 'Rahul' },
      ],
      existingDatesForTask: [],
    });

    expect(schedule).toHaveLength(31);
    const counts = new Map<string, number>();
    for (const item of schedule) {
      counts.set(item.assignedMemberId, (counts.get(item.assignedMemberId) ?? 0) + 1);
    }
    expect(counts.get('m1')).toBe(11);
    expect(counts.get('m2')).toBe(10);
    expect(counts.get('m3')).toBe(10);
  });

  it('starts from today for the current month and skips existing dates', () => {
    const schedule = buildMonthlySchedule({
      month: '2026-12',
      todayIsoDate: '2026-12-30',
      members: [
        { id: 'm1', displayName: 'Prince' },
        { id: 'm2', displayName: 'Vishwanath' },
      ],
      existingDatesForTask: ['2026-12-30'],
    });

    expect(schedule).toEqual([
      {
        assignedMemberId: 'm1',
        assignedMemberName: 'Prince',
        assignedDate: '2026-12-31',
      },
    ]);
  });

  it('rejects past months', () => {
    expect(() =>
      buildMonthlySchedule({
        month: '2026-11',
        todayIsoDate: '2026-12-30',
        members: [{ id: 'm1', displayName: 'Prince' }],
        existingDatesForTask: [],
      }),
    ).toThrow('Cannot auto-assign duties for a past month.');
  });

  it('rejects an invalid calendar month', () => {
    expect(() =>
      buildMonthlySchedule({
        month: '2027-13',
        todayIsoDate: '2026-12-30',
        members: [{ id: 'm1', displayName: 'Prince' }],
        existingDatesForTask: [],
      }),
    ).toThrow('Month must be a valid calendar month.');
  });

  it('excludes unavailable members on each monthly assignment date', () => {
    const schedule = buildMonthlySchedule({
      month: '2027-01',
      todayIsoDate: '2026-12-30',
      members: [
        { id: 'm1', displayName: 'Prince' },
        { id: 'm2', displayName: 'Vishwanath' },
      ],
      existingDatesForTask: [],
      unavailableRanges: [
        { memberId: 'm1', startDate: '2027-01-01', endDate: '2027-01-02' },
      ],
    });

    expect(schedule.slice(0, 3).map((item) => item.assignedMemberId)).toEqual([
      'm2',
      'm2',
      'm1',
    ]);
  });

  it("redistributes absences evenly while honoring other roommates' unavailable dates", () => {
    const result = redistributeAssignments({
      assignments: [
        { id: 'd1', assignedDate: '2027-01-01' },
        { id: 'd2', assignedDate: '2027-01-02' },
        { id: 'd3', assignedDate: '2027-01-03' },
        { id: 'd4', assignedDate: '2027-01-04' },
        { id: 'd5', assignedDate: '2027-01-05' },
      ],
      members: [
        { id: 'absent', displayName: 'Absent' },
        { id: 'm1', displayName: 'One' },
        { id: 'm2', displayName: 'Two' },
      ],
      unavailableRanges: [
        { memberId: 'absent', startDate: '2027-01-01', endDate: '2027-01-10' },
        { memberId: 'm2', startDate: '2027-01-01', endDate: '2027-01-02' },
      ],
      excludedMemberId: 'absent',
    });

    expect(result.kind).toBe('ASSIGNED');
    if (result.kind === 'ASSIGNED') {
      expect(result.assignments.slice(0, 2).map((assignment) => assignment.assignedMemberId)).toEqual([
        'm1',
        'm1',
      ]);
      const distribution = result.assignments.reduce<Record<string, number>>((counts, assignment) => {
        counts[assignment.assignedMemberId] = (counts[assignment.assignedMemberId] ?? 0) + 1;
        return counts;
      }, {});
      expect(Math.abs((distribution.m1 ?? 0) - (distribution.m2 ?? 0))).toBeLessThanOrEqual(1);
    }
  });
});
