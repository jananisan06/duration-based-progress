export type TaskType = 'PHASE' | 'TASK_GROUP' | 'LEAF_TASK';

export type TaskStatus =
  | 'NOT_STARTED'
  | 'OPEN'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CLOSED';

export type ScheduleIndicator =
  | 'AHEAD_OF_SCHEDULE'
  | 'ON_TRACK'
  | 'BEHIND_SCHEDULE'
  | 'NOT_APPLICABLE';

export type ActualProgressSource =
  | 'EXPLICIT'
  | 'STATUS_FALLBACK'
  | 'AGGREGATED'
  | 'UNAVAILABLE';

export type CalculationMethod = 'duration' | 'milestone';

export type MilestoneValidationMode = 'STRICT' | 'NORMALIZATION' | 'FLEXIBLE';

export type MilestoneConfigStatus = 'UNCONFIGURED' | 'DRAFT' | 'FINALIZED';

export type AllocationSource = 'MANUAL' | 'AUTOMATIC' | 'NORMALIZED';

export interface MilestoneWarning {
  code: string;
  taskId?: string;
  parentId?: string | null;
  message: string;
  severity: 'warning' | 'error';
}

export interface ProjectRecord {
  projectId: string;
  projectName: string;
  description: string;
  timezone: string;
  startDate?: string | null;
  endDate?: string | null;
  defaultCalculationMethod?: CalculationMethod;
  milestoneValidationMode?: MilestoneValidationMode;
  milestoneConfigStatus?: MilestoneConfigStatus;
  milestoneConfigVersion?: number;
  milestoneWeights?: Record<string, number | null>;
  createdAt: Date;
  updatedAt: Date;
}

export interface TaskRecord {
  taskId: string;
  projectId: string;
  parentId: string | null;
  taskName: string;
  taskType: TaskType;
  startDate: string | null;
  endDate: string | null;
  status: TaskStatus;
  activePercentage: number | null;
  manualMilestonePercentage?: number | null;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface ProjectCalendarRecord {
  projectId: string;
  workingDaysOfWeek: number[];
  holidays: string[];
  timezone: string;
  updatedAt: Date;
}

export interface LeafWorkingDayInfo {
  totalPlannedWorkingDays: number;
  elapsedWorkingDays: number;
  startDate: string | null;
  endDate: string | null;
  isValidRange: boolean;
  validationNote?: string;
}

export interface TaskProgressNode {
  taskId: string;
  projectId: string;
  parentId: string | null;
  taskName: string;
  taskType: TaskType;
  startDate: string | null;
  endDate: string | null;
  status: TaskStatus;
  activePercentage: number | null;
  plannedProgress: number | null;
  actualProgress: number | null;
  variance: number | null;
  scheduleIndicator: ScheduleIndicator;
  actualProgressSource: ActualProgressSource;
  workingDays?: LeafWorkingDayInfo;
  manualMilestoneWeightage?: number | null;
  effectiveMilestoneWeightage?: number | null;
  allocationSource?: AllocationSource | null;
  plannedCompletion?: number | null;
  actualCompletion?: number | null;
  plannedContribution?: number | null;
  actualContribution?: number | null;
  contributionVariance?: number | null;
  completionVariance?: number | null;
  dateWarnings?: string[];
  updatedAt: string;
  children: TaskProgressNode[];
}

export interface PhaseProgressSummary {
  taskId: string;
  taskName: string;
  plannedProgress: number | null;
  actualProgress: number | null;
  variance: number | null;
  scheduleIndicator: ScheduleIndicator;
  leafTaskCount: number;
  completedLeafTaskCount: number;
  behindScheduleLeafTaskCount: number;
  manualMilestoneWeightage?: number | null;
  effectiveMilestoneWeightage?: number | null;
  allocationSource?: AllocationSource | null;
  plannedCompletion?: number | null;
  actualCompletion?: number | null;
  plannedContribution?: number | null;
  actualContribution?: number | null;
}

export interface StatusDistribution {
  NOT_STARTED: number;
  OPEN: number;
  IN_PROGRESS: number;
  COMPLETED: number;
  CLOSED: number;
}

export interface ProjectProgressResponse {
  success: true;
  projectId: string;
  projectName: string;
  description: string;
  timezone: string;
  projectDateRange: {
    startDate: string | null;
    endDate: string | null;
  };
  asOfDate: string;
  plannedProgress: number | null;
  actualProgress: number | null;
  variance: number | null;
  scheduleIndicator: ScheduleIndicator;
  totalTaskCount: number;
  leafTaskCount: number;
  completedLeafTaskCount: number;
  behindScheduleLeafTaskCount: number;
  calculationMethod: string;
  calculationMethodType: CalculationMethod;
  milestoneValidationMode?: MilestoneValidationMode;
  milestoneConfigStatus?: MilestoneConfigStatus;
  milestoneConfigVersion?: number;
  isFinalizedReport?: boolean;
  validationWarnings?: MilestoneWarning[];
  actualProgressNote: string;
  actualProgressDataTimestamp: string;
  phaseSummary: PhaseProgressSummary[];
  statusDistribution: StatusDistribution;
  tasks: TaskProgressNode[];
}

export interface TaskSubtreeProgressResponse {
  success: true;
  projectId: string;
  projectName: string;
  asOfDate: string;
  calculationMethod: string;
  calculationMethodType: CalculationMethod;
  actualProgressNote: string;
  actualProgressDataTimestamp: string;
  task: TaskProgressNode;
}

export interface ProjectListItem {
  projectId: string;
  projectName: string;
  description: string;
  timezone: string;
  startDate: string | null;
  endDate: string | null;
  plannedStartDate: string | null;
  plannedEndDate: string | null;
  defaultCalculationMethod: CalculationMethod;
  milestoneValidationMode: MilestoneValidationMode;
  milestoneConfigStatus: MilestoneConfigStatus;
  milestoneConfigVersion: number;
  updatedAt: string;
}

export interface MilestoneNodePreview {
  taskId: string;
  parentId: string | null;
  taskName: string;
  taskType: TaskType;
  manualWeightage: number | null;
  effectiveWeightage: number;
  allocationSource: AllocationSource;
  children: MilestoneNodePreview[];
}

export interface MilestoneSettingsResponse {
  success: true;
  projectId: string;
  projectName: string;
  defaultCalculationMethod: CalculationMethod;
  milestoneValidationMode: MilestoneValidationMode;
  milestoneConfigStatus: MilestoneConfigStatus;
  milestoneConfigVersion: number;
  isValidFinalized: boolean;
  warnings: MilestoneWarning[];
  weights: Record<string, number | null>;
  hierarchy: MilestoneNodePreview[];
}
