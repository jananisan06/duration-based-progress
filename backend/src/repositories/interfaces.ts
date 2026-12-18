import {
  CalculationMethod,
  MilestoneConfigStatus,
  MilestoneValidationMode,
  ProjectCalendarRecord,
  ProjectRecord,
  TaskRecord,
  TaskStatus,
  TaskType
} from '../types/domain';

export interface TaskProgressPatch {
  status?: TaskStatus;
  activePercentage?: number | null;
}

export interface ProjectDateBounds {
  projectId: string;
  startDate: string | null;
  endDate: string | null;
}

export interface CreateProjectInput {
  projectId: string;
  projectName: string;
  description: string;
  timezone: string;
  startDate: string | null;
  endDate: string | null;
  defaultCalculationMethod: CalculationMethod;
  milestoneValidationMode: MilestoneValidationMode;
}

export interface CreateCalendarInput {
  projectId: string;
  workingDaysOfWeek: number[];
  holidays: string[];
  timezone: string;
}

export interface CreateTaskInput {
  taskId: string;
  projectId: string;
  parentId: string | null;
  taskName: string;
  taskType: TaskType;
  startDate: string | null;
  endDate: string | null;
  status: TaskStatus;
  activePercentage: number | null;
  manualMilestonePercentage: number | null;
}

export interface UpdateMilestoneSettingsInput {
  defaultCalculationMethod?: CalculationMethod;
  milestoneValidationMode: MilestoneValidationMode;
  milestoneConfigStatus: MilestoneConfigStatus;
  milestoneWeights: Record<string, number | null>;
}

export interface UpdateCalendarInput {
  workingDaysOfWeek: number[];
  holidays: string[];
  timezone: string;
}

export interface IProgressRepository {
  getAllProjects(): Promise<ProjectRecord[]>;
  getProjectById(projectId: string): Promise<ProjectRecord | null>;
  createProjectWithCalendar(
    project: CreateProjectInput,
    calendar: CreateCalendarInput
  ): Promise<{ project: ProjectRecord; calendar: ProjectCalendarRecord }>;
  getActiveTasksByProjectId(projectId: string): Promise<TaskRecord[]>;
  getAllTaskIdsByProjectId(projectId: string): Promise<string[]>;
  getAllTaskDateBoundsByProject(): Promise<Map<string, ProjectDateBounds>>;
  getTaskById(projectId: string, taskId: string): Promise<TaskRecord | null>;
  createTask(task: CreateTaskInput): Promise<TaskRecord>;
  updateLeafTaskProgress(
    projectId: string,
    taskId: string,
    patch: TaskProgressPatch
  ): Promise<TaskRecord | null>;
  updateMilestoneSettings(
    projectId: string,
    expectedVersion: number,
    update: UpdateMilestoneSettingsInput
  ): Promise<ProjectRecord>;
  getCalendarByProjectId(projectId: string): Promise<ProjectCalendarRecord | null>;
  updateCalendar(
    projectId: string,
    update: UpdateCalendarInput
  ): Promise<ProjectCalendarRecord>;
}
