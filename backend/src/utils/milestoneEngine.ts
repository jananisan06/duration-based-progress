import { env, STATUS_FALLBACK_PERCENTAGES, VALID_TASK_STATUSES } from '../config/env';
import {
  ActualProgressSource,
  AllocationSource,
  LeafWorkingDayInfo,
  MilestoneConfigStatus,
  MilestoneNodePreview,
  MilestoneValidationMode,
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
import { HierarchyNode, buildTaskHierarchy } from './hierarchy';
import {
  buildProjectPrefixIndex,
  calculateLeafPlannedProgress,
  computeProjectDateRange,
  createCalendarLookup
} from './workingDays';

export const MILESTONE_CALCULATION_METHOD = 'MILESTONE_WEIGHTED_CONTRIBUTION';
export const WEIGHT_EPSILON = 1e-6;

export interface WeightDistributionNode {
  taskId: string;
  parentId: string | null;
  manualWeightage: number | null;
  effectiveWeightage: number;
  allocationSource: AllocationSource;
}

export interface WeightDistributionResult {
  weightsByTaskId: Map<string, WeightDistributionNode>;
  isValidFinalized: boolean;
  configStatus: MilestoneConfigStatus;
  warnings: MilestoneWarning[];
  previewTree: MilestoneNodePreview[];
}

/**
 * Validates and distributes milestone weightages top-down across the hierarchy
 * in O(N) time, supporting STRICT, NORMALIZATION, and FLEXIBLE modes.
 */
export function distributeMilestoneWeights(
  roots: ReadonlyArray<HierarchyNode>,
  manualWeights: Record<string, number | null>,
  mode: MilestoneValidationMode,
  options: { throwOnStrictError?: boolean } = {}
): WeightDistributionResult {
  const { throwOnStrictError = false } = options;
  const weightsByTaskId = new Map<string, WeightDistributionNode>();
  const warnings: MilestoneWarning[] = [];
  let isValidFinalized = true;

  if (roots.length === 0) {
    return {
      weightsByTaskId,
      isValidFinalized: false,
      configStatus: 'UNCONFIGURED',
      warnings: [
        {
          code: 'EMPTY_PROJECT',
          message: 'Project has no active tasks to allocate milestone weightages.',
          severity: 'warning'
        }
      ],
      previewTree: []
    };
  }

  const queue: Array<{
    parentId: string | null;
    parentName: string;
    parentWeight: number;
    children: ReadonlyArray<HierarchyNode>;
  }> = [
    {
      parentId: null,
      parentName: 'Project Root',
      parentWeight: 100,
      children: roots
    }
  ];

  while (queue.length > 0) {
    const { parentId, parentName, parentWeight, children } = queue.shift()!;

    if (children.length === 0) {
      continue;
    }

    const parsedManuals: Array<{ node: HierarchyNode; manual: number | null }> = [];
    let manualSum = 0;
    let assignedCount = 0;
    const unassigned: HierarchyNode[] = [];

    for (const child of children) {
      const raw = Object.prototype.hasOwnProperty.call(manualWeights, child.task.taskId)
        ? manualWeights[child.task.taskId]
        : child.task.manualMilestonePercentage ?? null;

      if (raw !== null && raw !== undefined) {
        if (typeof raw !== 'number' || !Number.isFinite(raw)) {
          throw new ValidationError(
            `Invalid milestone weightage for "${child.task.taskName}" (${child.task.taskId}): must be a finite number.`
          );
        }
        if (raw < 0 || raw > 100) {
          throw new ValidationError(
            `Invalid milestone weightage (${raw}%) for "${child.task.taskName}" (${child.task.taskId}): must be between 0 and 100.`
          );
        }
        manualSum += raw;
        assignedCount++;
        parsedManuals.push({ node: child, manual: raw });
      } else {
        unassigned.push(child);
        parsedManuals.push({ node: child, manual: null });
      }
    }

    const recordErrorOrWarn = (warning: MilestoneWarning): void => {
      warnings.push(warning);
      if (warning.severity === 'error') {
        isValidFinalized = false;
      }
    };

    const assignedEffective = new Map<
      string,
      { effective: number; source: AllocationSource; manual: number | null }
    >();

    if (mode === 'STRICT') {
      if (manualSum > parentWeight + WEIGHT_EPSILON) {
        const msg = `Over-allocation under "${parentName}": manual child weightages total ${roundTo(manualSum)}%, which exceeds parent weightage ${roundTo(parentWeight)}%.`;
        if (throwOnStrictError) {
          throw new ValidationError(msg, { parentId, manualSum, parentWeight });
        }
        isValidFinalized = false;
        recordErrorOrWarn({
          code: 'OVER_ALLOCATION',
          parentId,
          message: msg,
          severity: 'error'
        });
        for (const item of parsedManuals) {
          assignedEffective.set(item.node.task.taskId, {
            effective: item.manual ?? 0,
            source: item.manual !== null ? 'MANUAL' : 'AUTOMATIC',
            manual: item.manual
          });
        }
      } else if (unassigned.length > 0) {
        const remaining = Math.max(0, parentWeight - manualSum);
        const autoEach = remaining / unassigned.length;
        for (const item of parsedManuals) {
          assignedEffective.set(item.node.task.taskId, {
            effective: item.manual !== null ? item.manual : autoEach,
            source: item.manual !== null ? 'MANUAL' : 'AUTOMATIC',
            manual: item.manual
          });
        }
      } else if (Math.abs(manualSum - parentWeight) > WEIGHT_EPSILON) {
        const msg = `Allocation mismatch under "${parentName}": all ${children.length} children are manually assigned totaling ${roundTo(manualSum)}%, expected ${roundTo(parentWeight)}%.`;
        if (throwOnStrictError) {
          throw new ValidationError(msg, { parentId, manualSum, parentWeight });
        }
        isValidFinalized = false;
        recordErrorOrWarn({
          code: 'ALLOCATION_MISMATCH',
          parentId,
          message: msg,
          severity: 'error'
        });
        for (const item of parsedManuals) {
          assignedEffective.set(item.node.task.taskId, {
            effective: item.manual ?? 0,
            source: 'MANUAL',
            manual: item.manual
          });
        }
      } else {
        for (const item of parsedManuals) {
          assignedEffective.set(item.node.task.taskId, {
            effective: item.manual ?? 0,
            source: 'MANUAL',
            manual: item.manual
          });
        }
      }
    } else if (mode === 'NORMALIZATION') {
      if (parentWeight <= WEIGHT_EPSILON) {
        // Zero-weightage parent: reject positive manual child weightages; allow 0/null safely without /0
        if (manualSum > WEIGHT_EPSILON) {
          throw new ValidationError(
            `Cannot normalize positive child weightages (${roundTo(manualSum)}%) under zero-weightage parent "${parentName}".`
          );
        }
        for (const item of parsedManuals) {
          assignedEffective.set(item.node.task.taskId, {
            effective: 0,
            source: item.manual !== null ? 'MANUAL' : 'AUTOMATIC',
            manual: item.manual
          });
        }
      } else if (unassigned.length > 0 && manualSum <= parentWeight + WEIGHT_EPSILON) {
        // Manual allocations fit within parent budget -> distribute remainder equally to unassigned children
        const remaining = Math.max(0, parentWeight - manualSum);
        const autoEach = remaining / unassigned.length;
        for (const item of parsedManuals) {
          assignedEffective.set(item.node.task.taskId, {
            effective: item.manual !== null ? item.manual : autoEach,
            source: item.manual !== null ? 'MANUAL' : 'AUTOMATIC',
            manual: item.manual
          });
        }
      } else if (unassigned.length === 0 && manualSum <= WEIGHT_EPSILON) {
        // Confirmed business rule: all children manually assigned zero under a positive parent -> reject
        throw new ValidationError(
          `Cannot normalize "${parentName}": all ${children.length} children are manually assigned 0% while parent effective weightage is ${roundTo(parentWeight)}%.`,
          { parentId, parentWeight }
        );
      } else if (
        unassigned.length === 0 &&
        Math.abs(manualSum - parentWeight) <= WEIGHT_EPSILON
      ) {
        for (const item of parsedManuals) {
          assignedEffective.set(item.node.task.taskId, {
            effective: item.manual ?? 0,
            source: 'MANUAL',
            manual: item.manual
          });
        }
      } else {
        // Proportional normalization across assigned children; unassigned (when over-budget) receive 0%
        if (unassigned.length > 0) {
          warnings.push({
            code: 'OVER_BUDGET_UNASSIGNED_ZEROED',
            parentId,
            message: `Manual allocations under "${parentName}" (${roundTo(manualSum)}%) exceed ${roundTo(parentWeight)}%; unassigned children received 0% and manual values were normalized.`,
            severity: 'warning'
          });
        } else {
          warnings.push({
            code: 'ALLOCATION_NORMALIZED',
            parentId,
            message: `Manual allocations under "${parentName}" totaled ${roundTo(manualSum)}% and were proportionally normalized to ${roundTo(parentWeight)}%.`,
            severity: 'warning'
          });
        }

        for (const item of parsedManuals) {
          if (item.manual !== null) {
            const normalized = (item.manual / manualSum) * parentWeight;
            assignedEffective.set(item.node.task.taskId, {
              effective: normalized,
              source: 'NORMALIZED',
              manual: item.manual
            });
          } else {
            assignedEffective.set(item.node.task.taskId, {
              effective: 0,
              source: 'AUTOMATIC',
              manual: null
            });
          }
        }
      }
    } else {
      // FLEXIBLE mode: never normalize, never produce negative auto weights; mark DRAFT on mismatch
      const remaining = Math.max(0, parentWeight - manualSum);
      const autoEach = unassigned.length > 0 ? remaining / unassigned.length : 0;

      for (const item of parsedManuals) {
        assignedEffective.set(item.node.task.taskId, {
          effective: item.manual !== null ? item.manual : autoEach,
          source: item.manual !== null ? 'MANUAL' : 'AUTOMATIC',
          manual: item.manual
        });
      }

      if (manualSum > parentWeight + WEIGHT_EPSILON) {
        isValidFinalized = false;
        warnings.push({
          code: 'FLEXIBLE_OVER_ALLOCATION',
          parentId,
          message: `Draft warning under "${parentName}": manual child weightages total ${roundTo(manualSum)}% (exceeds ${roundTo(parentWeight)}%).`,
          severity: 'warning'
        });
      } else if (
        unassigned.length === 0 &&
        Math.abs(manualSum - parentWeight) > WEIGHT_EPSILON
      ) {
        isValidFinalized = false;
        warnings.push({
          code: 'FLEXIBLE_ALLOCATION_MISMATCH',
          parentId,
          message: `Draft warning under "${parentName}": child weightages total ${roundTo(manualSum)}% instead of ${roundTo(parentWeight)}%.`,
          severity: 'warning'
        });
      }
    }

    for (const child of children) {
      const assigned = assignedEffective.get(child.task.taskId)!;
      weightsByTaskId.set(child.task.taskId, {
        taskId: child.task.taskId,
        parentId: child.task.parentId,
        manualWeightage: assigned.manual,
        effectiveWeightage: assigned.effective,
        allocationSource: assigned.source
      });

      if (child.children.length > 0) {
        queue.push({
          parentId: child.task.taskId,
          parentName: child.task.taskName,
          parentWeight: assigned.effective,
          children: child.children
        });
      } else if (
        child.task.taskType !== 'LEAF_TASK' &&
        assigned.effective > WEIGHT_EPSILON
      ) {
        isValidFinalized = false;
        warnings.push({
          code: 'EMPTY_PARENT_GROUP',
          taskId: child.task.taskId,
          parentId: child.task.parentId,
          message: `Parent "${child.task.taskName}" (${child.task.taskId}) has ${roundTo(assigned.effective)}% effective weightage but no leaf tasks.`,
          severity: 'warning'
        });
      }
    }
  }

  // Build rounded preview tree iteratively
  const previewTree = buildMilestonePreviewTree(roots, weightsByTaskId);
  const hasAnyManual = Array.from(weightsByTaskId.values()).some(
    (w) => w.manualWeightage !== null
  );
  const configStatus: MilestoneConfigStatus = isValidFinalized
    ? hasAnyManual
      ? 'FINALIZED'
      : projectHasAutoStatus(roots)
    : 'DRAFT';

  return {
    weightsByTaskId,
    isValidFinalized,
    configStatus,
    warnings,
    previewTree
  };
}

function projectHasAutoStatus(roots: ReadonlyArray<HierarchyNode>): MilestoneConfigStatus {
  return roots.length > 0 ? 'FINALIZED' : 'UNCONFIGURED';
}

function buildMilestonePreviewTree(
  roots: ReadonlyArray<HierarchyNode>,
  weightsByTaskId: Map<string, WeightDistributionNode>
): MilestoneNodePreview[] {
  const buildIterative = (root: HierarchyNode): MilestoneNodePreview => {
    const stack: Array<{ hNode: HierarchyNode; visited: boolean }> = [
      { hNode: root, visited: false }
    ];
    const built = new Map<string, MilestoneNodePreview>();

    while (stack.length > 0) {
      const current = stack.pop()!;
      const id = current.hNode.task.taskId;
      if (current.visited) {
        const w = weightsByTaskId.get(id)!;
        built.set(id, {
          taskId: id,
          parentId: current.hNode.task.parentId,
          taskName: current.hNode.task.taskName,
          taskType: current.hNode.task.taskType,
          manualWeightage: w.manualWeightage,
          effectiveWeightage: roundTo(w.effectiveWeightage) ?? 0,
          allocationSource: w.allocationSource,
          children: current.hNode.children.map((c) => built.get(c.task.taskId)!)
        });
      } else {
        stack.push({ hNode: current.hNode, visited: true });
        for (let i = current.hNode.children.length - 1; i >= 0; i--) {
          stack.push({ hNode: current.hNode.children[i], visited: false });
        }
      }
    }

    return built.get(root.task.taskId)!;
  };

  return roots.map(buildIterative);
}

function roundTo(val: number | null): number | null {
  if (val === null) return null;
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

function roundTo4(val: number | null): number | null {
  if (val === null) return null;
  return Math.round((val + Number.EPSILON) * 10000) / 10000;
}

interface InternalMilestoneMetrics {
  startDate: string | null;
  endDate: string | null;
  manualWeightage: number | null;
  effectiveWeightage: number;
  allocationSource: AllocationSource;
  plannedCompletion: number | null;
  actualCompletion: number | null;
  plannedContribution: number | null;
  actualContribution: number | null;
  contributionVariance: number | null;
  completionVariance: number | null;
  scheduleIndicator: ScheduleIndicator;
  actualProgressSource: ActualProgressSource;
  workingDays?: LeafWorkingDayInfo;
  dateWarnings: string[];
}

export interface MilestoneCalculationOptions {
  includeHierarchy?: boolean;
  onTrackTolerance?: number;
  statusFallbackMap?: Record<TaskStatus, number>;
  throwOnStrictError?: boolean;
}

/**
 * Full Milestone-Based Project Progress Engine:
 * 1. Map-based hierarchy build + integrity validation (reused)
 * 2. Top-down weightage distribution (Strict / Normalization / Flexible)
 * 3. Prefix-sum working-day calculation (reused)
 * 4. Iterative post-order DFS contribution sum rollup
 * 5. Final-stage rounding & transparent completion vs contribution separation
 */
export function calculateMilestoneProjectProgress(
  project: ProjectRecord,
  tasks: ReadonlyArray<TaskRecord>,
  calendar: ProjectCalendarRecord | null,
  asOfDate: string,
  options: MilestoneCalculationOptions = {}
): {
  response: ProjectProgressResponse;
  nodeMetricsMap: Map<string, TaskProgressNode>;
} {
  const {
    includeHierarchy = true,
    onTrackTolerance = env.onTrackTolerance,
    statusFallbackMap = STATUS_FALLBACK_PERCENTAGES,
    throwOnStrictError = false
  } = options;

  const { roots, postOrderNodes } = buildTaskHierarchy(project.projectId, tasks);
  const activeTasks = postOrderNodes.map((n) => n.task);
  const computedDateRange = computeProjectDateRange(activeTasks);
  const projectDateRange = {
    startDate: project.startDate ?? computedDateRange.startDate,
    endDate: project.endDate ?? computedDateRange.endDate
  };

  const validationMode: MilestoneValidationMode =
    project.milestoneValidationMode ?? 'STRICT';
  const weightsMap: Record<string, number | null> = {
    ...(project.milestoneWeights ?? {})
  };

  const distribution = distributeMilestoneWeights(roots, weightsMap, validationMode, {
    throwOnStrictError
  });

  const lookup = createCalendarLookup(calendar);
  const leafTasks = activeTasks.filter((t) => t.taskType === 'LEAF_TASK');
  const prefixIndex = buildProjectPrefixIndex(leafTasks, asOfDate, lookup);

  const rawMetrics = new Map<string, InternalMilestoneMetrics>();
  const allWarnings: MilestoneWarning[] = [...distribution.warnings];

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

  for (const node of postOrderNodes) {
    const task = node.task;
    totalTaskCount++;
    const taskUpdatedMs = task.updatedAt.getTime();
    if (taskUpdatedMs > latestUpdatedAtMs) {
      latestUpdatedAtMs = taskUpdatedMs;
    }

    const weightInfo = distribution.weightsByTaskId.get(task.taskId)!;

    if (task.taskType === 'LEAF_TASK') {
      leafTaskCount++;
      const plannedResult = calculateLeafPlannedProgress(
        task.startDate,
        task.endDate,
        asOfDate,
        lookup,
        prefixIndex
      );

      // Actual completion (0..100)
      if (!VALID_TASK_STATUSES.has(task.status)) {
        throw new ValidationError(`Unknown task status "${String(task.status)}".`);
      }
      statusDistribution[task.status]++;

      let actualCompletion: number;
      let actualProgressSource: ActualProgressSource;
      if (task.activePercentage !== null && task.activePercentage !== undefined) {
        if (
          typeof task.activePercentage !== 'number' ||
          !Number.isFinite(task.activePercentage) ||
          task.activePercentage < 0 ||
          task.activePercentage > 100
        ) {
          throw new ValidationError(
            `Invalid activePercentage "${String(task.activePercentage)}": must be between 0 and 100.`
          );
        }
        actualCompletion = task.activePercentage;
        actualProgressSource = 'EXPLICIT';
      } else {
        actualCompletion = statusFallbackMap[task.status];
        actualProgressSource = 'STATUS_FALLBACK';
      }

      const plannedCompletion = plannedResult.plannedProgress;
      const effW = weightInfo.effectiveWeightage;

      const plannedContribution =
        plannedCompletion !== null ? (plannedCompletion / 100) * effW : null;
      const actualContribution = (actualCompletion / 100) * effW;
      const contributionVariance =
        plannedContribution !== null ? actualContribution - plannedContribution : null;
      const completionVariance =
        plannedCompletion !== null ? actualCompletion - plannedCompletion : null;

      // Schedule indicator uses contribution variance when weight > 0, or completion when weight == 0
      const indicatorMetricPlanned =
        effW > WEIGHT_EPSILON ? plannedContribution : plannedCompletion;
      const indicatorMetricActual =
        effW > WEIGHT_EPSILON ? actualContribution : actualCompletion;
      const scheduleIndicator = classifyIndicator(
        indicatorMetricPlanned,
        indicatorMetricActual,
        onTrackTolerance
      );

      if (
        task.status === 'COMPLETED' ||
        task.status === 'CLOSED' ||
        actualCompletion === 100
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
        task.endDate
      ) {
        if (task.startDate < project.startDate || task.endDate > project.endDate) {
          const msg = `Task "${task.taskName}" (${task.startDate}..${task.endDate}) falls outside project baseline range (${project.startDate}..${project.endDate}).`;
          dateWarnings.push(msg);
          allWarnings.push({
            code: 'CHILD_OUTSIDE_PROJECT_DATES',
            taskId: task.taskId,
            parentId: task.parentId,
            message: msg,
            severity: 'warning'
          });
        }
      }

      rawMetrics.set(task.taskId, {
        startDate: task.startDate,
        endDate: task.endDate,
        manualWeightage: weightInfo.manualWeightage,
        effectiveWeightage: effW,
        allocationSource: weightInfo.allocationSource,
        plannedCompletion,
        actualCompletion,
        plannedContribution,
        actualContribution,
        contributionVariance,
        completionVariance,
        scheduleIndicator,
        actualProgressSource,
        workingDays: plannedResult.workingDays,
        dateWarnings
      });
    } else {
      // Parent node: sum children's contributions bottom-up
      if (node.children.length === 0) {
        rawMetrics.set(task.taskId, {
          startDate: null,
          endDate: null,
          manualWeightage: weightInfo.manualWeightage,
          effectiveWeightage: weightInfo.effectiveWeightage,
          allocationSource: weightInfo.allocationSource,
          plannedCompletion: null,
          actualCompletion: null,
          plannedContribution: null,
          actualContribution: null,
          contributionVariance: null,
          completionVariance: null,
          scheduleIndicator: 'NOT_APPLICABLE',
          actualProgressSource: 'UNAVAILABLE',
          dateWarnings: []
        });
        continue;
      }

      let plannedContribSum = 0;
      let hasPlannedChild = false;
      let actualContribSum = 0;
      let hasActualChild = false;
      const childDateRanges: Array<{ startDate: string | null; endDate: string | null }> = [];

      for (const child of node.children) {
        const cm = rawMetrics.get(child.task.taskId)!;
        if (cm.plannedContribution !== null) {
          plannedContribSum += cm.plannedContribution;
          hasPlannedChild = true;
        }
        if (cm.actualContribution !== null) {
          actualContribSum += cm.actualContribution;
          hasActualChild = true;
        }
        if (cm.workingDays?.isValidRange) {
          childDateRanges.push({ startDate: cm.startDate, endDate: cm.endDate });
        }
      }

      const parentDateRange = computeProjectDateRange(childDateRanges);
      const parentDuration = calculateLeafPlannedProgress(
        parentDateRange.startDate,
        parentDateRange.endDate,
        asOfDate,
        lookup,
        prefixIndex
      );

      const effW = weightInfo.effectiveWeightage;
      const plannedContribution = hasPlannedChild ? plannedContribSum : null;
      const actualContribution = hasActualChild ? actualContribSum : null;

      const plannedCompletion =
        effW > WEIGHT_EPSILON && plannedContribution !== null
          ? (plannedContribution / effW) * 100
          : null;
      const actualCompletion =
        effW > WEIGHT_EPSILON && actualContribution !== null
          ? (actualContribution / effW) * 100
          : null;

      const contributionVariance =
        plannedContribution !== null && actualContribution !== null
          ? actualContribution - plannedContribution
          : null;
      const completionVariance =
        plannedCompletion !== null && actualCompletion !== null
          ? actualCompletion - plannedCompletion
          : null;

      const scheduleIndicator = classifyIndicator(
        plannedContribution,
        actualContribution,
        onTrackTolerance
      );

      rawMetrics.set(task.taskId, {
        startDate: parentDateRange.startDate,
        endDate: parentDateRange.endDate,
        manualWeightage: weightInfo.manualWeightage,
        effectiveWeightage: effW,
        allocationSource: weightInfo.allocationSource,
        plannedCompletion,
        actualCompletion,
        plannedContribution,
        actualContribution,
        contributionVariance,
        completionVariance,
        scheduleIndicator,
        actualProgressSource: actualContribution !== null ? 'AGGREGATED' : 'UNAVAILABLE',
        ...(parentDuration.workingDays.isValidRange
          ? { workingDays: parentDuration.workingDays }
          : {}),
        dateWarnings: []
      });
    }
  }

  // Overall project contribution = sum of root phase contributions (no double counting)
  let rootPlannedContribSum = 0;
  let hasRootPlanned = false;
  let rootActualContribSum = 0;
  let hasRootActual = false;

  for (const r of roots) {
    const rm = rawMetrics.get(r.task.taskId)!;
    if (rm.plannedContribution !== null) {
      rootPlannedContribSum += rm.plannedContribution;
      hasRootPlanned = true;
    }
    if (rm.actualContribution !== null) {
      rootActualContribSum += rm.actualContribution;
      hasRootActual = true;
    }
  }

  const projectPlanned = hasRootPlanned ? rootPlannedContribSum : null;
  const projectActual = hasRootActual ? rootActualContribSum : null;
  const projectVariance =
    projectPlanned !== null && projectActual !== null
      ? projectActual - projectPlanned
      : null;
  const projectIndicator = classifyIndicator(
    projectPlanned,
    projectActual,
    onTrackTolerance
  );

  // Iterative DTO serialization
  const nodeMetricsMap = new Map<string, TaskProgressNode>();
  for (const hNode of postOrderNodes) {
    const m = rawMetrics.get(hNode.task.taskId)!;
    const serializedChildren = hNode.children.map((c) => nodeMetricsMap.get(c.task.taskId)!);

    // In milestone mode, `plannedProgress`/`actualProgress`/`variance` on each node reflect
    // weighted project contribution (or individual completion via `plannedCompletion`/`actualCompletion`)
    const dto: TaskProgressNode = {
      taskId: hNode.task.taskId,
      projectId: hNode.task.projectId,
      parentId: hNode.task.parentId,
      taskName: hNode.task.taskName,
      taskType: hNode.task.taskType,
      startDate: m.startDate,
      endDate: m.endDate,
      status: hNode.task.status,
      activePercentage: hNode.task.activePercentage,
      plannedProgress: roundTo(m.plannedContribution),
      actualProgress: roundTo(m.actualContribution),
      variance: roundTo(m.contributionVariance),
      scheduleIndicator: m.scheduleIndicator,
      actualProgressSource: m.actualProgressSource,
      ...(m.workingDays ? { workingDays: m.workingDays } : {}),
      manualMilestoneWeightage: m.manualWeightage,
      effectiveMilestoneWeightage: roundTo4(m.effectiveWeightage),
      allocationSource: m.allocationSource,
      plannedCompletion: roundTo(m.plannedCompletion),
      actualCompletion: roundTo(m.actualCompletion),
      plannedContribution: roundTo(m.plannedContribution),
      actualContribution: roundTo(m.actualContribution),
      contributionVariance: roundTo(m.contributionVariance),
      completionVariance: roundTo(m.completionVariance),
      ...(m.dateWarnings.length > 0 ? { dateWarnings: m.dateWarnings } : {}),
      updatedAt: hNode.task.updatedAt.toISOString(),
      children: serializedChildren
    };
    nodeMetricsMap.set(dto.taskId, dto);
  }

  const serializedTree = roots.map((r) => nodeMetricsMap.get(r.task.taskId)!);

  const phaseSummary: PhaseProgressSummary[] = serializedTree.map((phaseNode) => {
    const stats = countSubtreeLeaves(phaseNode);
    return {
      taskId: phaseNode.taskId,
      taskName: phaseNode.taskName,
      plannedProgress: phaseNode.plannedProgress,
      actualProgress: phaseNode.actualProgress,
      variance: phaseNode.variance,
      scheduleIndicator: phaseNode.scheduleIndicator,
      leafTaskCount: stats.total,
      completedLeafTaskCount: stats.completed,
      behindScheduleLeafTaskCount: stats.behind,
      manualMilestoneWeightage: phaseNode.manualMilestoneWeightage ?? null,
      effectiveMilestoneWeightage: phaseNode.effectiveMilestoneWeightage ?? null,
      allocationSource: phaseNode.allocationSource ?? null,
      plannedCompletion: phaseNode.plannedCompletion ?? null,
      actualCompletion: phaseNode.actualCompletion ?? null,
      plannedContribution: phaseNode.plannedContribution ?? null,
      actualContribution: phaseNode.actualContribution ?? null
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
    plannedProgress: roundTo(projectPlanned),
    actualProgress: roundTo(projectActual),
    variance: roundTo(projectVariance),
    scheduleIndicator: projectIndicator,
    totalTaskCount,
    leafTaskCount,
    completedLeafTaskCount,
    behindScheduleLeafTaskCount,
    calculationMethod: MILESTONE_CALCULATION_METHOD,
    calculationMethodType: 'milestone',
    milestoneValidationMode: validationMode,
    milestoneConfigStatus: distribution.configStatus,
    milestoneConfigVersion: project.milestoneConfigVersion ?? 1,
    isFinalizedReport: distribution.isValidFinalized,
    validationWarnings: allWarnings,
    actualProgressNote:
      'Actual progress reflects the latest recorded task state; historical actual snapshots are unavailable.',
    actualProgressDataTimestamp: new Date(latestUpdatedAtMs).toISOString(),
    phaseSummary,
    statusDistribution,
    tasks: includeHierarchy ? serializedTree : []
  };

  return { response, nodeMetricsMap };
}

function classifyIndicator(
  planned: number | null,
  actual: number | null,
  tolerance: number
): ScheduleIndicator {
  if (planned === null || actual === null) {
    return 'NOT_APPLICABLE';
  }
  const variance = actual - planned;
  if (Math.abs(variance) <= tolerance) {
    return 'ON_TRACK';
  }
  return variance > 0 ? 'AHEAD_OF_SCHEDULE' : 'BEHIND_SCHEDULE';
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
        current.actualCompletion === 100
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
