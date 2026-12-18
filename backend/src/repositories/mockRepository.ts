import { createSeedDataset, SeedDataset } from '../data/seedData';
import {
  ProjectCalendarRecord,
  ProjectRecord,
  TaskRecord
} from '../types/domain';
import { ConflictError, NotFoundError } from '../types/errors';
import { computeProjectDateRange } from '../utils/workingDays';
import {
  CreateCalendarInput,
  CreateProjectInput,
  CreateTaskInput,
  IProgressRepository,
  ProjectDateBounds,
  TaskProgressPatch,
  UpdateCalendarInput,
  UpdateMilestoneSettingsInput
} from './interfaces';

export class MockProgressRepository implements IProgressRepository {
  private projects: ProjectRecord[];
  private tasks: TaskRecord[];
  private calendars: ProjectCalendarRecord[];

  constructor(initialData?: SeedDataset) {
    const dataset = initialData ?? createSeedDataset();
    this.projects = dataset.projects.map((p) => this.cloneProject(p));
    this.tasks = dataset.tasks.map((t) => ({ ...t }));
    this.calendars = dataset.calendars.map((c) => ({
      ...c,
      workingDaysOfWeek: [...c.workingDaysOfWeek],
      holidays: [...c.holidays]
    }));
  }

  public reset(customData?: SeedDataset): void {
    const dataset = customData ?? createSeedDataset();
    this.projects = dataset.projects.map((p) => this.cloneProject(p));
    this.tasks = dataset.tasks.map((t) => ({ ...t }));
    this.calendars = dataset.calendars.map((c) => ({
      ...c,
      workingDaysOfWeek: [...c.workingDaysOfWeek],
      holidays: [...c.holidays]
    }));
  }

  public async getAllProjects(): Promise<ProjectRecord[]> {
    return this.projects.map((p) => this.cloneProject(p));
  }

  public async getProjectById(projectId: string): Promise<ProjectRecord | null> {
    const found = this.projects.find((p) => p.projectId === projectId);
    return found ? this.cloneProject(found) : null;
  }

  public async createProjectWithCalendar(
    projectInput: CreateProjectInput,
    calendarInput: CreateCalendarInput
  ): Promise<{ project: ProjectRecord; calendar: ProjectCalendarRecord }> {
    if (this.projects.some((p) => p.projectId === projectInput.projectId)) {
      throw new ConflictError(
        `Project with projectId "${projectInput.projectId}" already exists.`
      );
    }

    const now = new Date();
    const project: ProjectRecord = {
      projectId: projectInput.projectId,
      projectName: projectInput.projectName,
      description: projectInput.description,
      timezone: projectInput.timezone,
      startDate: projectInput.startDate,
      endDate: projectInput.endDate,
      defaultCalculationMethod: projectInput.defaultCalculationMethod,
      milestoneValidationMode: projectInput.milestoneValidationMode,
      milestoneConfigStatus: 'UNCONFIGURED',
      milestoneConfigVersion: 1,
      milestoneWeights: {},
      createdAt: now,
      updatedAt: now
    };

    const calendar: ProjectCalendarRecord = {
      projectId: calendarInput.projectId,
      workingDaysOfWeek: [...calendarInput.workingDaysOfWeek],
      holidays: [...calendarInput.holidays],
      timezone: calendarInput.timezone,
      updatedAt: now
    };

    this.projects.push(project);
    this.calendars.push(calendar);

    return {
      project: this.cloneProject(project),
      calendar: {
        ...calendar,
        workingDaysOfWeek: [...calendar.workingDaysOfWeek],
        holidays: [...calendar.holidays]
      }
    };
  }

  public async getActiveTasksByProjectId(projectId: string): Promise<TaskRecord[]> {
    return this.tasks
      .filter((t) => t.projectId === projectId && !t.isDeleted)
      .map((t) => ({ ...t }));
  }

  public async getAllTaskIdsByProjectId(projectId: string): Promise<string[]> {
    return this.tasks.filter((t) => t.projectId === projectId).map((t) => t.taskId);
  }

  public async getAllTaskDateBoundsByProject(): Promise<Map<string, ProjectDateBounds>> {
    const grouped = new Map<string, TaskRecord[]>();
    for (const task of this.tasks) {
      if (task.isDeleted) continue;
      const list = grouped.get(task.projectId) ?? [];
      list.push(task);
      grouped.set(task.projectId, list);
    }

    const result = new Map<string, ProjectDateBounds>();
    for (const [projectId, projectTasks] of grouped.entries()) {
      const range = computeProjectDateRange(projectTasks);
      result.set(projectId, {
        projectId,
        startDate: range.startDate,
        endDate: range.endDate
      });
    }
    return result;
  }

  public async getTaskById(projectId: string, taskId: string): Promise<TaskRecord | null> {
    const found = this.tasks.find(
      (t) => t.projectId === projectId && t.taskId === taskId && !t.isDeleted
    );
    return found ? { ...found } : null;
  }

  public async createTask(taskInput: CreateTaskInput): Promise<TaskRecord> {
    if (
      this.tasks.some(
        (t) => t.projectId === taskInput.projectId && t.taskId === taskInput.taskId
      )
    ) {
      throw new ConflictError(
        `Task with taskId "${taskInput.taskId}" already exists in project "${taskInput.projectId}".`
      );
    }

    const now = new Date();
    const record: TaskRecord = {
      ...taskInput,
      isDeleted: false,
      createdAt: now,
      updatedAt: now
    };
    this.tasks.push(record);
    return { ...record };
  }

  public async updateLeafTaskProgress(
    projectId: string,
    taskId: string,
    patch: TaskProgressPatch
  ): Promise<TaskRecord | null> {
    const index = this.tasks.findIndex(
      (t) => t.projectId === projectId && t.taskId === taskId && !t.isDeleted
    );
    if (index === -1) {
      return null;
    }

    const current = this.tasks[index];
    const updated: TaskRecord = {
      ...current,
      ...(patch.status !== undefined ? { status: patch.status } : {}),
      ...(patch.activePercentage !== undefined
        ? { activePercentage: patch.activePercentage }
        : {}),
      updatedAt: new Date()
    };

    this.tasks[index] = updated;
    return { ...updated };
  }

  public async updateMilestoneSettings(
    projectId: string,
    expectedVersion: number,
    update: UpdateMilestoneSettingsInput
  ): Promise<ProjectRecord> {
    const idx = this.projects.findIndex((p) => p.projectId === projectId);
    if (idx === -1) {
      throw new NotFoundError(`Project "${projectId}" was not found.`);
    }

    const current = this.projects[idx];
    const currentVersion = current.milestoneConfigVersion ?? 1;
    if (currentVersion !== expectedVersion) {
      throw new ConflictError(
        `Concurrent milestone configuration modification detected for project "${projectId}". Expected version ${expectedVersion}, found ${currentVersion}. Refresh and retry.`
      );
    }

    const now = new Date();
    const updatedProject: ProjectRecord = {
      ...current,
      ...(update.defaultCalculationMethod !== undefined
        ? { defaultCalculationMethod: update.defaultCalculationMethod }
        : {}),
      milestoneValidationMode: update.milestoneValidationMode,
      milestoneConfigStatus: update.milestoneConfigStatus,
      milestoneConfigVersion: currentVersion + 1,
      milestoneWeights: { ...update.milestoneWeights },
      updatedAt: now
    };
    this.projects[idx] = updatedProject;

    // Sync task-level manualMilestonePercentage for consistency
    for (let i = 0; i < this.tasks.length; i++) {
      const task = this.tasks[i];
      if (task.projectId === projectId && !task.isDeleted) {
        if (Object.prototype.hasOwnProperty.call(update.milestoneWeights, task.taskId)) {
          this.tasks[i] = {
            ...task,
            manualMilestonePercentage: update.milestoneWeights[task.taskId],
            updatedAt: now
          };
        }
      }
    }

    return this.cloneProject(updatedProject);
  }

  public async getCalendarByProjectId(projectId: string): Promise<ProjectCalendarRecord | null> {
    const found = this.calendars.find((c) => c.projectId === projectId);
    if (!found) return null;
    return {
      ...found,
      workingDaysOfWeek: [...found.workingDaysOfWeek],
      holidays: [...found.holidays]
    };
  }

  public async updateCalendar(
    projectId: string,
    update: UpdateCalendarInput
  ): Promise<ProjectCalendarRecord> {
    const now = new Date();
    const idx = this.calendars.findIndex((c) => c.projectId === projectId);
    const updated: ProjectCalendarRecord = {
      projectId,
      workingDaysOfWeek: [...update.workingDaysOfWeek],
      holidays: [...update.holidays],
      timezone: update.timezone,
      updatedAt: now
    };
    if (idx === -1) {
      this.calendars.push(updated);
    } else {
      this.calendars[idx] = updated;
    }
    return {
      ...updated,
      workingDaysOfWeek: [...updated.workingDaysOfWeek],
      holidays: [...updated.holidays]
    };
  }

  private cloneProject(p: ProjectRecord): ProjectRecord {
    return {
      ...p,
      milestoneWeights: p.milestoneWeights ? { ...p.milestoneWeights } : {}
    };
  }
}
