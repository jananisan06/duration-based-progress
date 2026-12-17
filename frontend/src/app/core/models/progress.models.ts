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

export interface ProjectListItem {
  projectId: string;
  projectName: string;
  description: string;
  timezone: string;
  startDate: string | null;
  endDate: string | null;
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
}

export interface UpdateTaskProgressResponse {
  success: boolean;
  updatedTask: TaskProgressNode;
  projectProgress: ProjectProgressResponse;
}

export interface ApiErrorPayload {
  success: false;
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
  };
}
