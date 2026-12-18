import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import {
  CalculationMethod,
  MilestoneValidationMode
} from '../../core/models/progress.models';
import { WorkspaceStateService } from '../../core/services/workspace-state.service';

const WEEKDAYS = [
  { idx: 0, label: 'Sun' },
  { idx: 1, label: 'Mon' },
  { idx: 2, label: 'Tue' },
  { idx: 3, label: 'Wed' },
  { idx: 4, label: 'Thu' },
  { idx: 5, label: 'Fri' },
  { idx: 6, label: 'Sat' }
];

function dateRangeValidator(group: AbstractControl): ValidationErrors | null {
  const s = group.get('startDate')?.value as string | null;
  const e = group.get('endDate')?.value as string | null;
  if (s && e && e < s) {
    return { reversedDates: true };
  }
  return null;
}

@Component({
  selector: 'app-create-project-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title class="dialog-title">
      <mat-icon aria-hidden="true">create_new_folder</mat-icon>
      <span>Create New Project</span>
    </h2>

    <mat-dialog-content class="dialog-content">
      <form [formGroup]="form" class="project-form">
        <div class="two-col">
          <mat-form-field appearance="outline">
            <mat-label>Project Name</mat-label>
            <input matInput formControlName="projectName" placeholder="e.g. SAP S/4HANA Rollout Wave 2" />
            @if (form.controls.projectName.hasError('required')) {
              <mat-error>Project name is required.</mat-error>
            }
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Project ID (Optional, auto-generated if blank)</mat-label>
            <input matInput formControlName="projectId" placeholder="e.g. P003" />
            @if (form.controls.projectId.hasError('pattern')) {
              <mat-error>Use 1–64 alphanumeric, _ or - characters.</mat-error>
            }
          </mat-form-field>
        </div>

        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Description</mat-label>
          <textarea matInput rows="2" formControlName="description" placeholder="Scope and workstream summary..."></textarea>
        </mat-form-field>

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

        <div class="three-col">
          <mat-form-field appearance="outline">
            <mat-label>Timezone</mat-label>
            <mat-select formControlName="timezone">
              <mat-option value="Asia/Kolkata">Asia/Kolkata (IST)</mat-option>
              <mat-option value="Asia/Dubai">Asia/Dubai (GST)</mat-option>
              <mat-option value="UTC">UTC</mat-option>
              <mat-option value="Europe/Berlin">Europe/Berlin (CET)</mat-option>
              <mat-option value="America/New_York">America/New_York (EST)</mat-option>
            </mat-select>
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Default Calculation Method</mat-label>
            <mat-select formControlName="defaultCalculationMethod">
              <mat-option value="duration">Duration-Based</mat-option>
              <mat-option value="milestone">Milestone-Based</mat-option>
            </mat-select>
          </mat-form-field>

          @if (form.controls.defaultCalculationMethod.value === 'milestone') {
            <mat-form-field appearance="outline">
              <mat-label>Milestone Validation Mode</mat-label>
              <mat-select formControlName="milestoneValidationMode">
                <mat-option value="STRICT">Strict Mode (Exact 100%)</mat-option>
                <mat-option value="NORMALIZATION">Normalization Mode</mat-option>
                <mat-option value="FLEXIBLE">Flexible Mode (Drafts)</mat-option>
              </mat-select>
            </mat-form-field>
          }
        </div>

        <div class="calendar-section">
          <label class="section-label">Working Weekdays (at least 1 required)</label>
          <div class="weekday-row">
            @for (d of weekdays; track d.idx) {
              <button
                type="button"
                class="wd-toggle"
                [class.selected]="selectedDays().includes(d.idx)"
                (click)="toggleWeekday(d.idx)"
              >
                {{ d.label }}
              </button>
            }
          </div>
          @if (selectedDays().length === 0) {
            <div class="inline-error">Select at least one working weekday.</div>
          }
        </div>

        <div class="calendar-section">
          <label class="section-label" for="holiday-picker">Project Holidays</label>
          <div class="holiday-add-row">
            <input id="holiday-picker" type="date" class="native-date" #holidayInput />
            <button mat-stroked-button type="button" (click)="addHoliday(holidayInput)">
              <mat-icon aria-hidden="true">add</mat-icon>
              <span>Add Holiday</span>
            </button>
          </div>
          @if (holidays().length > 0) {
            <div class="holiday-chips">
              @for (h of holidays(); track h) {
                <span class="holiday-chip">
                  <span>{{ h }}</span>
                  <button type="button" class="remove-chip" (click)="removeHoliday(h)" aria-label="Remove holiday">
                    ×
                  </button>
                </span>
              }
            </div>
          }
        </div>
      </form>
    </mat-dialog-content>

    <mat-dialog-actions align="end" class="dialog-actions">
      <button mat-stroked-button type="button" [disabled]="state.savingProject()" (click)="cancel()">
        Cancel
      </button>
      <button
        mat-flat-button
        color="primary"
        type="button"
        [disabled]="form.invalid || selectedDays().length === 0 || state.savingProject()"
        (click)="save()"
      >
        <mat-icon aria-hidden="true">check</mat-icon>
        <span>{{ state.savingProject() ? 'Creating...' : 'Create Project' }}</span>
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
        min-width: 540px;
        max-width: 680px;
        padding-top: 8px;
      }
      .project-form {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .two-col {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 12px;
      }
      .three-col {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(175px, 1fr));
        gap: 12px;
      }
      .full-width {
        width: 100%;
      }
      .calendar-section {
        border: 1px solid var(--color-border);
        border-radius: 8px;
        padding: 12px;
        background: #f8fafc;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .section-label {
        font-size: 12px;
        font-weight: 600;
        color: var(--color-text-secondary);
      }
      .weekday-row {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .wd-toggle {
        padding: 6px 12px;
        border-radius: 6px;
        border: 1px solid #cbd5e1;
        background: #ffffff;
        font-size: 12.5px;
        font-weight: 600;
        cursor: pointer;
      }
      .wd-toggle.selected {
        background: #2563eb;
        border-color: #2563eb;
        color: #ffffff;
      }
      .holiday-add-row {
        display: flex;
        gap: 8px;
        align-items: center;
      }
      .native-date {
        height: 36px;
        padding: 0 10px;
        border: 1px solid #cbd5e1;
        border-radius: 6px;
        font-family: inherit;
      }
      .holiday-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .holiday-chip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 4px 8px;
        border-radius: 6px;
        background: #fee2e2;
        color: #991b1b;
        font-size: 12px;
        font-weight: 600;
      }
      .remove-chip {
        border: none;
        background: transparent;
        color: #991b1b;
        cursor: pointer;
        font-weight: 700;
        font-size: 14px;
        padding: 0;
      }
      .inline-error {
        color: #b91c1c;
        font-size: 12px;
        font-weight: 600;
      }
      .dialog-actions {
        padding: 12px 24px 18px;
        gap: 8px;
      }
      @media (max-width: 640px) {
        .dialog-content {
          min-width: auto;
        }
        .two-col,
        .three-col {
          grid-template-columns: 1fr;
        }
      }
    `
  ]
})
export class CreateProjectDialogComponent {
  public readonly state = inject(WorkspaceStateService);
  private readonly dialogRef = inject(MatDialogRef<CreateProjectDialogComponent>);
  private readonly fb = inject(FormBuilder);

  public readonly weekdays = WEEKDAYS;
  public readonly selectedDays = signal<number[]>([1, 2, 3, 4, 5]);
  public readonly holidays = signal<string[]>([]);

  public readonly form = this.fb.group(
    {
      projectName: ['', [Validators.required, Validators.maxLength(150)]],
      projectId: ['', [Validators.pattern(/^[A-Za-z0-9_-]{1,64}$/)]],
      description: ['', [Validators.maxLength(1000)]],
      startDate: ['2026-12-01'],
      endDate: ['2027-01-31'],
      timezone: ['Asia/Kolkata', Validators.required],
      defaultCalculationMethod: ['duration' as CalculationMethod, Validators.required],
      milestoneValidationMode: ['STRICT' as MilestoneValidationMode, Validators.required]
    },
    { validators: [dateRangeValidator] }
  );

  public toggleWeekday(dayIdx: number): void {
    this.selectedDays.update((prev) =>
      prev.includes(dayIdx) ? prev.filter((d) => d !== dayIdx) : [...prev, dayIdx].sort((a, b) => a - b)
    );
  }

  public addHoliday(input: HTMLInputElement): void {
    const val = input.value.trim();
    if (!val) return;
    this.holidays.update((prev) => (prev.includes(val) ? prev : [...prev, val].sort()));
    input.value = '';
  }

  public removeHoliday(date: string): void {
    this.holidays.update((prev) => prev.filter((d) => d !== date));
  }

  public cancel(): void {
    this.dialogRef.close(false);
  }

  public save(): void {
    if (this.form.invalid || this.selectedDays().length === 0) return;
    const raw = this.form.getRawValue();
    this.state.createProject(
      {
        projectName: raw.projectName!.trim(),
        ...(raw.projectId?.trim() ? { projectId: raw.projectId.trim() } : {}),
        description: raw.description?.trim() ?? '',
        timezone: raw.timezone ?? 'Asia/Kolkata',
        startDate: raw.startDate || null,
        endDate: raw.endDate || null,
        workingDaysOfWeek: this.selectedDays(),
        holidays: this.holidays(),
        defaultCalculationMethod: raw.defaultCalculationMethod ?? 'duration',
        milestoneValidationMode: raw.milestoneValidationMode ?? 'STRICT'
      },
      () => this.dialogRef.close(true)
    );
  }
}
