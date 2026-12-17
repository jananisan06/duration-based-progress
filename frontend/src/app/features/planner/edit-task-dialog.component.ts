import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSliderModule } from '@angular/material/slider';
import { TaskProgressNode, TaskStatus } from '../../core/models/progress.models';
import { WorkspaceStateService } from '../../core/services/workspace-state.service';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';

const STATUS_SUGGESTIONS: Record<TaskStatus, number> = {
  NOT_STARTED: 0,
  OPEN: 0,
  IN_PROGRESS: 50,
  COMPLETED: 100,
  CLOSED: 100
};

@Component({
  selector: 'app-edit-task-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    MatSliderModule,
    StatusBadgeComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title class="dialog-title">
      <mat-icon aria-hidden="true">edit_note</mat-icon>
      <span>Update Leaf Task Progress</span>
    </h2>

    <mat-dialog-content class="dialog-content">
      <div class="task-summary">
        <div class="summary-row">
          <span class="id-chip">{{ task.taskId }}</span>
          <strong>{{ task.taskName }}</strong>
        </div>
        <div class="summary-meta">
          <span>Current Status: <app-status-badge [status]="task.status"></app-status-badge></span>
          <span>
            Current Actual:
            <strong>{{ task.actualProgress !== null ? task.actualProgress + '%' : 'N/A' }}</strong>
            ({{ task.actualProgressSource === 'EXPLICIT' ? 'Explicit' : 'Status Fallback' }})
          </span>
        </div>
      </div>

      <form [formGroup]="form" class="edit-form">
        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Task Status</mat-label>
          <mat-select formControlName="status" (selectionChange)="onStatusChange($event.value)">
            @for (opt of statusOptions; track opt.value) {
              <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <div class="pct-control">
          <div class="pct-header">
            <label for="pct-number-input">Actual Progress (%)</label>
            <button
              mat-button
              type="button"
              class="clear-btn"
              (click)="useStatusFallback()"
              title="Clear explicit percentage to use status-based fallback"
            >
              Use Status Fallback
            </button>
          </div>

          <mat-form-field appearance="outline" class="full-width">
            <mat-label>Percentage (0 - 100, leave blank for fallback)</mat-label>
            <input
              id="pct-number-input"
              matInput
              type="number"
              min="0"
              max="100"
              step="1"
              formControlName="activePercentage"
              placeholder="e.g. 65"
            />
            @if (form.controls.activePercentage.hasError('min')) {
              <mat-error>Percentage cannot be less than 0.</mat-error>
            }
            @if (form.controls.activePercentage.hasError('max')) {
              <mat-error>Percentage cannot exceed 100.</mat-error>
            }
          </mat-form-field>

          <mat-slider min="0" max="100" step="5" discrete class="full-width">
            <input
              matSliderThumb
              [value]="sliderValue()"
              (valueChange)="onSliderChange($event)"
              aria-label="Actual progress slider"
            />
          </mat-slider>
        </div>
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
        [disabled]="form.invalid || state.savingTask()"
        (click)="save()"
      >
        <mat-icon aria-hidden="true">save</mat-icon>
        <span>{{ state.savingTask() ? 'Saving...' : 'Save Progress' }}</span>
      </button>
    </mat-dialog-actions>
  `,
  styles: [
    `
      .dialog-title {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 18px;
        font-weight: 700;
      }
      .dialog-content {
        min-width: 380px;
        max-width: 480px;
        padding-top: 8px;
      }
      .task-summary {
        background: #f8fafc;
        border: 1px solid var(--color-border);
        border-radius: 8px;
        padding: 12px 14px;
        margin-bottom: 16px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .summary-row {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .id-chip {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 11px;
        padding: 2px 6px;
        border-radius: 5px;
        background: #e2e8f0;
        color: #1e293b;
        font-weight: 600;
      }
      .summary-meta {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
        font-size: 12.5px;
        color: var(--color-text-secondary);
        align-items: center;
      }
      .edit-form {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .full-width {
        width: 100%;
      }
      .pct-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 4px;
        font-size: 12.5px;
        font-weight: 600;
        color: var(--color-text-secondary);
      }
      .clear-btn {
        font-size: 12px;
      }
      .dialog-actions {
        padding: 12px 24px 18px;
        gap: 8px;
      }
      @media (max-width: 520px) {
        .dialog-content {
          min-width: auto;
        }
      }
    `
  ]
})
export class EditTaskDialogComponent {
  public readonly task = inject<TaskProgressNode>(MAT_DIALOG_DATA);
  public readonly state = inject(WorkspaceStateService);
  private readonly dialogRef = inject(MatDialogRef<EditTaskDialogComponent>);
  private readonly fb = inject(FormBuilder);

  public readonly statusOptions: Array<{ value: TaskStatus; label: string }> = [
    { value: 'NOT_STARTED', label: 'Not Started' },
    { value: 'OPEN', label: 'Open' },
    { value: 'IN_PROGRESS', label: 'In Progress' },
    { value: 'COMPLETED', label: 'Completed' },
    { value: 'CLOSED', label: 'Closed' }
  ];

  public readonly form = this.fb.group({
    status: [this.task.status, Validators.required],
    activePercentage: [
      this.task.activePercentage,
      [Validators.min(0), Validators.max(100)]
    ]
  });

  public sliderValue(): number {
    const val = this.form.controls.activePercentage.value;
    if (typeof val === 'number' && Number.isFinite(val)) {
      return Math.min(100, Math.max(0, val));
    }
    const status = this.form.controls.status.value ?? 'NOT_STARTED';
    return STATUS_SUGGESTIONS[status];
  }

  public onSliderChange(val: number): void {
    this.form.controls.activePercentage.setValue(val);
    this.form.controls.activePercentage.markAsDirty();
  }

  public onStatusChange(newStatus: TaskStatus): void {
    // Auto-suggest typical percentage when status transitions cleanly
    if (newStatus === 'COMPLETED' || newStatus === 'CLOSED') {
      this.form.controls.activePercentage.setValue(100);
    } else if (newStatus === 'NOT_STARTED' || newStatus === 'OPEN') {
      this.form.controls.activePercentage.setValue(0);
    } else if (
      newStatus === 'IN_PROGRESS' &&
      (this.form.controls.activePercentage.value === 0 ||
        this.form.controls.activePercentage.value === 100)
    ) {
      this.form.controls.activePercentage.setValue(50);
    }
  }

  public useStatusFallback(): void {
    this.form.controls.activePercentage.setValue(null);
  }

  public cancel(): void {
    this.dialogRef.close(false);
  }

  public save(): void {
    if (this.form.invalid) return;
    const rawPct = this.form.controls.activePercentage.value;
    const activePercentage =
      rawPct === null || rawPct === undefined || (rawPct as unknown) === ''
        ? null
        : Number(rawPct);

    const status = this.form.controls.status.value ?? this.task.status;

    this.state.updateLeafTask(
      this.task.taskId,
      { status, activePercentage },
      () => this.dialogRef.close(true)
    );
  }
}
