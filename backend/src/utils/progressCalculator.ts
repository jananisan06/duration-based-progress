import {
  env,
  STATUS_FALLBACK_PERCENTAGES,
  VALID_TASK_STATUSES
} from '../config/env';
import {
  ActualProgressSource,
  CalculationMethod,
  LeafWorkingDayInfo,
  MilestoneWarning,
  PhaseProgressSummary,
  ProjectCalendarRecord,
  ProjectProgressResponse,
  ProjectRecord,
  ScheduleIndicator,
  StatusDistribution,
  TaskProgressNode,
  TaskRecord,
  TaskStatus
} from '../types/domain';
import { ValidationError } from '../types/errors';
import { buildTaskHierarchy } from './hierarchy';
import { calculateMilestoneProjectProgress } from './milestoneEngine';
import {
  buildProjectPrefixIndex,
  calculateLeafPlannedProgress,
  computeProjectDateRange,
  createCalendarLookup
} from './workingDays';

export const CALCULATION_METHOD = 'DURATION_BASED_EQUAL_CHILD_MEAN';
export const ACTUAL_PROGRESS_NOTE =
  'Actual progress reflects the latest recorded value; historical actual snapshots are unavailable.';

/**
 * Rounds a number to 2 decimal places only at response serialization time.
 */
export function roundPercentage(value: number | null): number | null {
  if (value === null) return null;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Determines the schedule indicator from unrounded variance using the configured tolerance.
 */
export function determineScheduleIndicator(
  plannedProgress: number | null,
  actualProgress: number | null,
  tolerance: number = env.onTrackTolerance
): ScheduleIndicator {
  if (plannedProgress === null || actualProgress === null) {
    return 'NOT_APPLICABLE';
  }
  const variance = actualProgress - plannedProgress;
  if (Math.abs(variance) <= tolerance) {
    return 'ON_TRACK';
  }
  return variance > 0 ? 'AHEAD_OF_SCHEDULE' : 'BEHIND_SCHEDULE';
}

export interface LeafActualProgressResult {
  actualProgress: number;
  actualProgressSource: ActualProgressSource;
}

/**
 * Computes actual progress for a leaf task.
 * Explicit `activePercentage` (including 0) takes precedence over status fallback.
 * Invalid percentages or unknown statuses are explicitly rejected rather than silently replaced.
 */
export function calculateLeafActualProgress(
  activePercentage: number | null | undefined,
  status: TaskStatus,
  fallbackMap: Record<TaskStatus, number> = STATUS_FALLBACK_PERCENTAGES
): LeafActualProgressResult {
  if (!VALID_TASK_STATUSES.has(status)) {
    throw new ValidationError(`Unknown task status "${String(status)}".`);
  }

  if (activePercentage !== null && activePercentage !== undefined) {
    if (typeof activePercentage !== 'number' || !Number.isFinite(activePercentage)) {
      throw new ValidationError(
        `Invalid activePercentage "${String(activePercentage)}": must be a finite number.`
      );
    }
    if (activePercentage < 0 || activePercentage > 100) {
      throw new ValidationError(
        `Invalid activePercentage "${activePercentage}": must be between 0 and 100.`
      );
    }
    return {
      actualProgress: activePercentage,
      actualProgressSource: 'EXPLICIT'
    };
  }

  return {
    actualProgress: fallbackMap[status],
    actualProgressSource: 'STATUS_FALLBACK'
  };
}

interface InternalMetrics {
  startDate: string | null;
  endDate: string | null;
  plannedProgress: number | null;
  actualProgress: number | null;
  variance: number | null;
  scheduleIndicator: ScheduleIndicator;
  actualProgressSource: ActualProgressSource;
  workingDays?: LeafWorkingDayInfo;
  dateWarnings?: string[];
}

function computeArithmeticMean(values: Array<number | null>): number | null {
  let sum = 0;
  let count = 0;
  for (const val of values) {
    if (val !== null && Number.isFinite(val)) {
      sum += val;
      count++;
    }
  }
  return count > 0 ? sum / count : null;
}

export interface ProjectCalculationOptions {
  method?: CalculationMethod;
  includeHierarchy?: boolean;
  onTrackTolerance?: number;
  statusFallbackMap?: Record<TaskStatus, number>;
  throwOnStrictError?: boolean;
}

/**
 * Unified project progress dispatcher supporting Duration-Based (default)
 * and Milestone-Based calculation methods on the same hierarchy and calendar.
 */
export function calculateProjectProgress(
  project: ProjectRecord,
  tasks: ReadonlyArray<TaskRecord>,
  calendar: ProjectCalendarRecord | null,
  asOfDate: string,
  options: ProjectCalculationOptions = {}
): {
  response: ProjectProgressResponse;
  nodeMetricsMap: Map<string, TaskProgressNode>;
} {
  const effectiveMethod: CalculationMethod =
    options.method ?? project.defaultCalculationMethod ?? 'duration';

  if (effectiveMethod === 'milestone') {
    return calculateMilestoneProjectProgress(project, tasks, calendar, asOfDate, {
      includeHierarchy: options.includeHierarchy,
      onTrackTolerance: options.onTrackTolerance,
      statusFallbackMap: options.statusFallbackMap,
      throwOnStrictError: options.throwOnStrictError
    });
  }

  const {
    includeHierarchy = true,
    onTrackTolerance = env.onTrackTolerance,
    statusFallbackMap = STATUS_FALLBACK_PERCENTAGES
  } = options;

  const { roots, postOrderNodes } = buildTaskHierarchy(project.projectId, tasks);
  const activeTasks = postOrderNodes.map((n) => n.task);
  const computedRange = computeProjectDateRange(activeTasks);
  const projectDateRange = {
    startDate: computedRange.startDate ?? project.startDate ?? null,
    endDate: computedRange.endDate ?? project.endDate ?? null
  };
  const dateWarningsList: MilestoneWarning[] = [];

  const lookup = createCalendarLookup(calendar);
  const leafTasks = activeTasks.filter((t) => t.taskType === 'LEAF_TASK');
  const prefixIndex = buildProjectPrefixIndex(leafTasks, asOfDate, lookup);

  const rawMetrics = new Map<string, InternalMetrics>();

  let totalTaskCount = 0;
  let leafTaskCount = 0;
  let completedLeafTaskCount = 0;
  let behindScheduleLeafTaskCount = 0;
  let latestUpdatedAtMs = project.updatedAt.getTime();

  const statusDistribution: StatusDistribution = {
    NOT_STARTED: 0,
    OPEN: 0,
    IN_PROGRESS: 0,
    COMPLETED: 0,
    CLOSED: 0
  };

  // Post-order DFS traversal guarantees all children are computed before their parent
  for (const node of postOrderNodes) {
    const task = node.task;
    totalTaskCount++;

    const taskUpdatedMs = task.updatedAt.getTime();
    if (taskUpdatedMs > latestUpdatedAtMs) {
      latestUpdatedAtMs = taskUpdatedMs;
    }

    if (task.taskType === 'LEAF_TASK') {
      leafTaskCount++;
      const plannedResult = calculateLeafPlannedProgress(
        task.startDate,
        task.endDate,
        asOfDate,
        lookup,
        prefixIndex
      );
      const actualResult = calculateLeafActualProgress(
        task.activePercentage,
        task.status,
        statusFallbackMap
      );

      if (VALID_TASK_STATUSES.has(task.status)) {
        statusDistribution[task.status]++;
      }

      const variance =
        plannedResult.plannedProgress !== null
          ? actualResult.actualProgress - plannedResult.plannedProgress
          : null;
      const scheduleIndicator = determineScheduleIndicator(
        plannedResult.plannedProgress,
        actualResult.actualProgress,
        onTrackTolerance
      );

      if (
        task.status === 'COMPLETED' ||
        task.status === 'CLOSED' ||
        actualResult.actualProgress === 100
      ) {
        completedLeafTaskCount++;
      }
      if (scheduleIndicator === 'BEHIND_SCHEDULE') {
        behindScheduleLeafTaskCount++;
      }

      const dateWarnings: string[] = [];
      if (
        project.startDate &&
        project.endDate &&
        plannedResult.workingDays.isValidRange &&
        task.startDate &&
        task.endDate &&
        (task.startDate < project.startDate || task.endDate > project.endDate)
      ) {
        const msg = `Task "${task.taskName}" (${task.startDate}..${task.endDate}) falls outside project baseline range (${project.startDate}..${project.endDate}).`;
        dateWarnings.push(msg);
        dateWarningsList.push({
          code: 'CHILD_OUTSIDE_PROJECT_DATES',
          taskId: task.taskId,
          parentId: task.parentId,
          message: msg,
          severity: 'warning'
        });
      }

      rawMetrics.set(task.taskId, {
        startDate: task.startDate,
        endDate: task.endDate,
        plannedProgress: plannedResult.plannedProgress,
        actualProgress: actualResult.actualProgress,
        variance,
        scheduleIndicator,
        actualProgressSource: actualResult.actualProgressSource,
        workingDays: plannedResult.workingDays,
        ...(dateWarnings.length > 0 ? { dateWarnings } : {})
      });
    } else {
      if (node.children.length === 0) {
        rawMetrics.set(task.taskId, {
          startDate: null,
          endDate: null,
          plannedProgress: null,
          actualProgress: null,
          variance: null,
          scheduleIndicator: 'NOT_APPLICABLE',
          actualProgressSource: 'UNAVAILABLE'
        });
        continue;
      }

      const childPlanned: Array<number | null> = [];
      const childActual: Array<number | null> = [];
      const childDateRanges: Array<{
        startDate: string | null;
        endDate: string | null;
      }> = [];

      for (const child of node.children) {
        const childMetric = rawMetrics.get(child.task.taskId)!;
        childPlanned.push(childMetric.plannedProgress);
        childActual.push(childMetric.actualProgress);
        if (childMetric.workingDays?.isValidRange) {
          childDateRanges.push({
            startDate: childMetric.startDate,
            endDate: childMetric.endDate
          });
        }
      }

      // Roll up the earliest child start and latest child end.
      const parentDateRange = computeProjectDateRange(childDateRanges);
      const parentDuration = calculateLeafPlannedProgress(
        parentDateRange.startDate,
        parentDateRange.endDate,
        asOfDate,
        lookup,
        prefixIndex
      );

      // Preserve the existing equal-child progress aggregation.
      const plannedMean = computeArithmeticMean(childPlanned);
      const actualMean = computeArithmeticMean(childActual);
      const variance =
        plannedMean !== null && actualMean !== null ? actualMean - plannedMean : null;
      const scheduleIndicator = determineScheduleIndicator(
        plannedMean,
        actualMean,
        onTrackTolerance
      );

      rawMetrics.set(task.taskId, {
        startDate: parentDateRange.startDate,
        endDate: parentDateRange.endDate,
        plannedProgress: plannedMean,
        actualProgress: actualMean,
        variance,
        scheduleIndicator,
        actualProgressSource: actualMean !== null ? 'AGGREGATED' : 'UNAVAILABLE',
        ...(parentDuration.workingDays.isValidRange
          ? { workingDays: parentDuration.workingDays }
          : {})
      });
    }
  }

  // Overall project aggregation = arithmetic mean of root-level tasks (Phases)
  const rootPlanned = computeArithmeticMean(
    roots.map((r) => rawMetrics.get(r.task.taskId)?.plannedProgress ?? null)
  );
  const rootActual = computeArithmeticMean(
    roots.map((r) => rawMetrics.get(r.task.taskId)?.actualProgress ?? null)
  );
  const rootVariance =
    rootPlanned !== null && rootActual !== null ? rootActual - rootPlanned : null;
  const rootIndicator = determineScheduleIndicator(rootPlanned, rootActual, onTrackTolerance);

  // Build rounded TaskProgressNode DTO tree iteratively using postOrderNodes (children before parents)
  const nodeMetricsMap = new Map<string, TaskProgressNode>();

  for (const hNode of postOrderNodes) {
    const metric = rawMetrics.get(hNode.task.taskId)!;
    const serializedChildren = hNode.children.map((c) => nodeMetricsMap.get(c.task.taskId)!);

    const dto: TaskProgressNode = {
      taskId: hNode.task.taskId,
      projectId: hNode.task.projectId,
      parentId: hNode.task.parentId,
      taskName: hNode.task.taskName,
      taskType: hNode.task.taskType,
      startDate: metric.startDate,
      endDate: metric.endDate,
      status: hNode.task.status,
      activePercentage: hNode.task.activePercentage,
      plannedProgress: roundPercentage(metric.plannedProgress),
      actualProgress: roundPercentage(metric.actualProgress),
      variance: roundPercentage(metric.variance),
      scheduleIndicator: metric.scheduleIndicator,
      actualProgressSource: metric.actualProgressSource,
      ...(metric.workingDays ? { workingDays: metric.workingDays } : {}),
      ...(metric.dateWarnings && metric.dateWarnings.length > 0
        ? { dateWarnings: metric.dateWarnings }
        : {}),
      updatedAt: hNode.task.updatedAt.toISOString(),
      children: serializedChildren
    };

    nodeMetricsMap.set(dto.taskId, dto);
  }

  const serializedTree = roots.map((r) => nodeMetricsMap.get(r.task.taskId)!);

  // Build phase summary from root-level nodes
  const phaseSummary: PhaseProgressSummary[] = serializedTree.map((phaseNode) => {
    const leafStats = countSubtreeLeaves(phaseNode);
    return {
      taskId: phaseNode.taskId,
      taskName: phaseNode.taskName,
      plannedProgress: phaseNode.plannedProgress,
      actualProgress: phaseNode.actualProgress,
      variance: phaseNode.variance,
      scheduleIndicator: phaseNode.scheduleIndicator,
      leafTaskCount: leafStats.total,
      completedLeafTaskCount: leafStats.completed,
      behindScheduleLeafTaskCount: leafStats.behind
    };
  });

  const response: ProjectProgressResponse = {
    success: true,
    projectId: project.projectId,
    projectName: project.projectName,
    description: project.description,
    timezone: project.timezone,
    projectDateRange,
    asOfDate,
    plannedProgress: roundPercentage(rootPlanned),
    actualProgress: roundPercentage(rootActual),
    variance: roundPercentage(rootVariance),
    scheduleIndicator: rootIndicator,
    totalTaskCount,
    leafTaskCount,
    completedLeafTaskCount,
    behindScheduleLeafTaskCount,
    calculationMethod: CALCULATION_METHOD,
    calculationMethodType: 'duration',
    milestoneValidationMode: project.milestoneValidationMode ?? 'STRICT',
    milestoneConfigStatus: project.milestoneConfigStatus ?? 'UNCONFIGURED',
    milestoneConfigVersion: project.milestoneConfigVersion ?? 1,
    isFinalizedReport: true,
    validationWarnings: dateWarningsList,
    actualProgressNote: ACTUAL_PROGRESS_NOTE,
    actualProgressDataTimestamp: new Date(latestUpdatedAtMs).toISOString(),
    phaseSummary,
    statusDistribution,
    tasks: includeHierarchy ? serializedTree : []
  };

  return { response, nodeMetricsMap };
}

function countSubtreeLeaves(root: TaskProgressNode): {
  total: number;
  completed: number;
  behind: number;
} {
  let total = 0;
  let completed = 0;
  let behind = 0;
  const stack: TaskProgressNode[] = [root];

  while (stack.length > 0) {
    const current = stack.pop()!;
    if (current.taskType === 'LEAF_TASK') {
      total++;
      if (
        current.status === 'COMPLETED' ||
        current.status === 'CLOSED' ||
        current.actualProgress === 100
      ) {
        completed++;
      }
      if (current.scheduleIndicator === 'BEHIND_SCHEDULE') {
        behind++;
      }
    } else {
      for (const child of current.children) {
        stack.push(child);
      }
    }
  }

  return { total, completed, behind };
}
