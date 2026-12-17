import { LeafWorkingDayInfo, ProjectCalendarRecord } from '../types/domain';
import {
  dayIndexToIsoDate,
  dayIndexToWeekday,
  isValidIsoDate,
  isoDateToDayIndex
} from './dateUtils';

export const DEFAULT_WORKING_DAYS: readonly number[] = [1, 2, 3, 4, 5];

export interface CalendarLookup {
  workingDaysSet: ReadonlySet<number>;
  holidayDayIndices: ReadonlySet<number>;
}

/**
 * Builds Set-based lookups for O(1) weekday and holiday checks.
 */
export function createCalendarLookup(
  calendar?: Pick<ProjectCalendarRecord, 'workingDaysOfWeek' | 'holidays'> | null
): CalendarLookup {
  const workingDays =
    calendar && Array.isArray(calendar.workingDaysOfWeek) && calendar.workingDaysOfWeek.length > 0
      ? calendar.workingDaysOfWeek
      : DEFAULT_WORKING_DAYS;

  const workingDaysSet = new Set<number>(workingDays.filter((d) => d >= 0 && d <= 6));
  const holidayDayIndices = new Set<number>();

  if (calendar?.holidays) {
    for (const holiday of calendar.holidays) {
      if (isValidIsoDate(holiday)) {
        holidayDayIndices.add(isoDateToDayIndex(holiday));
      }
    }
  }

  return { workingDaysSet, holidayDayIndices };
}

/**
 * Checks whether a single UTC day index is a working day according to the calendar.
 */
export function isWorkingDayIndex(dayIndex: number, lookup: CalendarLookup): boolean {
  if (!lookup.workingDaysSet.has(dayIndexToWeekday(dayIndex))) {
    return false;
  }
  return !lookup.holidayDayIndices.has(dayIndex);
}

/**
 * Prefix-sum calendar index for O(1) inclusive working-day range queries
 * after O(D) preprocessing over the project's date span.
 */
export class WorkingDayPrefixIndex {
  private readonly minDayIndex: number;
  private readonly maxDayIndex: number;
  private readonly prefixSums: Int32Array;

  constructor(minDayIndex: number, maxDayIndex: number, lookup: CalendarLookup) {
    this.minDayIndex = minDayIndex;
    this.maxDayIndex = Math.max(minDayIndex, maxDayIndex);
    const length = this.maxDayIndex - this.minDayIndex + 1;
    this.prefixSums = new Int32Array(length + 1);

    for (let offset = 0; offset < length; offset++) {
      const currentDay = this.minDayIndex + offset;
      const working = isWorkingDayIndex(currentDay, lookup) ? 1 : 0;
      this.prefixSums[offset + 1] = this.prefixSums[offset] + working;
    }
  }

  /**
   * Counts inclusive working days in [startDayIndex, endDayIndex] in O(1) time.
   */
  public countInclusive(startDayIndex: number, endDayIndex: number): number {
    if (endDayIndex < startDayIndex) {
      return 0;
    }
    const clampedStart = Math.max(startDayIndex, this.minDayIndex);
    const clampedEnd = Math.min(endDayIndex, this.maxDayIndex);
    if (clampedEnd < clampedStart) {
      return 0;
    }
    const startOffset = clampedStart - this.minDayIndex;
    const endOffset = clampedEnd - this.minDayIndex;
    return this.prefixSums[endOffset + 1] - this.prefixSums[startOffset];
  }
}

/**
 * Direct inclusive working-day counter for standalone or single-task evaluations.
 */
export function countWorkingDaysInclusive(
  startDate: string,
  endDate: string,
  calendar?: Pick<ProjectCalendarRecord, 'workingDaysOfWeek' | 'holidays'> | null
): number {
  if (!isValidIsoDate(startDate) || !isValidIsoDate(endDate)) {
    return 0;
  }
  const startIdx = isoDateToDayIndex(startDate);
  const endIdx = isoDateToDayIndex(endDate);
  if (endIdx < startIdx) {
    return 0;
  }

  const lookup = createCalendarLookup(calendar);
  let count = 0;
  for (let day = startIdx; day <= endIdx; day++) {
    if (isWorkingDayIndex(day, lookup)) {
      count++;
    }
  }
  return count;
}

export interface LeafPlannedProgressResult {
  plannedProgress: number | null;
  workingDays: LeafWorkingDayInfo;
}

/**
 * Computes planned progress and working-day counts for a single leaf task.
 * Uses an optional WorkingDayPrefixIndex for O(1) range queries when evaluating large projects.
 */
export function calculateLeafPlannedProgress(
  startDate: string | null,
  endDate: string | null,
  asOfDate: string,
  lookup: CalendarLookup,
  prefixIndex?: WorkingDayPrefixIndex
): LeafPlannedProgressResult {
  if (!startDate || !endDate) {
    return {
      plannedProgress: null,
      workingDays: {
        totalPlannedWorkingDays: 0,
        elapsedWorkingDays: 0,
        startDate,
        endDate,
        isValidRange: false,
        validationNote: 'Leaf task is missing startDate or endDate.'
      }
    };
  }

  if (!isValidIsoDate(startDate) || !isValidIsoDate(endDate)) {
    return {
      plannedProgress: null,
      workingDays: {
        totalPlannedWorkingDays: 0,
        elapsedWorkingDays: 0,
        startDate,
        endDate,
        isValidRange: false,
        validationNote: 'Leaf task has an invalid startDate or endDate format.'
      }
    };
  }

  const startIdx = isoDateToDayIndex(startDate);
  const endIdx = isoDateToDayIndex(endDate);
  const asOfIdx = isoDateToDayIndex(asOfDate);

  if (endIdx < startIdx) {
    return {
      plannedProgress: null,
      workingDays: {
        totalPlannedWorkingDays: 0,
        elapsedWorkingDays: 0,
        startDate,
        endDate,
        isValidRange: false,
        validationNote: `endDate (${endDate}) cannot be earlier than startDate (${startDate}).`
      }
    };
  }

  const countRange = (fromIdx: number, toIdx: number): number => {
    if (toIdx < fromIdx) return 0;
    if (prefixIndex) {
      return prefixIndex.countInclusive(fromIdx, toIdx);
    }
    let total = 0;
    for (let day = fromIdx; day <= toIdx; day++) {
      if (isWorkingDayIndex(day, lookup)) total++;
    }
    return total;
  };

  const totalPlannedWorkingDays = countRange(startIdx, endIdx);

  if (totalPlannedWorkingDays === 0) {
    return {
      plannedProgress: null,
      workingDays: {
        totalPlannedWorkingDays: 0,
        elapsedWorkingDays: 0,
        startDate,
        endDate,
        isValidRange: false,
        validationNote: 'Task date range contains zero working days under the project calendar.'
      }
    };
  }

  let elapsedWorkingDays = 0;
  let plannedProgress = 0;

  if (asOfIdx < startIdx) {
    elapsedWorkingDays = 0;
    plannedProgress = 0;
  } else if (asOfIdx >= endIdx) {
    elapsedWorkingDays = totalPlannedWorkingDays;
    plannedProgress = 100;
  } else {
    elapsedWorkingDays = countRange(startIdx, asOfIdx);
    plannedProgress = Math.min(100, Math.max(0, (elapsedWorkingDays / totalPlannedWorkingDays) * 100));
  }

  return {
    plannedProgress,
    workingDays: {
      totalPlannedWorkingDays,
      elapsedWorkingDays,
      startDate,
      endDate,
      isValidRange: true
    }
  };
}

/**
 * Builds a reusable WorkingDayPrefixIndex covering all valid leaf date ranges and asOfDate.
 */
export function buildProjectPrefixIndex(
  tasks: ReadonlyArray<{ startDate: string | null; endDate: string | null }>,
  asOfDate: string,
  lookup: CalendarLookup
): WorkingDayPrefixIndex | undefined {
  const asOfIdx = isoDateToDayIndex(asOfDate);
  let minIdx = asOfIdx;
  let maxIdx = asOfIdx;
  let hasValidRange = false;

  for (const task of tasks) {
    if (task.startDate && task.endDate && isValidIsoDate(task.startDate) && isValidIsoDate(task.endDate)) {
      const s = isoDateToDayIndex(task.startDate);
      const e = isoDateToDayIndex(task.endDate);
      if (e >= s) {
        if (!hasValidRange || s < minIdx) minIdx = s;
        if (!hasValidRange || e > maxIdx) maxIdx = e;
        hasValidRange = true;
      }
    }
  }

  if (!hasValidRange) {
    return undefined;
  }

  minIdx = Math.min(minIdx, asOfIdx);
  maxIdx = Math.max(maxIdx, asOfIdx);

  // Guard against extreme synthetic spans (> 500 years)
  if (maxIdx - minIdx > 200_000) {
    return undefined;
  }

  return new WorkingDayPrefixIndex(minIdx, maxIdx, lookup);
}

/**
 * Returns the earliest valid startDate and latest valid endDate across active tasks.
 */
export function computeProjectDateRange(
  tasks: ReadonlyArray<{ startDate: string | null; endDate: string | null }>
): { startDate: string | null; endDate: string | null } {
  let minIdx: number | null = null;
  let maxIdx: number | null = null;

  for (const task of tasks) {
    if (task.startDate && isValidIsoDate(task.startDate)) {
      const s = isoDateToDayIndex(task.startDate);
      if (minIdx === null || s < minIdx) minIdx = s;
    }
    if (task.endDate && isValidIsoDate(task.endDate)) {
      const e = isoDateToDayIndex(task.endDate);
      if (maxIdx === null || e > maxIdx) maxIdx = e;
    }
  }

  return {
    startDate: minIdx !== null ? dayIndexToIsoDate(minIdx) : null,
    endDate: maxIdx !== null ? dayIndexToIsoDate(maxIdx) : null
  };
}
