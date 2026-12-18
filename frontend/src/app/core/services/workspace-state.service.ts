import { Injectable, computed, inject, signal } from '@angular/core';
import { finalize, forkJoin } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  CalculationMethod,
  CreateProjectRequest,
  CreateTaskRequest,
  MilestoneSettingsResponse,
  ProjectCalendarResponse,
  ProjectListItem,
  ProjectProgressResponse,
  TaskProgressNode,
  UpdateCalendarRequest,
  UpdateMilestoneSettingsRequest,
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
  public readonly calculationMethod = signal<CalculationMethod>('duration');
  public readonly projectProgress = signal<ProjectProgressResponse | null>(null);
  public readonly calendar = signal<ProjectCalendarResponse | null>(null);
  public readonly milestoneSettings = signal<MilestoneSettingsResponse | null>(null);

  public readonly loadingProjects = signal<boolean>(false);
  public readonly loadingProgress = signal<boolean>(false);
  public readonly savingTask = signal<boolean>(false);
  public readonly savingProject = signal<boolean>(false);
  public readonly savingSettings = signal<boolean>(false);
  public readonly savingCalendar = signal<boolean>(false);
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
            const first = res.projects[0];
            this.selectedProjectId.set(first.projectId);
            this.calculationMethod.set(first.defaultCalculationMethod ?? 'duration');
            this.loadProjectData(
              first.projectId,
              this.asOfDate(),
              this.calculationMethod()
            );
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
    const target = this.projects().find((p) => p.projectId === projectId);
    this.selectedProjectId.set(projectId);
    const nextMethod = target?.defaultCalculationMethod ?? this.calculationMethod();
    this.calculationMethod.set(nextMethod);
    this.loadProjectData(projectId, this.asOfDate(), nextMethod);
  }

  public changeAsOfDate(newDate: string): void {
    if (!newDate || newDate === this.asOfDate()) {
      return;
    }
    this.asOfDate.set(newDate);
    const projectId = this.selectedProjectId();
    if (projectId) {
      this.loadProjectProgressOnly(projectId, newDate, this.calculationMethod());
    }
  }

  public changeCalculationMethod(method: CalculationMethod): void {
    if (method === this.calculationMethod()) {
      return;
    }
    this.calculationMethod.set(method);
    const projectId = this.selectedProjectId();
    if (projectId) {
      this.loadProjectProgressOnly(projectId, this.asOfDate(), method);
    }
  }

  public refresh(): void {
    const projectId = this.selectedProjectId();
    if (!projectId) {
      this.initialize();
      return;
    }
    this.loadProjectData(projectId, this.asOfDate(), this.calculationMethod());
  }

  public createProject(
    payload: CreateProjectRequest,
    onSuccess?: () => void
  ): void {
    this.savingProject.set(true);
    this.api
      .createProject(payload)
      .pipe(finalize(() => this.savingProject.set(false)))
      .subscribe({
        next: (res) => {
          this.projects.update((list) => [...list, res.project]);
          this.selectedProjectId.set(res.project.projectId);
          this.calculationMethod.set(res.project.defaultCalculationMethod);
          this.calendar.set(res.calendar);
          this.loadProjectData(
            res.project.projectId,
            this.asOfDate(),
            res.project.defaultCalculationMethod
          );
          this.notify.success(
            `Created project "${res.project.projectName}" (${res.project.projectId}).`
          );
          onSuccess?.();
        },
        error: (err: Error) => {
          this.notify.error(err.message);
        }
      });
  }

  public createTask(payload: CreateTaskRequest, onSuccess?: () => void): void {
    const projectId = this.selectedProjectId();
    if (!projectId) return;

    this.savingTask.set(true);
    this.api
      .createTask(projectId, {
        ...payload,
        asOfDate: this.asOfDate(),
        method: this.calculationMethod()
      })
      .pipe(finalize(() => this.savingTask.set(false)))
      .subscribe({
        next: (res) => {
          this.projectProgress.set(res.projectProgress);
          this.refreshProjectsMetadataOnly();
          this.notify.success(
            `Created ${res.task.taskType.replaceAll('_', ' ').toLowerCase()} "${res.task.taskName}" (${res.task.taskId}).`
          );
          onSuccess?.();
        },
        error: (err: Error) => {
          this.notify.error(err.message);
        }
      });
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
        asOfDate: this.asOfDate(),
        method: this.calculationMethod()
      })
      .pipe(finalize(() => this.savingTask.set(false)))
      .subscribe({
        next: (res) => {
          this.projectProgress.set(res.projectProgress);
          const displayPct =
            this.calculationMethod() === 'milestone'
              ? res.updatedTask.actualCompletion ?? res.updatedTask.actualProgress
              : res.updatedTask.actualProgress;
          this.notify.success(
            `Updated "${res.updatedTask.taskName}" (${displayPct}% actual completion).`
          );
          onSuccess?.();
        },
        error: (err: Error) => {
          this.notify.error(err.message);
        }
      });
  }

  public fetchMilestoneSettings(onLoaded?: (s: MilestoneSettingsResponse) => void): void {
    const projectId = this.selectedProjectId();
    if (!projectId) return;

    this.api.getMilestoneSettings(projectId).subscribe({
      next: (settings) => {
        this.milestoneSettings.set(settings);
        onLoaded?.(settings);
      },
      error: (err: Error) => {
        this.notify.error(err.message);
      }
    });
  }

  public saveMilestoneSettings(
    payload: UpdateMilestoneSettingsRequest,
    onSuccess?: () => void
  ): void {
    const projectId = this.selectedProjectId();
    if (!projectId) return;

    this.savingSettings.set(true);
    const activeMethod = payload.defaultCalculationMethod ?? this.calculationMethod();
    this.api
      .updateMilestoneSettings(projectId, {
        ...payload,
        asOfDate: this.asOfDate(),
        method: activeMethod
      })
      .pipe(finalize(() => this.savingSettings.set(false)))
      .subscribe({
        next: (res) => {
          this.milestoneSettings.set(res.settings);
          if (payload.defaultCalculationMethod) {
            this.calculationMethod.set(payload.defaultCalculationMethod);
          }
          if (res.projectProgress.calculationMethodType === this.calculationMethod()) {
            this.projectProgress.set(res.projectProgress);
          } else {
            this.loadProjectProgressOnly(
              projectId,
              this.asOfDate(),
              this.calculationMethod()
            );
          }
          this.refreshProjectsMetadataOnly();
          this.notify.success('Milestone weightage configuration saved.');
          onSuccess?.();
        },
        error: (err: Error) => {
          this.notify.error(err.message);
        }
      });
  }

  public saveCalendar(
    payload: UpdateCalendarRequest,
    onSuccess?: () => void
  ): void {
    const projectId = this.selectedProjectId();
    if (!projectId) return;

    this.savingCalendar.set(true);
    this.api
      .updateProjectCalendar(projectId, payload)
      .pipe(finalize(() => this.savingCalendar.set(false)))
      .subscribe({
        next: (cal) => {
          this.calendar.set(cal);
          this.loadProjectProgressOnly(
            projectId,
            this.asOfDate(),
            this.calculationMethod()
          );
          this.notify.success('Project working calendar updated.');
          onSuccess?.();
        },
        error: (err: Error) => {
          this.notify.error(err.message);
        }
      });
  }

  private refreshProjectsMetadataOnly(): void {
    this.api.getProjects().subscribe({
      next: (res) => this.projects.set(res.projects),
      error: () => undefined
    });
  }

  private loadProjectData(
    projectId: string,
    asOfDate: string,
    method: CalculationMethod
  ): void {
    this.loadingProgress.set(true);
    this.errorMessage.set(null);

    forkJoin({
      progress: this.api.getProjectProgress(projectId, asOfDate, true, method),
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

  private loadProjectProgressOnly(
    projectId: string,
    asOfDate: string,
    method: CalculationMethod
  ): void {
    this.loadingProgress.set(true);
    this.errorMessage.set(null);

    this.api
      .getProjectProgress(projectId, asOfDate, true, method)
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
