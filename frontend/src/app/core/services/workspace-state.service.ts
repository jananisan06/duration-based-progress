import { Injectable, computed, inject, signal } from '@angular/core';
import { finalize, forkJoin } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  ProjectCalendarResponse,
  ProjectListItem,
  ProjectProgressResponse,
  TaskProgressNode,
  UpdateTaskProgressRequest
} from '../models/progress.models';
import { NotificationService } from './notification.service';
import { ProgressApiService } from './progress-api.service';

@Injectable({ providedIn: 'root' })
export class WorkspaceStateService {
  private readonly api = inject(ProgressApiService);
  private readonly notify = inject(NotificationService);

  public readonly projects = signal<ProjectListItem[]>([]);
  public readonly selectedProjectId = signal<string>('');
  public readonly asOfDate = signal<string>(environment.defaultReferenceDate);
  public readonly projectProgress = signal<ProjectProgressResponse | null>(null);
  public readonly calendar = signal<ProjectCalendarResponse | null>(null);

  public readonly loadingProjects = signal<boolean>(false);
  public readonly loadingProgress = signal<boolean>(false);
  public readonly savingTask = signal<boolean>(false);
  public readonly errorMessage = signal<string | null>(null);

  public readonly activeProject = computed(() => {
    const id = this.selectedProjectId();
    return this.projects().find((p) => p.projectId === id) ?? null;
  });

  public readonly leafTasks = computed<TaskProgressNode[]>(() => {
    const progress = this.projectProgress();
    if (!progress) return [];
    const leaves: TaskProgressNode[] = [];
    const stack: TaskProgressNode[] = [...progress.tasks];
    while (stack.length > 0) {
      const node = stack.pop()!;
      if (node.taskType === 'LEAF_TASK') {
        leaves.push(node);
      } else {
        for (let i = node.children.length - 1; i >= 0; i--) {
          stack.push(node.children[i]);
        }
      }
    }
    return leaves;
  });

  public readonly behindScheduleLeaves = computed<TaskProgressNode[]>(() =>
    this.leafTasks()
      .filter((t) => t.scheduleIndicator === 'BEHIND_SCHEDULE')
      .sort((a, b) => (a.variance ?? 0) - (b.variance ?? 0))
  );

  public readonly recentlyUpdatedLeaves = computed<TaskProgressNode[]>(() =>
    [...this.leafTasks()]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 5)
  );

  public initialize(): void {
    if (this.projects().length > 0 || this.loadingProjects()) {
      return;
    }

    this.loadingProjects.set(true);
    this.errorMessage.set(null);

    this.api
      .getProjects()
      .pipe(finalize(() => this.loadingProjects.set(false)))
      .subscribe({
        next: (res) => {
          this.projects.set(res.projects);
          if (res.projects.length > 0) {
            const firstId = res.projects[0].projectId;
            this.selectedProjectId.set(firstId);
            this.loadProjectData(firstId, this.asOfDate());
          }
        },
        error: (err: Error) => {
          this.errorMessage.set(err.message);
        }
      });
  }

  public selectProject(projectId: string): void {
    if (!projectId || projectId === this.selectedProjectId()) {
      return;
    }
    this.selectedProjectId.set(projectId);
    this.loadProjectData(projectId, this.asOfDate());
  }

  public changeAsOfDate(newDate: string): void {
    if (!newDate || newDate === this.asOfDate()) {
      return;
    }
    this.asOfDate.set(newDate);
    const projectId = this.selectedProjectId();
    if (projectId) {
      this.loadProjectProgressOnly(projectId, newDate);
    }
  }

  public refresh(): void {
    const projectId = this.selectedProjectId();
    if (!projectId) {
      this.initialize();
      return;
    }
    this.loadProjectData(projectId, this.asOfDate());
  }

  public updateLeafTask(
    taskId: string,
    payload: UpdateTaskProgressRequest,
    onSuccess?: () => void
  ): void {
    const projectId = this.selectedProjectId();
    if (!projectId) return;

    this.savingTask.set(true);
    this.api
      .updateLeafTaskProgress(projectId, taskId, {
        ...payload,
        asOfDate: this.asOfDate()
      })
      .pipe(finalize(() => this.savingTask.set(false)))
      .subscribe({
        next: (res) => {
          this.projectProgress.set(res.projectProgress);
          this.notify.success(
            `Updated "${res.updatedTask.taskName}" (${res.updatedTask.actualProgress}% actual progress).`
          );
          onSuccess?.();
        },
        error: (err: Error) => {
          this.notify.error(err.message);
        }
      });
  }

  private loadProjectData(projectId: string, asOfDate: string): void {
    this.loadingProgress.set(true);
    this.errorMessage.set(null);

    forkJoin({
      progress: this.api.getProjectProgress(projectId, asOfDate, true),
      calendar: this.api.getProjectCalendar(projectId)
    })
      .pipe(finalize(() => this.loadingProgress.set(false)))
      .subscribe({
        next: ({ progress, calendar }) => {
          this.projectProgress.set(progress);
          this.calendar.set(calendar);
        },
        error: (err: Error) => {
          this.errorMessage.set(err.message);
        }
      });
  }

  private loadProjectProgressOnly(projectId: string, asOfDate: string): void {
    this.loadingProgress.set(true);
    this.errorMessage.set(null);

    this.api
      .getProjectProgress(projectId, asOfDate, true)
      .pipe(finalize(() => this.loadingProgress.set(false)))
      .subscribe({
        next: (progress) => {
          this.projectProgress.set(progress);
        },
        error: (err: Error) => {
          this.errorMessage.set(err.message);
        }
      });
  }
}
