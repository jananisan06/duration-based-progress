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

export interface ProjectListResponse {
  success: boolean;
  projects: ProjectListItem[];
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
  success: boolean;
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

export interface ProjectCalendarResponse {
  success: boolean;
  projectId: string;
  workingDaysOfWeek: number[];
  holidays: string[];
  timezone: string;
  updatedAt: string;
}

export interface UpdateTaskProgressRequest {
  status?: TaskStatus;
  activePercentage?: number | null;
  asOfDate?: string;
  method?: CalculationMethod;
}

export interface UpdateTaskProgressResponse {
  success: boolean;
  updatedTask: TaskProgressNode;
  projectProgress: ProjectProgressResponse;
}

export interface CreateProjectRequest {
  projectId?: string;
  projectName: string;
  description?: string;
  timezone?: string;
  startDate?: string | null;
  endDate?: string | null;
  workingDaysOfWeek?: number[];
  holidays?: string[];
  defaultCalculationMethod?: CalculationMethod;
  milestoneValidationMode?: MilestoneValidationMode;
}

export interface CreateProjectResponse {
  success: boolean;
  project: ProjectListItem;
  calendar: ProjectCalendarResponse;
}

export interface CreateTaskRequest {
  taskId?: string;
  taskName: string;
  taskType: TaskType;
  parentId: string | null;
  startDate?: string | null;
  endDate?: string | null;
  status?: TaskStatus;
  activePercentage?: number | null;
  manualMilestonePercentage?: number | null;
  asOfDate?: string;
  method?: CalculationMethod;
}

export interface CreateTaskResponse {
  success: boolean;
  task: TaskProgressNode;
  projectProgress: ProjectProgressResponse;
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
  success: boolean;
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

export interface UpdateMilestoneSettingsRequest {
  defaultCalculationMethod?: CalculationMethod;
  milestoneValidationMode: MilestoneValidationMode;
  expectedVersion?: number;
  weights: Record<string, number | null>;
  asOfDate?: string;
  method?: CalculationMethod;
}

export interface UpdateMilestoneSettingsResponse {
  success: boolean;
  settings: MilestoneSettingsResponse;
  projectProgress: ProjectProgressResponse;
}

export interface UpdateCalendarRequest {
  workingDaysOfWeek: number[];
  holidays: string[];
  timezone: string;
}

export interface ApiErrorPayload {
  success: false;
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
  };
}
