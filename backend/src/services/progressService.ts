import {
  CalculationMethod,
  MilestoneSettingsResponse,
  MilestoneValidationMode,
  ProjectCalendarRecord,
  ProjectListItem,
  ProjectProgressResponse,
  ProjectRecord,
  TaskProgressNode,
  TaskRecord,
  TaskStatus,
  TaskSubtreeProgressResponse,
  TaskType
} from '../types/domain';
import { ConflictError, NotFoundError, ValidationError } from '../types/errors';
import { IProgressRepository, TaskProgressPatch } from '../repositories';
import { getCurrentDateInTimezone, isValidIsoDate } from '../utils/dateUtils';
import { buildTaskHierarchy } from '../utils/hierarchy';
import { generateNextProjectId, generateNextTaskId } from '../utils/idGenerator';
import { distributeMilestoneWeights } from '../utils/milestoneEngine';
import { calculateProjectProgress } from '../utils/progressCalculator';
import { DEFAULT_WORKING_DAYS } from '../utils/workingDays';

export interface UpdateTaskProgressResult {
  success: true;
  updatedTask: TaskProgressNode;
  projectProgress: ProjectProgressResponse;
}

export interface CreateProjectPayload {
  projectId?: string;
  projectName: string;
  description: string;
  timezone: string;
  startDate: string | null;
  endDate: string | null;
  workingDaysOfWeek: number[];
  holidays: string[];
  defaultCalculationMethod: CalculationMethod;
  milestoneValidationMode: MilestoneValidationMode;
}

export interface CreateTaskPayload {
  taskId?: string;
  taskName: string;
  taskType: TaskType;
  parentId: string | null;
  startDate: string | null;
  endDate: string | null;
  status: TaskStatus;
  activePercentage: number | null;
  manualMilestonePercentage: number | null;
  asOfDate?: string;
  method?: CalculationMethod;
}

export interface UpdateMilestoneSettingsPayload {
  defaultCalculationMethod?: CalculationMethod;
  milestoneValidationMode: MilestoneValidationMode;
  expectedVersion?: number;
  weights: Record<string, number | null>;
  asOfDate?: string;
  method?: CalculationMethod;
}

export class ProgressService {
  constructor(private readonly repository: IProgressRepository) {}

  public async listProjects(): Promise<ProjectListItem[]> {
    const [projects, boundsMap] = await Promise.all([
      this.repository.getAllProjects(),
      this.repository.getAllTaskDateBoundsByProject()
    ]);

    return projects.map((project) => this.toProjectListItem(project, boundsMap.get(project.projectId)));
  }

  public async createProject(
    payload: CreateProjectPayload
  ): Promise<{ project: ProjectListItem; calendar: ProjectCalendarRecord }> {
    const uniqueWorkingDays = Array.from(new Set(payload.workingDaysOfWeek)).sort((a, b) => a - b);
    const uniqueHolidays = Array.from(new Set(payload.holidays)).sort();

    const maxAttempts = payload.projectId ? 1 : 3;
    let lastError: unknown;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const existingProjects = await this.repository.getAllProjects();
      const projectId =
        payload.projectId ??
        generateNextProjectId(existingProjects.map((p) => p.projectId));

      try {
        const { project, calendar } = await this.repository.createProjectWithCalendar(
          {
            projectId,
            projectName: payload.projectName,
            description: payload.description,
            timezone: payload.timezone,
            startDate: payload.startDate,
            endDate: payload.endDate,
            defaultCalculationMethod: payload.defaultCalculationMethod,
            milestoneValidationMode: payload.milestoneValidationMode
          },
          {
            projectId,
            workingDaysOfWeek: uniqueWorkingDays,
            holidays: uniqueHolidays,
            timezone: payload.timezone
          }
        );

        return {
          project: this.toProjectListItem(project),
          calendar
        };
      } catch (err) {
        lastError = err;
        if (err instanceof ConflictError && !payload.projectId && attempt < maxAttempts - 1) {
          continue;
        }
        throw err;
      }
    }

    throw lastError;
  }

  public async listTasks(projectId: string): Promise<TaskRecord[]> {
    const project = await this.repository.getProjectById(projectId);
    if (!project) {
      throw new NotFoundError(`Project "${projectId}" was not found.`);
    }
    return this.repository.getActiveTasksByProjectId(projectId);
  }

  public async createTask(
    projectId: string,
    payload: CreateTaskPayload
  ): Promise<{
    success: true;
    task: TaskProgressNode;
    projectProgress: ProjectProgressResponse;
  }> {
    const project = await this.repository.getProjectById(projectId);
    if (!project) {
      throw new NotFoundError(`Project "${projectId}" was not found.`);
    }

    const [activeTasks, allTaskIds, calendar] = await Promise.all([
      this.repository.getActiveTasksByProjectId(projectId),
      this.repository.getAllTaskIdsByProjectId(projectId),
      this.repository.getCalendarByProjectId(projectId)
    ]);

    const taskMap = new Map(activeTasks.map((t) => [t.taskId, t]));

    // Enforce strict 3-level hierarchy placement rules
    if (payload.taskType === 'PHASE') {
      if (payload.parentId !== null) {
        throw new ValidationError('A PHASE task must have parentId set to null.');
      }
    } else if (payload.taskType === 'TASK_GROUP') {
      if (!payload.parentId) {
        throw new ValidationError('A TASK_GROUP must specify a parent PHASE taskId.');
      }
      const parent = taskMap.get(payload.parentId);
      if (!parent) {
        throw new ValidationError(
          `Parent task "${payload.parentId}" does not exist in project "${projectId}".`
        );
      }
      if (parent.taskType !== 'PHASE') {
        throw new ValidationError(
          `A TASK_GROUP parent must be a PHASE; "${parent.taskId}" is a ${parent.taskType}.`
        );
      }
    } else {
      if (!payload.parentId) {
        throw new ValidationError('A LEAF_TASK must specify a parent TASK_GROUP taskId.');
      }
      const parent = taskMap.get(payload.parentId);
      if (!parent) {
        throw new ValidationError(
          `Parent task "${payload.parentId}" does not exist in project "${projectId}".`
        );
      }
      if (parent.taskType !== 'TASK_GROUP') {
        throw new ValidationError(
          `A LEAF_TASK parent must be a TASK_GROUP; "${parent.taskId}" is a ${parent.taskType}.`
        );
      }
    }

    if (payload.taskType === 'LEAF_TASK') {
      if (!payload.startDate || !payload.endDate) {
        throw new ValidationError('A LEAF_TASK requires both startDate and endDate.');
      }
    } else if (payload.activePercentage !== null) {
      throw new ValidationError(
        `Cannot set manual activePercentage on ${payload.taskType}; parent progress is calculated automatically.`
      );
    }

    const taskId = payload.taskId ?? generateNextTaskId(allTaskIds);
    if (allTaskIds.includes(taskId)) {
      throw new ConflictError(
        `Task with taskId "${taskId}" already exists in project "${projectId}".`
      );
    }

    const now = new Date();
    const candidateTask: TaskRecord = {
      taskId,
      projectId,
      parentId: payload.parentId,
      taskName: payload.taskName,
      taskType: payload.taskType,
      startDate: payload.startDate,
      endDate: payload.endDate,
      status: payload.status,
      activePercentage: payload.taskType === 'LEAF_TASK' ? payload.activePercentage : null,
      manualMilestonePercentage: payload.manualMilestonePercentage,
      isDeleted: false,
      createdAt: now,
      updatedAt: now
    };

    // Validate resulting hierarchy & milestone weightages before persisting
    const simulatedTasks = [...activeTasks, candidateTask];
    const { roots } = buildTaskHierarchy(projectId, simulatedTasks);
    const validationMode: MilestoneValidationMode =
      project.milestoneValidationMode ?? 'STRICT';
    const nextWeights: Record<string, number | null> = {
      ...(project.milestoneWeights ?? {}),
      ...(payload.manualMilestonePercentage !== null
        ? { [taskId]: payload.manualMilestonePercentage }
        : {})
    };

    const hasMilestoneConfig =
      project.defaultCalculationMethod === 'milestone' ||
      Object.keys(nextWeights).length > 0 ||
      payload.manualMilestonePercentage !== null;

    let distributionStatus = project.milestoneConfigStatus ?? 'UNCONFIGURED';
    if (hasMilestoneConfig) {
      const dist = distributeMilestoneWeights(roots, nextWeights, validationMode, {
        throwOnStrictError: validationMode === 'STRICT'
      });
      distributionStatus = dist.configStatus;
    }

    await this.repository.createTask({
      taskId,
      projectId,
      parentId: candidateTask.parentId,
      taskName: candidateTask.taskName,
      taskType: candidateTask.taskType,
      startDate: candidateTask.startDate,
      endDate: candidateTask.endDate,
      status: candidateTask.status,
      activePercentage: candidateTask.activePercentage,
      manualMilestonePercentage: candidateTask.manualMilestonePercentage ?? null
    });

    let effectiveProject = project;
    const statusChanged =
      distributionStatus !== (project.milestoneConfigStatus ?? 'UNCONFIGURED');
    const weightAdded = payload.manualMilestonePercentage !== null;
    if (hasMilestoneConfig && (statusChanged || weightAdded)) {
      effectiveProject = await this.repository.updateMilestoneSettings(
        projectId,
        project.milestoneConfigVersion ?? 1,
        {
          milestoneValidationMode: validationMode,
          milestoneConfigStatus: distributionStatus,
          milestoneWeights: nextWeights
        }
      );
    }

    const effectiveAsOfDate = this.resolveAsOfDate(payload.asOfDate, effectiveProject.timezone);
    const refreshedTasks = await this.repository.getActiveTasksByProjectId(projectId);
    const { response, nodeMetricsMap } = calculateProjectProgress(
      effectiveProject,
      refreshedTasks,
      calendar,
      effectiveAsOfDate,
      {
        method: payload.method ?? effectiveProject.defaultCalculationMethod ?? 'duration',
        includeHierarchy: true
      }
    );

    const createdNode = nodeMetricsMap.get(taskId)!;
    return {
      success: true,
      task: createdNode,
      projectProgress: response
    };
  }

  public async getProjectProgress(
    projectId: string,
    asOfDate?: string,
    includeHierarchy: boolean = true,
    method?: CalculationMethod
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
      { method, includeHierarchy }
    );

    return response;
  }

  public async getTaskSubtreeProgress(
    projectId: string,
    taskId: string,
    asOfDate?: string,
    method?: CalculationMethod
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
      { method, includeHierarchy: true }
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
      calculationMethod: response.calculationMethod,
      calculationMethodType: response.calculationMethodType,
      actualProgressNote: response.actualProgressNote,
      actualProgressDataTimestamp: response.actualProgressDataTimestamp,
      task: targetNode
    };
  }

  public async updateLeafTaskProgress(
    projectId: string,
    taskId: string,
    payload: {
      status?: TaskStatus;
      activePercentage?: number | null;
      asOfDate?: string;
      method?: CalculationMethod;
    }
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
      { method: payload.method, includeHierarchy: true }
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

  public async getMilestoneSettings(projectId: string): Promise<MilestoneSettingsResponse> {
    const project = await this.repository.getProjectById(projectId);
    if (!project) {
      throw new NotFoundError(`Project "${projectId}" was not found.`);
    }

    const tasks = await this.repository.getActiveTasksByProjectId(projectId);
    const { roots } = buildTaskHierarchy(projectId, tasks);
    const mode = project.milestoneValidationMode ?? 'STRICT';
    const weights = this.buildNormalizedWeightsRecord(tasks, project.milestoneWeights);
    const dist = distributeMilestoneWeights(roots, weights, mode, {
      throwOnStrictError: false
    });

    return {
      success: true,
      projectId: project.projectId,
      projectName: project.projectName,
      defaultCalculationMethod: project.defaultCalculationMethod ?? 'duration',
      milestoneValidationMode: mode,
      milestoneConfigStatus: project.milestoneConfigStatus ?? dist.configStatus,
      milestoneConfigVersion: project.milestoneConfigVersion ?? 1,
      isValidFinalized: dist.isValidFinalized,
      warnings: dist.warnings,
      weights,
      hierarchy: dist.previewTree
    };
  }

  public async updateMilestoneSettings(
    projectId: string,
    payload: UpdateMilestoneSettingsPayload
  ): Promise<{
    settings: MilestoneSettingsResponse;
    projectProgress: ProjectProgressResponse;
  }> {
    const project = await this.repository.getProjectById(projectId);
    if (!project) {
      throw new NotFoundError(`Project "${projectId}" was not found.`);
    }

    const [tasks, calendar] = await Promise.all([
      this.repository.getActiveTasksByProjectId(projectId),
      this.repository.getCalendarByProjectId(projectId)
    ]);

    const activeTaskIds = new Set(tasks.map((t) => t.taskId));
    for (const key of Object.keys(payload.weights)) {
      if (!activeTaskIds.has(key)) {
        throw new ValidationError(
          `Task "${key}" does not belong to active tasks of project "${projectId}".`
        );
      }
    }

    const cleanedWeights: Record<string, number | null> = {};
    for (const task of tasks) {
      cleanedWeights[task.taskId] = Object.prototype.hasOwnProperty.call(
        payload.weights,
        task.taskId
      )
        ? payload.weights[task.taskId]
        : null;
    }

    const { roots } = buildTaskHierarchy(projectId, tasks);
    const dist = distributeMilestoneWeights(
      roots,
      cleanedWeights,
      payload.milestoneValidationMode,
      { throwOnStrictError: payload.milestoneValidationMode === 'STRICT' }
    );

    const expectedVersion = payload.expectedVersion ?? project.milestoneConfigVersion ?? 1;
    const updatedProject = await this.repository.updateMilestoneSettings(
      projectId,
      expectedVersion,
      {
        defaultCalculationMethod: payload.defaultCalculationMethod,
        milestoneValidationMode: payload.milestoneValidationMode,
        milestoneConfigStatus: dist.configStatus,
        milestoneWeights: cleanedWeights
      }
    );

    const effectiveAsOfDate = this.resolveAsOfDate(payload.asOfDate, updatedProject.timezone);
    const refreshedTasks = await this.repository.getActiveTasksByProjectId(projectId);
    const { response } = calculateProjectProgress(
      updatedProject,
      refreshedTasks,
      calendar,
      effectiveAsOfDate,
      { method: payload.method ?? 'milestone', includeHierarchy: true }
    );

    const settings: MilestoneSettingsResponse = {
      success: true,
      projectId: updatedProject.projectId,
      projectName: updatedProject.projectName,
      defaultCalculationMethod: updatedProject.defaultCalculationMethod ?? 'duration',
      milestoneValidationMode: updatedProject.milestoneValidationMode ?? payload.milestoneValidationMode,
      milestoneConfigStatus: updatedProject.milestoneConfigStatus ?? dist.configStatus,
      milestoneConfigVersion: updatedProject.milestoneConfigVersion ?? expectedVersion + 1,
      isValidFinalized: dist.isValidFinalized,
      warnings: dist.warnings,
      weights: cleanedWeights,
      hierarchy: dist.previewTree
    };

    return { settings, projectProgress: response };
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

  public async updateProjectCalendar(
    projectId: string,
    payload: { workingDaysOfWeek: number[]; holidays: string[]; timezone: string }
  ): Promise<ProjectCalendarRecord> {
    const project = await this.repository.getProjectById(projectId);
    if (!project) {
      throw new NotFoundError(`Project "${projectId}" was not found.`);
    }

    const uniqueDays = Array.from(new Set(payload.workingDaysOfWeek)).sort((a, b) => a - b);
    const uniqueHolidays = Array.from(new Set(payload.holidays)).sort();

    return this.repository.updateCalendar(projectId, {
      workingDaysOfWeek: uniqueDays,
      holidays: uniqueHolidays,
      timezone: payload.timezone
    });
  }

  private buildNormalizedWeightsRecord(
    tasks: ReadonlyArray<TaskRecord>,
    projectWeights?: Record<string, number | null>
  ): Record<string, number | null> {
    const record: Record<string, number | null> = {};
    for (const task of tasks) {
      if (projectWeights && Object.prototype.hasOwnProperty.call(projectWeights, task.taskId)) {
        record[task.taskId] = projectWeights[task.taskId];
      } else {
        record[task.taskId] = task.manualMilestonePercentage ?? null;
      }
    }
    return record;
  }

  private toProjectListItem(
    project: ProjectRecord,
    bounds?: { startDate: string | null; endDate: string | null }
  ): ProjectListItem {
    return {
      projectId: project.projectId,
      projectName: project.projectName,
      description: project.description,
      timezone: project.timezone,
      startDate: bounds?.startDate ?? project.startDate ?? null,
      endDate: bounds?.endDate ?? project.endDate ?? null,
      plannedStartDate: project.startDate ?? null,
      plannedEndDate: project.endDate ?? null,
      defaultCalculationMethod: project.defaultCalculationMethod ?? 'duration',
      milestoneValidationMode: project.milestoneValidationMode ?? 'STRICT',
      milestoneConfigStatus: project.milestoneConfigStatus ?? 'UNCONFIGURED',
      milestoneConfigVersion: project.milestoneConfigVersion ?? 1,
      updatedAt: project.updatedAt.toISOString()
    };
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
