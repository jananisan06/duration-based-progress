import {
  ProjectCalendarRecord,
  ProjectRecord,
  TaskRecord,
  TaskStatus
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

export interface IProgressRepository {
  getAllProjects(): Promise<ProjectRecord[]>;
  getProjectById(projectId: string): Promise<ProjectRecord | null>;
  getActiveTasksByProjectId(projectId: string): Promise<TaskRecord[]>;
  getAllTaskDateBoundsByProject(): Promise<Map<string, ProjectDateBounds>>;
  getTaskById(projectId: string, taskId: string): Promise<TaskRecord | null>;
  updateLeafTaskProgress(
    projectId: string,
    taskId: string,
    patch: TaskProgressPatch
  ): Promise<TaskRecord | null>;
  getCalendarByProjectId(projectId: string): Promise<ProjectCalendarRecord | null>;
}
