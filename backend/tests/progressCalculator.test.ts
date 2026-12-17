import { describe, expect, it } from 'vitest';
import { ProjectCalendarRecord, ProjectRecord, TaskRecord } from '../src/types/domain';
import { HierarchyIntegrityError, ValidationError } from '../src/types/errors';
import {
  calculateLeafActualProgress,
  calculateProjectProgress
} from '../src/utils/progressCalculator';

const baseNow = new Date('2026-12-15T10:00:00.000Z');

function makeProject(projectId = 'P_TEST'): ProjectRecord {
  return {
    projectId,
    projectName: 'Test SAP Project',
    description: 'Unit test project',
    timezone: 'UTC',
    createdAt: baseNow,
    updatedAt: baseNow
  };
}

function makeTask(overrides: Partial<TaskRecord> & Pick<TaskRecord, 'taskId' | 'taskName' | 'taskType'>): TaskRecord {
  return {
    projectId: 'P_TEST',
    parentId: null,
    startDate: null,
    endDate: null,
    status: 'NOT_STARTED',
    activePercentage: null,
    isDeleted: false,
    createdAt: baseNow,
    updatedAt: baseNow,
    ...overrides
  };
}

const monFriCalendar: ProjectCalendarRecord = {
  projectId: 'P_TEST',
  workingDaysOfWeek: [1, 2, 3, 4, 5],
  holidays: [],
  timezone: 'UTC',
  updatedAt: baseNow
};

describe('Actual Progress, Hierarchy & Aggregation Engine', () => {
  it('uses explicit activePercentage including valid zero and falls back cleanly on null', () => {
    expect(calculateLeafActualProgress(0, 'IN_PROGRESS')).toEqual({
      actualProgress: 0,
      actualProgressSource: 'EXPLICIT'
    });

    expect(calculateLeafActualProgress(null, 'NOT_STARTED')).toEqual({
      actualProgress: 0,
      actualProgressSource: 'STATUS_FALLBACK'
    });
    expect(calculateLeafActualProgress(null, 'OPEN')).toEqual({
      actualProgress: 0,
      actualProgressSource: 'STATUS_FALLBACK'
    });
    expect(calculateLeafActualProgress(null, 'IN_PROGRESS')).toEqual({
      actualProgress: 50,
      actualProgressSource: 'STATUS_FALLBACK'
    });
    expect(calculateLeafActualProgress(null, 'COMPLETED')).toEqual({
      actualProgress: 100,
      actualProgressSource: 'STATUS_FALLBACK'
    });
    expect(calculateLeafActualProgress(null, 'CLOSED')).toEqual({
      actualProgress: 100,
      actualProgressSource: 'STATUS_FALLBACK'
    });
  });

  it('rejects invalid percentages and unknown task statuses explicitly', () => {
    expect(() => calculateLeafActualProgress(-5, 'IN_PROGRESS')).toThrow(ValidationError);
    expect(() => calculateLeafActualProgress(101, 'IN_PROGRESS')).toThrow(ValidationError);
    expect(() => calculateLeafActualProgress(Number.NaN, 'IN_PROGRESS')).toThrow(ValidationError);
    expect(() => calculateLeafActualProgress(null, 'UNKNOWN_STATUS' as never)).toThrow(
      ValidationError
    );
  });

  it('verifies the 10-working-day / 6-elapsed / 40%-actual benchmark case', () => {
    const project = makeProject();
    const tasks: TaskRecord[] = [
      makeTask({ taskId: 'T1', taskName: 'Phase 1', taskType: 'PHASE', status: 'IN_PROGRESS' }),
      makeTask({
        taskId: 'T2',
        taskName: 'Group 1',
        taskType: 'TASK_GROUP',
        parentId: 'T1',
        status: 'IN_PROGRESS'
      }),
      makeTask({
        taskId: 'T3',
        taskName: 'Leaf Task',
        taskType: 'LEAF_TASK',
        parentId: 'T2',
        startDate: '2026-12-08',
        endDate: '2026-12-21',
        status: 'IN_PROGRESS',
        activePercentage: 40
      })
    ];

    const { response } = calculateProjectProgress(project, tasks, monFriCalendar, '2026-12-15');
    expect(response.plannedProgress).toBe(60);
    expect(response.actualProgress).toBe(40);
    expect(response.variance).toBe(-20);
    expect(response.scheduleIndicator).toBe('BEHIND_SCHEDULE');
  });

  it('aggregates bottom-up via equal-child arithmetic mean and supports deeper nesting', () => {
    const project = makeProject();
    const tasks: TaskRecord[] = [
      makeTask({ taskId: 'P', taskName: 'Phase', taskType: 'PHASE' }),
      makeTask({ taskId: 'G1', taskName: 'Group 1', taskType: 'TASK_GROUP', parentId: 'P' }),
      makeTask({
        taskId: 'G1_SUB',
        taskName: 'Nested Sub-Group',
        taskType: 'TASK_GROUP',
        parentId: 'G1'
      }),
      makeTask({
        taskId: 'L1',
        taskName: 'Leaf 1',
        taskType: 'LEAF_TASK',
        parentId: 'G1_SUB',
        startDate: '2026-12-07',
        endDate: '2026-12-11', // 100% planned on 12-15
        status: 'COMPLETED',
        activePercentage: 100
      }),
      makeTask({
        taskId: 'L2',
        taskName: 'Leaf 2',
        taskType: 'LEAF_TASK',
        parentId: 'G1_SUB',
        startDate: '2026-12-14',
        endDate: '2026-12-16', // 2/3 = 66.666...% planned on 12-15
        status: 'IN_PROGRESS',
        activePercentage: 50
      })
    ];

    const { response, nodeMetricsMap } = calculateProjectProgress(
      project,
      tasks,
      monFriCalendar,
      '2026-12-15'
    );

    // Mean of 100 and 66.666... = 83.333... -> rounded 83.33; actual = (100+50)/2 = 75
    expect(nodeMetricsMap.get('G1_SUB')?.plannedProgress).toBe(83.33);
    expect(nodeMetricsMap.get('G1_SUB')?.actualProgress).toBe(75);
    expect(response.plannedProgress).toBe(83.33);
    expect(response.actualProgress).toBe(75);
    expect(response.variance).toBe(-8.33);
    expect(response.scheduleIndicator).toBe('BEHIND_SCHEDULE');
  });

  it('excludes soft-deleted tasks and handles empty projects and empty parent groups', () => {
    const project = makeProject();

    const emptyRes = calculateProjectProgress(project, [], monFriCalendar, '2026-12-15');
    expect(emptyRes.response.plannedProgress).toBeNull();
    expect(emptyRes.response.actualProgress).toBeNull();
    expect(emptyRes.response.scheduleIndicator).toBe('NOT_APPLICABLE');
    expect(emptyRes.response.totalTaskCount).toBe(0);

    const tasksWithEmptyGroupAndDeletedLeaf: TaskRecord[] = [
      makeTask({ taskId: 'P', taskName: 'Phase', taskType: 'PHASE' }),
      makeTask({ taskId: 'G_EMPTY', taskName: 'Empty Group', taskType: 'TASK_GROUP', parentId: 'P' }),
      makeTask({ taskId: 'G_FULL', taskName: 'Full Group', taskType: 'TASK_GROUP', parentId: 'P' }),
      makeTask({
        taskId: 'L_ACTIVE',
        taskName: 'Active Leaf',
        taskType: 'LEAF_TASK',
        parentId: 'G_FULL',
        startDate: '2026-12-07',
        endDate: '2026-12-11',
        status: 'COMPLETED',
        activePercentage: 100
      }),
      makeTask({
        taskId: 'L_DELETED',
        taskName: 'Deleted Leaf',
        taskType: 'LEAF_TASK',
        parentId: 'G_FULL',
        startDate: '2026-12-07',
        endDate: '2026-12-11',
        status: 'NOT_STARTED',
        activePercentage: 0,
        isDeleted: true
      })
    ];

    const { response, nodeMetricsMap } = calculateProjectProgress(
      project,
      tasksWithEmptyGroupAndDeletedLeaf,
      monFriCalendar,
      '2026-12-15'
    );
    expect(response.totalTaskCount).toBe(4);
    expect(nodeMetricsMap.get('G_EMPTY')?.scheduleIndicator).toBe('NOT_APPLICABLE');
    expect(nodeMetricsMap.get('G_FULL')?.actualProgress).toBe(100);
    expect(response.actualProgress).toBe(100);
    expect(response.scheduleIndicator).toBe('ON_TRACK');
  });

  it('rejects missing parents, deleted parents with remaining children, cycles, duplicates, and cross-project tasks', () => {
    const project = makeProject();

    // Missing parent
    expect(() =>
      calculateProjectProgress(
        project,
        [
          makeTask({
            taskId: 'L1',
            taskName: 'Orphan',
            taskType: 'LEAF_TASK',
            parentId: 'MISSING',
            startDate: '2026-12-07',
            endDate: '2026-12-11'
          })
        ],
        monFriCalendar,
        '2026-12-15'
      )
    ).toThrow(HierarchyIntegrityError);

    // Deleted parent with remaining active child
    expect(() =>
      calculateProjectProgress(
        project,
        [
          makeTask({
            taskId: 'P_DEL',
            taskName: 'Deleted Phase',
            taskType: 'PHASE',
            isDeleted: true
          }),
          makeTask({
            taskId: 'G_ORPHAN',
            taskName: 'Active Child',
            taskType: 'TASK_GROUP',
            parentId: 'P_DEL'
          })
        ],
        monFriCalendar,
        '2026-12-15'
      )
    ).toThrow(HierarchyIntegrityError);

    // Circular hierarchy
    expect(() =>
      calculateProjectProgress(
        project,
        [
          makeTask({ taskId: 'A', taskName: 'Group A', taskType: 'TASK_GROUP', parentId: 'B' }),
          makeTask({ taskId: 'B', taskName: 'Group B', taskType: 'TASK_GROUP', parentId: 'A' })
        ],
        monFriCalendar,
        '2026-12-15'
      )
    ).toThrow(HierarchyIntegrityError);

    // Duplicate task ID
    expect(() =>
      calculateProjectProgress(
        project,
        [
          makeTask({ taskId: 'DUP', taskName: 'First', taskType: 'PHASE' }),
          makeTask({ taskId: 'DUP', taskName: 'Second', taskType: 'PHASE' })
        ],
        monFriCalendar,
        '2026-12-15'
      )
    ).toThrow(HierarchyIntegrityError);

    // Cross-project mismatch
    expect(() =>
      calculateProjectProgress(
        project,
        [
          makeTask({
            taskId: 'FOREIGN',
            projectId: 'OTHER_PROJECT',
            taskName: 'Foreign Phase',
            taskType: 'PHASE'
          })
        ],
        monFriCalendar,
        '2026-12-15'
      )
    ).toThrow(HierarchyIntegrityError);
  });
});
