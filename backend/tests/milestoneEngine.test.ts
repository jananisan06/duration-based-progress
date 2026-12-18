import { describe, expect, it } from 'vitest';
import { ProjectCalendarRecord, ProjectRecord, TaskRecord } from '../src/types/domain';
import { ValidationError } from '../src/types/errors';
import { buildTaskHierarchy } from '../src/utils/hierarchy';
import {
  calculateMilestoneProjectProgress,
  distributeMilestoneWeights
} from '../src/utils/milestoneEngine';
import { calculateProjectProgress } from '../src/utils/progressCalculator';

const now = new Date('2026-12-15T09:00:00.000Z');

function makeProject(overrides: Partial<ProjectRecord> = {}): ProjectRecord {
  return {
    projectId: 'P_FIXTURE',
    projectName: 'SAP S/4HANA Reference Fixture',
    description: 'Isolated test fixture',
    timezone: 'Asia/Kolkata',
    startDate: '2026-12-01',
    endDate: '2027-01-15',
    defaultCalculationMethod: 'milestone',
    milestoneValidationMode: 'STRICT',
    milestoneConfigStatus: 'UNCONFIGURED',
    milestoneConfigVersion: 1,
    milestoneWeights: {},
    createdAt: now,
    updatedAt: now,
    ...overrides
  };
}

function makeTask(
  overrides: Partial<TaskRecord> & Pick<TaskRecord, 'taskId' | 'taskName' | 'taskType'>
): TaskRecord {
  return {
    projectId: 'P_FIXTURE',
    parentId: null,
    startDate: null,
    endDate: null,
    status: 'NOT_STARTED',
    activePercentage: null,
    manualMilestonePercentage: null,
    isDeleted: false,
    createdAt: now,
    updatedAt: now,
    ...overrides
  };
}

const monFriCalendar: ProjectCalendarRecord = {
  projectId: 'P_FIXTURE',
  workingDaysOfWeek: [1, 2, 3, 4, 5],
  holidays: ['2026-12-25', '2027-01-01'],
  timezone: 'Asia/Kolkata',
  updatedAt: now
};

function buildReferenceFixtureTasks(): TaskRecord[] {
  return [
    makeTask({ taskId: 'T001', taskName: 'Explore Phase', taskType: 'PHASE' }),
    makeTask({
      taskId: 'T002',
      taskName: 'Fit-to-Standard Workshops',
      taskType: 'TASK_GROUP',
      parentId: 'T001'
    }),
    makeTask({
      taskId: 'T003',
      taskName: 'Finance Workshop',
      taskType: 'LEAF_TASK',
      parentId: 'T002',
      startDate: '2026-12-01',
      endDate: '2026-12-07', // 5 total, 5 elapsed
      status: 'COMPLETED',
      activePercentage: 100
    }),
    makeTask({
      taskId: 'T004',
      taskName: 'Procurement Workshop',
      taskType: 'LEAF_TASK',
      parentId: 'T002',
      startDate: '2026-12-08',
      endDate: '2026-12-12', // 4 total, 4 elapsed
      status: 'IN_PROGRESS',
      activePercentage: 75
    }),
    makeTask({
      taskId: 'T005',
      taskName: 'Requirement Analysis',
      taskType: 'TASK_GROUP',
      parentId: 'T001'
    }),
    makeTask({
      taskId: 'T006',
      taskName: 'Gap Identification',
      taskType: 'LEAF_TASK',
      parentId: 'T005',
      startDate: '2026-12-13',
      endDate: '2026-12-16', // 3 total, 2 elapsed
      status: 'IN_PROGRESS',
      activePercentage: 50
    }),
    makeTask({
      taskId: 'T007',
      taskName: 'Requirement Documentation',
      taskType: 'LEAF_TASK',
      parentId: 'T005',
      startDate: '2026-12-17',
      endDate: '2026-12-20', // 2 total, 0 elapsed
      status: 'NOT_STARTED',
      activePercentage: 0
    }),
    makeTask({ taskId: 'T008', taskName: 'Realize Phase', taskType: 'PHASE' }),
    makeTask({
      taskId: 'T009',
      taskName: 'System Configuration',
      taskType: 'TASK_GROUP',
      parentId: 'T008'
    }),
    makeTask({
      taskId: 'T010',
      taskName: 'Finance Configuration',
      taskType: 'LEAF_TASK',
      parentId: 'T009',
      startDate: '2026-12-21',
      endDate: '2026-12-28', // 5 total, 0 elapsed
      status: 'NOT_STARTED',
      activePercentage: 0
    }),
    makeTask({
      taskId: 'T011',
      taskName: 'Procurement Configuration',
      taskType: 'LEAF_TASK',
      parentId: 'T009',
      startDate: '2026-12-29',
      endDate: '2027-01-05', // 5 total, 0 elapsed
      status: 'NOT_STARTED',
      activePercentage: 0
    }),
    makeTask({
      taskId: 'T012',
      taskName: 'Testing',
      taskType: 'TASK_GROUP',
      parentId: 'T008'
    }),
    makeTask({
      taskId: 'T013',
      taskName: 'Unit Testing',
      taskType: 'LEAF_TASK',
      parentId: 'T012',
      startDate: '2027-01-06',
      endDate: '2027-01-08', // 3 total, 0 elapsed
      status: 'NOT_STARTED',
      activePercentage: 0
    }),
    makeTask({
      taskId: 'T014',
      taskName: 'Integration Testing',
      taskType: 'LEAF_TASK',
      parentId: 'T012',
      startDate: '2027-01-09',
      endDate: '2027-01-15', // 5 total, 0 elapsed
      status: 'NOT_STARTED',
      activePercentage: 0
    })
  ];
}

describe('Milestone Calculation Engine & Validation Modes', () => {
  it('verifies Section 21 Mandatory Reference Calculation Fixture (Milestone + Duration)', () => {
    const tasks = buildReferenceFixtureTasks();
    const project = makeProject({
      milestoneValidationMode: 'STRICT',
      milestoneWeights: {
        T001: 40,
        T002: 25,
        T003: 15,
        T004: 10,
        T005: 15, // auto or manual 15
        T006: null, // auto -> 7.5
        T007: null, // auto -> 7.5
        T008: null, // auto -> 60
        T009: 40,
        T010: null, // auto -> 20
        T011: null, // auto -> 20
        T012: null, // auto -> 20
        T013: null, // auto -> 10
        T014: null // auto -> 10
      }
    });

    const milestoneRes = calculateMilestoneProjectProgress(
      project,
      tasks,
      monFriCalendar,
      '2026-12-15'
    );

    expect(milestoneRes.response.isFinalizedReport).toBe(true);
    expect(milestoneRes.response.plannedProgress).toBeCloseTo(30, 5);
    expect(milestoneRes.response.actualProgress).toBeCloseTo(26.25, 5);
    expect(milestoneRes.response.variance).toBeCloseTo(-3.75, 5);

    const explore = milestoneRes.nodeMetricsMap.get('T001')!;
    expect(explore.effectiveMilestoneWeightage).toBeCloseTo(40, 4);
    expect(explore.plannedCompletion).toBeCloseTo(75, 4);
    expect(explore.actualCompletion).toBeCloseTo(65.63, 2); // 65.625 rounded to 2dp

    expect(milestoneRes.nodeMetricsMap.get('T003')?.plannedContribution).toBeCloseTo(15, 4);
    expect(milestoneRes.nodeMetricsMap.get('T004')?.plannedContribution).toBeCloseTo(10, 4);
    expect(milestoneRes.nodeMetricsMap.get('T006')?.effectiveMilestoneWeightage).toBeCloseTo(7.5, 4);
    expect(milestoneRes.nodeMetricsMap.get('T006')?.plannedContribution).toBeCloseTo(5, 4);
    expect(milestoneRes.nodeMetricsMap.get('T007')?.plannedContribution).toBeCloseTo(0, 4);
    expect(milestoneRes.nodeMetricsMap.get('T008')?.effectiveMilestoneWeightage).toBeCloseTo(60, 4);

    // Verify Duration-Based result on the exact same fixture
    const durationRes = calculateProjectProgress(
      project,
      tasks,
      monFriCalendar,
      '2026-12-15',
      { method: 'duration' }
    );
    expect(durationRes.response.plannedProgress).toBeCloseTo(33.33, 2);
    expect(durationRes.response.actualProgress).toBeCloseTo(28.13, 2); // 28.125 rounded
    expect(durationRes.response.variance).toBeCloseTo(-5.21, 2); // -5.208333 rounded
  });

  it('distributes mixed manual and automatic weightages including repeating decimals and explicit 0%', () => {
    const tasks = [
      makeTask({ taskId: 'P1', taskName: 'Phase 1', taskType: 'PHASE' }),
      makeTask({ taskId: 'G1', taskName: 'Group 1', taskType: 'TASK_GROUP', parentId: 'P1' }),
      makeTask({
        taskId: 'L1',
        taskName: 'Leaf 1',
        taskType: 'LEAF_TASK',
        parentId: 'G1',
        startDate: '2026-12-01',
        endDate: '2026-12-04',
        status: 'COMPLETED',
        activePercentage: 100
      }),
      makeTask({
        taskId: 'L2',
        taskName: 'Leaf 2',
        taskType: 'LEAF_TASK',
        parentId: 'G1',
        startDate: '2026-12-01',
        endDate: '2026-12-04',
        status: 'NOT_STARTED',
        activePercentage: 0
      }),
      makeTask({
        taskId: 'L3',
        taskName: 'Leaf 3',
        taskType: 'LEAF_TASK',
        parentId: 'G1',
        startDate: '2026-12-01',
        endDate: '2026-12-04',
        status: 'NOT_STARTED',
        activePercentage: 0
      }),
      makeTask({
        taskId: 'L4',
        taskName: 'Explicit Zero Leaf',
        taskType: 'LEAF_TASK',
        parentId: 'G1',
        startDate: '2026-12-01',
        endDate: '2026-12-04',
        status: 'COMPLETED',
        activePercentage: 100
      })
    ];

    const { roots } = buildTaskHierarchy('P_FIXTURE', tasks);
    const dist = distributeMilestoneWeights(
      roots,
      { L4: 0 }, // explicit zero, others null -> 100 / 3 = 33.3333...
      'STRICT',
      { throwOnStrictError: true }
    );

    expect(dist.weightsByTaskId.get('L4')?.effectiveWeightage).toBe(0);
    expect(dist.weightsByTaskId.get('L4')?.allocationSource).toBe('MANUAL');
    expect(dist.weightsByTaskId.get('L1')?.effectiveWeightage).toBeCloseTo(100 / 3, 6);
    expect(dist.weightsByTaskId.get('L2')?.effectiveWeightage).toBeCloseTo(100 / 3, 6);
    expect(dist.weightsByTaskId.get('L3')?.effectiveWeightage).toBeCloseTo(100 / 3, 6);

    const leafSum = ['L1', 'L2', 'L3', 'L4'].reduce(
      (sum, id) => sum + (dist.weightsByTaskId.get(id)?.effectiveWeightage ?? 0),
      0
    );
    expect(leafSum).toBeCloseTo(100, 6);
  });

  it('enforces Strict Mode rejections for over-allocation, under-allocation, and negative values', () => {
    const tasks = buildReferenceFixtureTasks();
    const { roots } = buildTaskHierarchy('P_FIXTURE', tasks);

    // Over-allocation at root (60 + 50 = 110)
    expect(() =>
      distributeMilestoneWeights(roots, { T001: 60, T008: 50 }, 'STRICT', {
        throwOnStrictError: true
      })
    ).toThrow(ValidationError);

    // Under-allocation when all children manual (40 + 40 = 80)
    expect(() =>
      distributeMilestoneWeights(roots, { T001: 40, T008: 40 }, 'STRICT', {
        throwOnStrictError: true
      })
    ).toThrow(ValidationError);

    // Nested under-allocation under T001 (T001=40, T002=10, T005=10 => 20 != 40)
    expect(() =>
      distributeMilestoneWeights(
        roots,
        { T001: 40, T008: 60, T002: 10, T005: 10 },
        'STRICT',
        { throwOnStrictError: true }
      )
    ).toThrow(ValidationError);

    // Negative manual weightage rejected in all modes
    expect(() =>
      distributeMilestoneWeights(roots, { T001: -5 }, 'FLEXIBLE', {
        throwOnStrictError: false
      })
    ).toThrow(ValidationError);
  });

  it('implements Normalization Mode proportions, parent-level scaling, and rejects all-zero manual under positive parent', () => {
    const tasks = buildReferenceFixtureTasks();
    const { roots } = buildTaskHierarchy('P_FIXTURE', tasks);

    // Root normalization: 40 and 70 -> 36.3636% and 63.6363%
    const normRes = distributeMilestoneWeights(
      roots,
      { T001: 40, T008: 70 },
      'NORMALIZATION'
    );
    expect(normRes.weightsByTaskId.get('T001')?.manualWeightage).toBe(40);
    expect(normRes.weightsByTaskId.get('T001')?.effectiveWeightage).toBeCloseTo(
      (40 / 110) * 100,
      5
    );
    expect(normRes.weightsByTaskId.get('T008')?.effectiveWeightage).toBeCloseTo(
      (70 / 110) * 100,
      5
    );
    expect(normRes.weightsByTaskId.get('T001')?.allocationSource).toBe('NORMALIZED');

    // Confirmed business rule: all children manually assigned 0 under positive parent -> reject
    expect(() =>
      distributeMilestoneWeights(roots, { T001: 0, T008: 0 }, 'NORMALIZATION')
    ).toThrow(ValidationError);

    // Over-budget with unassigned children -> unassigned get 0, manual scaled to parent budget
    const overWithUnassigned = distributeMilestoneWeights(
      roots,
      { T001: 40, T008: 70, T002: 50 }, // T005 unassigned under T001 (36.36%)
      'NORMALIZATION'
    );
    expect(overWithUnassigned.weightsByTaskId.get('T002')?.effectiveWeightage).toBeCloseTo(
      overWithUnassigned.weightsByTaskId.get('T001')!.effectiveWeightage,
      4
    );
    expect(overWithUnassigned.weightsByTaskId.get('T005')?.effectiveWeightage).toBe(0);
  });

  it('implements Flexible Mode draft warnings without normalization or negative auto-weights', () => {
    const tasks = buildReferenceFixtureTasks();
    const project = makeProject({
      milestoneValidationMode: 'FLEXIBLE',
      milestoneWeights: { T001: 70, T008: 50 } // 120% draft over-allocation
    });

    const res = calculateMilestoneProjectProgress(
      project,
      tasks,
      monFriCalendar,
      '2026-12-15'
    );
    expect(res.response.milestoneConfigStatus).toBe('DRAFT');
    expect(res.response.isFinalizedReport).toBe(false);
    expect(res.response.validationWarnings?.some((w) => w.code === 'FLEXIBLE_OVER_ALLOCATION')).toBe(
      true
    );
    // Original values preserved without scaling
    expect(res.nodeMetricsMap.get('T001')?.effectiveMilestoneWeightage).toBe(70);
    expect(res.nodeMetricsMap.get('T008')?.effectiveMilestoneWeightage).toBe(50);
  });

  it('handles zero-weightage parents, zero-working-day leaves, and child dates outside baseline without NaN/Infinity', () => {
    const tasks = [
      makeTask({ taskId: 'P1', taskName: 'Zero Phase', taskType: 'PHASE' }),
      makeTask({ taskId: 'G1', taskName: 'Zero Group', taskType: 'TASK_GROUP', parentId: 'P1' }),
      makeTask({
        taskId: 'L1',
        taskName: 'Weekend Leaf',
        taskType: 'LEAF_TASK',
        parentId: 'G1',
        startDate: '2026-12-12',
        endDate: '2026-12-13', // weekend only -> 0 working days
        status: 'COMPLETED',
        activePercentage: 100
      }),
      makeTask({ taskId: 'P2', taskName: 'Full Phase', taskType: 'PHASE' }),
      makeTask({ taskId: 'G2', taskName: 'Full Group', taskType: 'TASK_GROUP', parentId: 'P2' }),
      makeTask({
        taskId: 'L2',
        taskName: 'Extended Leaf',
        taskType: 'LEAF_TASK',
        parentId: 'G2',
        startDate: '2026-11-20', // before project startDate 2026-12-01
        endDate: '2026-12-15',
        status: 'IN_PROGRESS',
        activePercentage: null // fallback 50%
      })
    ];

    const project = makeProject({
      milestoneValidationMode: 'STRICT',
      milestoneWeights: { P1: 0, P2: 100 }
    });

    const res = calculateMilestoneProjectProgress(
      project,
      tasks,
      monFriCalendar,
      '2026-12-15'
    );

    const zeroPhase = res.nodeMetricsMap.get('P1')!;
    expect(zeroPhase.effectiveMilestoneWeightage).toBe(0);
    expect(zeroPhase.plannedCompletion).toBeNull();
    expect(zeroPhase.actualCompletion).toBeNull();

    const weekendLeaf = res.nodeMetricsMap.get('L1')!;
    expect(weekendLeaf.workingDays?.totalPlannedWorkingDays).toBe(0);
    expect(weekendLeaf.plannedContribution).toBeNull();

    const extendedLeaf = res.nodeMetricsMap.get('L2')!;
    expect(extendedLeaf.dateWarnings?.length).toBe(1);
    expect(extendedLeaf.actualCompletion).toBe(50);
    expect(extendedLeaf.actualContribution).toBe(50);

    // Ensure no NaN or Infinity anywhere in serialized response
    const serialized = JSON.stringify(res.response);
    expect(serialized).not.toContain('NaN');
    expect(serialized).not.toContain('Infinity');
  });

  it('produces identical milestone results regardless of task array order from DB', () => {
    const tasks = buildReferenceFixtureTasks();
    const reversed = [...tasks].reverse();
    const project = makeProject({ milestoneWeights: { T001: 40, T008: 60 } });

    const r1 = calculateMilestoneProjectProgress(project, tasks, monFriCalendar, '2026-12-15');
    const r2 = calculateMilestoneProjectProgress(project, reversed, monFriCalendar, '2026-12-15');

    expect(r1.response.plannedProgress).toBe(r2.response.plannedProgress);
    expect(r1.response.actualProgress).toBe(r2.response.actualProgress);
    expect(r1.response.variance).toBe(r2.response.variance);
  });
});
