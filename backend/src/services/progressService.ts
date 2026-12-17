import {
  ProjectCalendarRecord,
  ProjectListItem,
  ProjectProgressResponse,
  TaskProgressNode,
  TaskStatus,
  TaskSubtreeProgressResponse
} from '../types/domain';
import { NotFoundError, ValidationError } from '../types/errors';
import { IProgressRepository, TaskProgressPatch } from '../repositories';
import { getCurrentDateInTimezone, isValidIsoDate } from '../utils/dateUtils';
import {
  ACTUAL_PROGRESS_NOTE,
  CALCULATION_METHOD,
  calculateProjectProgress
} from '../utils/progressCalculator';
import { DEFAULT_WORKING_DAYS } from '../utils/workingDays';

export interface UpdateTaskProgressResult {
  success: true;
  updatedTask: TaskProgressNode;
  projectProgress: ProjectProgressResponse;
}

export class ProgressService {
  constructor(private readonly repository: IProgressRepository) {}

  public async listProjects(): Promise<ProjectListItem[]> {
    const [projects, boundsMap] = await Promise.all([
      this.repository.getAllProjects(),
      this.repository.getAllTaskDateBoundsByProject()
    ]);

    return projects.map((project) => {
      const bounds = boundsMap.get(project.projectId);
      return {
        projectId: project.projectId,
        projectName: project.projectName,
        description: project.description,
        timezone: project.timezone,
        startDate: bounds?.startDate ?? null,
        endDate: bounds?.endDate ?? null,
        updatedAt: project.updatedAt.toISOString()
      };
    });
  }

  public async getProjectProgress(
    projectId: string,
    asOfDate?: string,
    includeHierarchy: boolean = true
  ): Promise<ProjectProgressResponse> {
    const project = await this.repository.getProjectById(projectId);
    if (!project) {
      throw new NotFoundError(`Project "${projectId}" was not found.`);
    }

    const effectiveAsOfDate = this.resolveAsOfDate(asOfDate, project.timezone);

    const [tasks, calendar] = await Promise.all([
      this.repository.getActiveTasksByProjectId(projectId),
      this.repository.getCalendarByProjectId(projectId)
    ]);

    const { response } = calculateProjectProgress(
      project,
      tasks,
      calendar,
      effectiveAsOfDate,
      { includeHierarchy }
    );

    return response;
  }

  public async getTaskSubtreeProgress(
    projectId: string,
    taskId: string,
    asOfDate?: string
  ): Promise<TaskSubtreeProgressResponse> {
    const project = await this.repository.getProjectById(projectId);
    if (!project) {
      throw new NotFoundError(`Project "${projectId}" was not found.`);
    }

    const effectiveAsOfDate = this.resolveAsOfDate(asOfDate, project.timezone);

    const [tasks, calendar] = await Promise.all([
      this.repository.getActiveTasksByProjectId(projectId),
      this.repository.getCalendarByProjectId(projectId)
    ]);

    const { response, nodeMetricsMap } = calculateProjectProgress(
      project,
      tasks,
      calendar,
      effectiveAsOfDate,
      { includeHierarchy: true }
    );

    const targetNode = nodeMetricsMap.get(taskId);
    if (!targetNode) {
      throw new NotFoundError(
        `Task "${taskId}" was not found in project "${projectId}".`
      );
    }

    return {
      success: true,
      projectId: project.projectId,
      projectName: project.projectName,
      asOfDate: effectiveAsOfDate,
      calculationMethod: CALCULATION_METHOD,
      actualProgressNote: ACTUAL_PROGRESS_NOTE,
      actualProgressDataTimestamp: response.actualProgressDataTimestamp,
      task: targetNode
    };
  }

  public async updateLeafTaskProgress(
    projectId: string,
    taskId: string,
    payload: { status?: TaskStatus; activePercentage?: number | null; asOfDate?: string }
  ): Promise<UpdateTaskProgressResult> {
    const project = await this.repository.getProjectById(projectId);
    if (!project) {
      throw new NotFoundError(`Project "${projectId}" was not found.`);
    }

    const existingTask = await this.repository.getTaskById(projectId, taskId);
    if (!existingTask) {
      throw new NotFoundError(
        `Task "${taskId}" was not found in project "${projectId}".`
      );
    }

    if (existingTask.taskType !== 'LEAF_TASK') {
      throw new ValidationError(
        `Cannot manually update progress on ${existingTask.taskType} "${taskId}". Parent task progress is aggregated from its children.`
      );
    }

    const patch: TaskProgressPatch = {};
    if (payload.status !== undefined) {
      patch.status = payload.status;
    }
    if (payload.activePercentage !== undefined) {
      patch.activePercentage = payload.activePercentage;
    }

    const updatedRecord = await this.repository.updateLeafTaskProgress(
      projectId,
      taskId,
      patch
    );
    if (!updatedRecord) {
      throw new NotFoundError(
        `Task "${taskId}" could not be updated because it no longer exists in project "${projectId}".`
      );
    }

    const effectiveAsOfDate = this.resolveAsOfDate(payload.asOfDate, project.timezone);

    const [tasks, calendar] = await Promise.all([
      this.repository.getActiveTasksByProjectId(projectId),
      this.repository.getCalendarByProjectId(projectId)
    ]);

    const { response, nodeMetricsMap } = calculateProjectProgress(
      project,
      tasks,
      calendar,
      effectiveAsOfDate,
      { includeHierarchy: true }
    );

    const updatedTask = nodeMetricsMap.get(taskId);
    if (!updatedTask) {
      throw new NotFoundError(`Updated task "${taskId}" could not be resolved in hierarchy.`);
    }

    return {
      success: true,
      updatedTask,
      projectProgress: response
    };
  }

  public async getProjectCalendar(projectId: string): Promise<ProjectCalendarRecord> {
    const project = await this.repository.getProjectById(projectId);
    if (!project) {
      throw new NotFoundError(`Project "${projectId}" was not found.`);
    }

    const calendar = await this.repository.getCalendarByProjectId(projectId);
    if (!calendar) {
      return {
        projectId: project.projectId,
        workingDaysOfWeek: [...DEFAULT_WORKING_DAYS],
        holidays: [],
        timezone: project.timezone,
        updatedAt: project.updatedAt
      };
    }

    return calendar;
  }

  private resolveAsOfDate(asOfDate: string | undefined, timezone: string): string {
    if (!asOfDate) {
      return getCurrentDateInTimezone(timezone);
    }
    if (!isValidIsoDate(asOfDate)) {
      throw new ValidationError(
        `Invalid asOfDate "${asOfDate}". Expected a valid YYYY-MM-DD calendar date.`
      );
    }
    return asOfDate;
  }
}
