import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators
} from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import {
  TaskProgressNode,
  TaskStatus,
  TaskType
} from '../../core/models/progress.models';
import { WorkspaceStateService } from '../../core/services/workspace-state.service';

export interface CreateTaskDialogData {
  initialTaskType?: TaskType;
  phases: TaskProgressNode[];
}

function taskDateOrderValidator(group: AbstractControl): ValidationErrors | null {
  const s = group.get('startDate')?.value as string | null;
  const e = group.get('endDate')?.value as string | null;
  if (s && e && e < s) {
    return { reversedDates: true };
  }
  return null;
}

@Component({
  selector: 'app-create-task-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title class="dialog-title">
      <mat-icon aria-hidden="true">add_task</mat-icon>
      <span>Create Task</span>
    </h2>

    <mat-dialog-content class="dialog-content">
      <form [formGroup]="form" class="task-form">
        <div class="two-col">
          <mat-form-field appearance="outline">
            <mat-label>Task Type</mat-label>
            <mat-select formControlName="taskType" (selectionChange)="onTypeChange($event.value)">
              <mat-option value="PHASE">Phase (Root Level)</mat-option>
              <mat-option value="TASK_GROUP">Task Group (Under Phase)</mat-option>
              <mat-option value="LEAF_TASK">Leaf Task (Under Task Group)</mat-option>
            </mat-select>
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Task ID (Optional)</mat-label>
<input matInput formControlName="taskId" placeholder="e.g. T015" />
<mat-hint>Auto-generated if blank</mat-hint>
          </mat-form-field>
        </div>

        <mat-form-field appearance="outline" class="full-width">
          <mat-label>{{ taskTypeLabel() }} Name</mat-label>
          <input matInput formControlName="taskName" placeholder="e.g. Cutover Readiness" />
          @if (form.controls.taskName.hasError('required')) {
            <mat-error>{{ taskTypeLabel() }} name is required.</mat-error>
          }
        </mat-form-field>

        @if (selectedType() !== 'PHASE') {
          <mat-form-field appearance="outline" class="full-width">
            <mat-label>{{ selectedType() === 'TASK_GROUP' ? 'Parent Phase' : 'Parent Task Group' }}</mat-label>
            <mat-select formControlName="parentId">
              @for (opt of parentOptions(); track opt.taskId) {
                <mat-option [value]="opt.taskId">{{ opt.label }}</mat-option>
              }
            </mat-select>
            @if (parentOptions().length === 0) {
              <mat-hint class="warn-hint">
                Create a {{ selectedType() === 'TASK_GROUP' ? 'Phase' : 'Task Group' }} first.
              </mat-hint>
            }
          </mat-form-field>
        }

        @if (selectedType() === 'LEAF_TASK') {
          <div class="two-col">
            <mat-form-field appearance="outline">
              <mat-label>Start Date</mat-label>
              <input matInput type="date" formControlName="startDate" />
            </mat-form-field>

            <mat-form-field appearance="outline">
              <mat-label>End Date</mat-label>
              <input matInput type="date" formControlName="endDate" />
            </mat-form-field>
          </div>
          @if (form.hasError('reversedDates')) {
            <div class="inline-error">End date cannot be earlier than start date.</div>
          }

          <div class="two-col">
            <mat-form-field appearance="outline">
              <mat-label>Status</mat-label>
              <mat-select formControlName="status">
                <mat-option value="NOT_STARTED">Not Started</mat-option>
                <mat-option value="OPEN">Open</mat-option>
                <mat-option value="IN_PROGRESS">In Progress</mat-option>
                <mat-option value="COMPLETED">Completed</mat-option>
                <mat-option value="CLOSED">Closed</mat-option>
              </mat-select>
            </mat-form-field>

            <mat-form-field appearance="outline">
              <mat-label>Actual % (0–100, blank = fallback)</mat-label>
              <input matInput type="number" min="0" max="100" formControlName="activePercentage" />
            </mat-form-field>
          </div>
        }

        @if (state.calculationMethod() === 'milestone') {
          <mat-form-field appearance="outline" class="full-width">
            <mat-label>Manual Milestone Weightage % (Optional, blank = automatic)</mat-label>
            <input
              matInput
              type="number"
              min="0"
              max="100"
              step="0.5"
              formControlName="manualMilestonePercentage"
              placeholder="Leave blank for automatic distribution"
            />
            <mat-hint>0 is treated as an explicit 0% weightage; leave empty for auto-share.</mat-hint>
          </mat-form-field>
        }
      </form>
    </mat-dialog-content>

    <mat-dialog-actions align="end" class="dialog-actions">
      <button mat-stroked-button type="button" [disabled]="state.savingTask()" (click)="cancel()">
        Cancel
      </button>
      <button
        mat-flat-button
        color="primary"
        type="button"
        [disabled]="isSubmitDisabled()"
        (click)="save()"
      >
        <mat-icon aria-hidden="true">save</mat-icon>
        <span>
  {{ state.savingTask() ? 'Saving...' : 'Create ' + taskTypeLabel() }}
</span>
      </button>
    </mat-dialog-actions>
  `,
  styles: [
    `
      .dialog-title {
        display: flex;
        align-items: center;
        gap: 8px;
        font-weight: 700;
      }
      .dialog-content {
        min-width: 460px;
        max-width: 560px;
        padding-top: 8px;
      }
      .task-form {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .two-col {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 12px;
      }
      .full-width {
        width: 100%;
      }
      .warn-hint,
      .inline-error {
        color: #b91c1c;
        font-size: 12px;
        font-weight: 600;
      }
      .dialog-actions {
        padding: 12px 24px 18px;
        gap: 8px;
      }
      @media (max-width: 540px) {
        .dialog-content {
          min-width: auto;
        }
        .two-col {
          grid-template-columns: 1fr;
        }
      }
    `
  ]
})
export class CreateTaskDialogComponent {
  public readonly data = inject<CreateTaskDialogData>(MAT_DIALOG_DATA);
  public readonly state = inject(WorkspaceStateService);
  private readonly dialogRef = inject(MatDialogRef<CreateTaskDialogComponent>);
  private readonly fb = inject(FormBuilder);

  public readonly selectedType = signal<TaskType>(this.data.initialTaskType ?? 'LEAF_TASK');

  public readonly taskTypeLabel = computed(() => {
    switch (this.selectedType()) {
      case 'PHASE':
        return 'Phase';
      case 'TASK_GROUP':
        return 'Task Group';
      default:
        return 'Leaf Task';
    }
  });

  public readonly parentOptions = computed(() => {
    const type = this.selectedType();
    if (type === 'PHASE') return [];
    if (type === 'TASK_GROUP') {
      return this.data.phases.map((p) => ({
        taskId: p.taskId,
        label: `${p.taskId} — ${p.taskName}`
      }));
    }
    const groups: Array<{ taskId: string; label: string }> = [];
    for (const phase of this.data.phases) {
      for (const grp of phase.children) {
        if (grp.taskType === 'TASK_GROUP') {
          groups.push({
            taskId: grp.taskId,
            label: `${grp.taskId} — ${grp.taskName} (${phase.taskName})`
          });
        }
      }
    }
    return groups;
  });

  public readonly form = this.fb.group(
    {
      taskType: [this.selectedType(), Validators.required],
      taskId: ['', [Validators.pattern(/^[A-Za-z0-9_-]{1,64}$/)]],
      taskName: ['', [Validators.required, Validators.maxLength(200)]],
      parentId: [this.defaultParentId(this.selectedType())],
      startDate: [this.state.asOfDate()],
      endDate: [this.state.asOfDate()],
      status: ['NOT_STARTED' as TaskStatus],
      activePercentage: [null as number | null, [Validators.min(0), Validators.max(100)]],
      manualMilestonePercentage: [
        null as number | null,
        [Validators.min(0), Validators.max(100)]
      ]
    },
    { validators: [taskDateOrderValidator] }
  );

  public onTypeChange(nextType: TaskType): void {
    this.selectedType.set(nextType);
    this.form.controls.parentId.setValue(this.defaultParentId(nextType));
  }

  public isSubmitDisabled(): boolean {
    if (this.form.invalid || this.state.savingTask()) return true;
    const t = this.selectedType();
    if (t !== 'PHASE' && !this.form.controls.parentId.value) return true;
    if (t === 'LEAF_TASK') {
      if (!this.form.controls.startDate.value || !this.form.controls.endDate.value) {
        return true;
      }
    }
    return false;
  }

  public cancel(): void {
    this.dialogRef.close(false);
  }

  public save(): void {
    if (this.isSubmitDisabled()) return;
    const raw = this.form.getRawValue();
    const type = raw.taskType ?? 'LEAF_TASK';

    const pctRaw = raw.activePercentage;
    const activePercentage =
      type === 'LEAF_TASK' && pctRaw !== null && (pctRaw as unknown) !== ''
        ? Number(pctRaw)
        : null;

    const msRaw = raw.manualMilestonePercentage;
    const manualMilestonePercentage =
      this.state.calculationMethod() === 'milestone' &&
      msRaw !== null &&
      (msRaw as unknown) !== ''
        ? Number(msRaw)
        : null;

    this.state.createTask(
      {
        ...(raw.taskId?.trim() ? { taskId: raw.taskId.trim() } : {}),
        taskName: raw.taskName!.trim(),
        taskType: type,
        parentId: type === 'PHASE' ? null : raw.parentId ?? null,
        startDate: type === 'LEAF_TASK' ? raw.startDate || null : null,
        endDate: type === 'LEAF_TASK' ? raw.endDate || null : null,
        status: raw.status ?? 'NOT_STARTED',
        activePercentage,
        manualMilestonePercentage
      },
      () => this.dialogRef.close(true)
    );
  }

  private defaultParentId(type: TaskType): string | null {
    if (type === 'PHASE') return null;
    if (type === 'TASK_GROUP') {
      return this.data.phases[0]?.taskId ?? null;
    }
    for (const p of this.data.phases) {
      const grp = p.children.find((c) => c.taskType === 'TASK_GROUP');
      if (grp) return grp.taskId;
    }
    return null;
  }
}
