import { createSeedDataset, SeedDataset } from '../data/seedData';
import {
  ProjectCalendarRecord,
  ProjectRecord,
  TaskRecord
} from '../types/domain';
import { computeProjectDateRange } from '../utils/workingDays';
import {
  IProgressRepository,
  ProjectDateBounds,
  TaskProgressPatch
} from './interfaces';

export class MockProgressRepository implements IProgressRepository {
  private projects: ProjectRecord[];
  private tasks: TaskRecord[];
  private calendars: ProjectCalendarRecord[];

  constructor(initialData?: SeedDataset) {
    const dataset = initialData ?? createSeedDataset();
    this.projects = dataset.projects.map((p) => ({ ...p }));
    this.tasks = dataset.tasks.map((t) => ({ ...t }));
    this.calendars = dataset.calendars.map((c) => ({
      ...c,
      workingDaysOfWeek: [...c.workingDaysOfWeek],
      holidays: [...c.holidays]
    }));
  }

  public reset(customData?: SeedDataset): void {
    const dataset = customData ?? createSeedDataset();
    this.projects = dataset.projects.map((p) => ({ ...p }));
    this.tasks = dataset.tasks.map((t) => ({ ...t }));
    this.calendars = dataset.calendars.map((c) => ({
      ...c,
      workingDaysOfWeek: [...c.workingDaysOfWeek],
      holidays: [...c.holidays]
    }));
  }

  public async getAllProjects(): Promise<ProjectRecord[]> {
    return this.projects.map((p) => ({ ...p }));
  }

  public async getProjectById(projectId: string): Promise<ProjectRecord | null> {
    const found = this.projects.find((p) => p.projectId === projectId);
    return found ? { ...found } : null;
  }

  public async getActiveTasksByProjectId(projectId: string): Promise<TaskRecord[]> {
    return this.tasks
      .filter((t) => t.projectId === projectId && !t.isDeleted)
      .map((t) => ({ ...t }));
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

  public async getCalendarByProjectId(projectId: string): Promise<ProjectCalendarRecord | null> {
    const found = this.calendars.find((c) => c.projectId === projectId);
    if (!found) return null;
    return {
      ...found,
      workingDaysOfWeek: [...found.workingDaysOfWeek],
      holidays: [...found.holidays]
    };
  }
}
