import { describe, expect, it } from 'vitest';
import { getCurrentDateInTimezone, isValidIsoDate } from '../src/utils/dateUtils';
import {
  buildProjectPrefixIndex,
  calculateLeafPlannedProgress,
  countWorkingDaysInclusive,
  createCalendarLookup
} from '../src/utils/workingDays';

describe('Date & Working-Day Calculation Utilities', () => {
  it('validates strict calendar ISO dates and rejects impossible dates', () => {
    expect(isValidIsoDate('2026-12-15')).toBe(true);
    expect(isValidIsoDate('2024-02-29')).toBe(true); // leap year
    expect(isValidIsoDate('2026-02-29')).toBe(false); // non-leap year
    expect(isValidIsoDate('2026-02-30')).toBe(false);
    expect(isValidIsoDate('15-12-2026')).toBe(false);
  });

  it('excludes weekends using default Monday-Friday calendar', () => {
    // 2026-12-07 (Mon) to 2026-12-13 (Sun) => 5 working days
    expect(countWorkingDaysInclusive('2026-12-07', '2026-12-13')).toBe(5);
  });

  it('excludes configured project holidays and does not double-exclude holidays on weekends', () => {
    // 2026-12-21 (Mon) to 2026-12-27 (Sun):
    // Mon 21, Tue 22, Wed 23, Thu 24, Fri 25 (holiday), Sat 26 (weekend + holiday), Sun 27 (weekend)
    // Working days = 4
    const count = countWorkingDaysInclusive('2026-12-21', '2026-12-27', {
      workingDaysOfWeek: [1, 2, 3, 4, 5],
      holidays: ['2026-12-25', '2026-12-26']
    });
    expect(count).toBe(4);
  });

  it('supports configurable non-standard working weeks (e.g., Sunday-Thursday)', () => {
    // 2026-12-13 (Sun) to 2026-12-19 (Sat): Sun..Thu = 5 days
    const count = countWorkingDaysInclusive('2026-12-13', '2026-12-19', {
      workingDaysOfWeek: [0, 1, 2, 3, 4],
      holidays: []
    });
    expect(count).toBe(5);
  });

  it('computes exact planned progress for 10 total / 6 elapsed working days (60%)', () => {
    const lookup = createCalendarLookup({
      workingDaysOfWeek: [1, 2, 3, 4, 5],
      holidays: []
    });
    // 2026-12-08 (Tue) to 2026-12-21 (Mon) = 10 working days
    // As of 2026-12-15 (Tue) = 6 elapsed working days (Dec 8,9,10,11,14,15)
    const result = calculateLeafPlannedProgress(
      '2026-12-08',
      '2026-12-21',
      '2026-12-15',
      lookup
    );
    expect(result.workingDays.isValidRange).toBe(true);
    expect(result.workingDays.totalPlannedWorkingDays).toBe(10);
    expect(result.workingDays.elapsedWorkingDays).toBe(6);
    expect(result.plannedProgress).toBe(60);
  });

  it('matches prefix-index counts identically with direct counting', () => {
    const lookup = createCalendarLookup({
      workingDaysOfWeek: [1, 2, 3, 4, 5],
      holidays: ['2026-12-25', '2027-01-01']
    });
    const ranges = [
      { startDate: '2026-12-14', endDate: '2026-12-28' },
      { startDate: '2026-12-29', endDate: '2027-01-06' }
    ];
    const prefixIndex = buildProjectPrefixIndex(ranges, '2026-12-15', lookup);
    expect(prefixIndex).toBeDefined();

    for (const r of ranges) {
      const direct = calculateLeafPlannedProgress(r.startDate, r.endDate, '2026-12-15', lookup);
      const indexed = calculateLeafPlannedProgress(
        r.startDate,
        r.endDate,
        '2026-12-15',
        lookup,
        prefixIndex
      );
      expect(indexed).toEqual(direct);
    }
  });

  it('handles before start date (0%), on/after end date (100%), and single-working-day tasks', () => {
    const lookup = createCalendarLookup(null);

    // Before start
    const before = calculateLeafPlannedProgress('2026-12-16', '2026-12-18', '2026-12-15', lookup);
    expect(before.plannedProgress).toBe(0);
    expect(before.workingDays.elapsedWorkingDays).toBe(0);

    // After end (capped at 100%)
    const after = calculateLeafPlannedProgress('2026-12-07', '2026-12-11', '2026-12-15', lookup);
    expect(after.plannedProgress).toBe(100);
    expect(after.workingDays.elapsedWorkingDays).toBe(5);

    // Single-working-day task on its day
    const singleDay = calculateLeafPlannedProgress('2026-12-15', '2026-12-15', '2026-12-15', lookup);
    expect(singleDay.workingDays.totalPlannedWorkingDays).toBe(1);
    expect(singleDay.workingDays.elapsedWorkingDays).toBe(1);
    expect(singleDay.plannedProgress).toBe(100);
  });

  it('handles invalid ranges, endDate before startDate, and zero working-day duration explicitly', () => {
    const lookup = createCalendarLookup({
      workingDaysOfWeek: [1, 2, 3, 4, 5],
      holidays: ['2026-12-25']
    });

    const reversed = calculateLeafPlannedProgress('2026-12-20', '2026-12-10', '2026-12-15', lookup);
    expect(reversed.plannedProgress).toBeNull();
    expect(reversed.workingDays.isValidRange).toBe(false);

    const invalidFmt = calculateLeafPlannedProgress('2026-02-30', '2026-12-15', '2026-12-15', lookup);
    expect(invalidFmt.plannedProgress).toBeNull();
    expect(invalidFmt.workingDays.isValidRange).toBe(false);

    // Weekend-only span: 2026-12-12 (Sat) to 2026-12-13 (Sun)
    const weekendOnly = calculateLeafPlannedProgress('2026-12-12', '2026-12-13', '2026-12-15', lookup);
    expect(weekendOnly.workingDays.totalPlannedWorkingDays).toBe(0);
    expect(weekendOnly.plannedProgress).toBeNull();
    expect(weekendOnly.workingDays.isValidRange).toBe(false);
  });

  it('resolves timezone-aware YYYY-MM-DD current date consistently', () => {
    // 2026-12-15T20:00:00Z is still 2026-12-15 in UTC, but 2026-12-16 in Asia/Kolkata (+05:30)
    const instant = new Date('2026-12-15T20:00:00.000Z');
    expect(getCurrentDateInTimezone('UTC', instant)).toBe('2026-12-15');
    expect(getCurrentDateInTimezone('Asia/Kolkata', instant)).toBe('2026-12-16');
  });
});
