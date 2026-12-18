import { performance } from 'perf_hooks';
import { ProjectCalendarRecord, ProjectRecord, TaskRecord } from '../src/types/domain';
import { buildTaskHierarchy } from '../src/utils/hierarchy';
import { calculateMilestoneProjectProgress } from '../src/utils/milestoneEngine';
import { calculateProjectProgress } from '../src/utils/progressCalculator';

function generateSyntheticHierarchy(targetTaskCount: number): {
  project: ProjectRecord;
  tasks: TaskRecord[];
  calendar: ProjectCalendarRecord;
} {
  const now = new Date('2026-12-15T00:00:00.000Z');
  const project: ProjectRecord = {
    projectId: `BENCH_${targetTaskCount}`,
    projectName: `Synthetic Benchmark (${targetTaskCount} tasks)`,
    description: 'Synthetic 3-level hierarchy for performance benchmarking',
    timezone: 'UTC',
    defaultCalculationMethod: 'duration',
    milestoneValidationMode: 'STRICT',
    milestoneConfigStatus: 'FINALIZED',
    milestoneConfigVersion: 1,
    milestoneWeights: {},
    createdAt: now,
    updatedAt: now
  };

  const calendar: ProjectCalendarRecord = {
    projectId: project.projectId,
    workingDaysOfWeek: [1, 2, 3, 4, 5],
    holidays: ['2026-12-25', '2027-01-01'],
    timezone: 'UTC',
    updatedAt: now
  };

  const tasks: TaskRecord[] = [];
  const phaseCount = Math.max(2, Math.min(10, Math.floor(Math.sqrt(targetTaskCount) / 2)));
  let idCounter = 1;

  for (let p = 0; p < phaseCount && tasks.length < targetTaskCount; p++) {
    const phaseId = `T_${idCounter++}`;
    tasks.push({
      taskId: phaseId,
      projectId: project.projectId,
      parentId: null,
      taskName: `Phase ${p + 1}`,
      taskType: 'PHASE',
      startDate: null,
      endDate: null,
      status: 'IN_PROGRESS',
      activePercentage: null,
      manualMilestonePercentage: null,
      isDeleted: false,
      createdAt: now,
      updatedAt: now
    });

    const groupsPerPhase = Math.max(2, Math.floor((targetTaskCount - phaseCount) / (phaseCount * 10)));
    for (let g = 0; g < groupsPerPhase && tasks.length < targetTaskCount; g++) {
      const groupId = `T_${idCounter++}`;
      tasks.push({
        taskId: groupId,
        projectId: project.projectId,
        parentId: phaseId,
        taskName: `Task Group ${p + 1}.${g + 1}`,
        taskType: 'TASK_GROUP',
        startDate: null,
        endDate: null,
        status: 'IN_PROGRESS',
        activePercentage: null,
        manualMilestonePercentage: null,
        isDeleted: false,
        createdAt: now,
        updatedAt: now
      });
    }
  }

  const groupIds = tasks.filter((t) => t.taskType === 'TASK_GROUP').map((t) => t.taskId);
  let leafIdx = 0;
  while (tasks.length < targetTaskCount) {
    const parentId = groupIds[leafIdx % groupIds.length];
    const leafId = `T_${idCounter++}`;
    const offsetDay = (leafIdx % 20) + 1;
    const startDayStr = String(offsetDay).padStart(2, '0');
    const endDayStr = String(Math.min(28, offsetDay + 7)).padStart(2, '0');
    tasks.push({
      taskId: leafId,
      projectId: project.projectId,
      parentId,
      taskName: `Leaf Task ${leafIdx + 1}`,
      taskType: 'LEAF_TASK',
      startDate: `2026-12-${startDayStr}`,
      endDate: `2026-12-${endDayStr}`,
      status: leafIdx % 3 === 0 ? 'COMPLETED' : 'IN_PROGRESS',
      activePercentage: leafIdx % 3 === 0 ? 100 : (leafIdx * 7) % 100,
      manualMilestonePercentage: null,
      isDeleted: false,
      createdAt: now,
      updatedAt: now
    });
    leafIdx++;
  }

  return { project, tasks, calendar };
}

function runBenchmark(size: number): void {
  const { project, tasks, calendar } = generateSyntheticHierarchy(size);

  const t0 = performance.now();
  buildTaskHierarchy(project.projectId, tasks);
  const t1 = performance.now();

  const durStart = performance.now();
  const durRes = calculateProjectProgress(project, tasks, calendar, '2026-12-15', {
    method: 'duration'
  });
  const durEnd = performance.now();

  const msStart = performance.now();
  const msRes = calculateMilestoneProjectProgress(project, tasks, calendar, '2026-12-15');
  const msEnd = performance.now();

  console.log(
    JSON.stringify({
      taskCount: durRes.response.totalTaskCount,
      leafCount: durRes.response.leafTaskCount,
      hierarchyConstructionMs: Number((t1 - t0).toFixed(3)),
      durationTotalMs: Number((durEnd - durStart).toFixed(3)),
      milestoneTotalMs: Number((msEnd - msStart).toFixed(3)),
      durationPlanned: durRes.response.plannedProgress,
      milestonePlanned: msRes.response.plannedProgress,
      milestoneActual: msRes.response.actualProgress
    })
  );
}

console.log('Running pure backend calculation benchmarks (Duration + Milestone):');
for (const size of [100, 1000, 10000]) {
  runBenchmark(size);
}
