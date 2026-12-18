import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import {
  AllocationSource,
  MilestoneNodePreview,
  MilestoneSettingsResponse,
  MilestoneValidationMode,
  TaskType
} from '../../core/models/progress.models';
import { WorkspaceStateService } from '../../core/services/workspace-state.service';

interface PreviewRow {
  taskId: string;
  parentId: string | null;
  taskName: string;
  taskType: TaskType;
  depth: number;
  manualWeightage: number | null;
  effectiveWeightage: number;
  allocationSource: AllocationSource;
  siblingManualSum: number;
  parentBudget: number;
}

@Component({
  selector: 'app-configure-weightage-dialog',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatCheckboxModule,
    MatDialogModule,
    MatIconModule,
    MatProgressSpinnerModule
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title class="dialog-title">
      <mat-icon aria-hidden="true">tune</mat-icon>
      <span>Configure Milestone Weightages</span>
    </h2>

    <mat-dialog-content class="dialog-content">
      @if (loading()) {
        <div class="loading-box">
          <mat-spinner diameter="32"></mat-spinner>
          <span>Loading project milestone hierarchy...</span>
        </div>
      } @else if (settings(); as s) {
        <div class="config-controls">
          <div class="mode-group">
            <label for="validation-mode-select">Validation Mode</label>
            <select
              id="validation-mode-select"
              [ngModel]="mode()"
              (ngModelChange)="mode.set($event)"
            >
              <option value="STRICT">Strict Mode (Exact 100% / Parent Equality)</option>
              <option value="NORMALIZATION">Normalization Mode (Proportional Scale)</option>
              <option value="FLEXIBLE">Flexible Mode (Allow Drafts with Warnings)</option>
            </select>
          </div>

          <mat-checkbox [ngModel]="setAsDefault()" (ngModelChange)="setAsDefault.set($event)">
            Use Milestone-Based as project default
          </mat-checkbox>

          <span class="version-pill">Config v{{ s.milestoneConfigVersion }}</span>
        </div>

        @if (preview().errors.length > 0) {
          <div class="alert-box error-box" role="alert">
            <mat-icon aria-hidden="true">error_outline</mat-icon>
            <div>
              <strong>Validation Issues ({{ mode() }} Mode):</strong>
              <ul>
                @for (err of preview().errors; track err) {
                  <li>{{ err }}</li>
                }
              </ul>
            </div>
          </div>
        } @else if (preview().warnings.length > 0) {
          <div class="alert-box warn-box">
            <mat-icon aria-hidden="true">warning_amber</mat-icon>
            <div>
              <strong>Configuration Warnings:</strong>
              <ul>
                @for (warn of preview().warnings; track warn) {
                  <li>{{ warn }}</li>
                }
              </ul>
            </div>
          </div>
        }

        <div class="table-wrap">
          <table class="weight-table">
            <thead>
              <tr>
                <th>Hierarchy Node</th>
                <th>Type</th>
                <th>Manual % (blank = Auto)</th>
                <th class="num">Effective %</th>
                <th>Source</th>
                <th class="num">Parent Remaining</th>
              </tr>
            </thead>
            <tbody>
              @for (row of preview().rows; track row.taskId) {
                <tr [class]="'row-' + row.taskType.toLowerCase()">
                  <td>
                    <div class="node-label" [style.padding-left.px]="row.depth * 20">
                      <span class="id-chip">{{ row.taskId }}</span>
                      <span>{{ row.taskName }}</span>
                    </div>
                  </td>
                  <td>{{ row.taskType.replaceAll('_', ' ') }}</td>
                  <td>
                    <div class="manual-input-cell">
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.5"
                        class="weight-input"
                        [ngModel]="weights()[row.taskId]"
                        (ngModelChange)="setWeight(row.taskId, $event)"
                        placeholder="Auto"
                        [attr.aria-label]="'Manual weightage for ' + row.taskName"
                      />
                      @if (weights()[row.taskId] !== null && weights()[row.taskId] !== undefined) {
                        <button
                          type="button"
                          class="auto-btn"
                          (click)="clearWeight(row.taskId)"
                          title="Switch back to automatic allocation"
                        >
                          Auto
                        </button>
                      }
                    </div>
                  </td>
                  <td class="num">
                    <strong>{{ row.effectiveWeightage.toFixed(2).replace(/\.00$/, '') }}%</strong>
                  </td>
                  <td>
                    <span class="src-pill" [class]="'src-' + row.allocationSource.toLowerCase()">
                      {{ row.allocationSource }}
                    </span>
                  </td>
                  <td class="num">
                    {{ Math.max(0, row.parentBudget - row.siblingManualSum).toFixed(2).replace(/\.00$/, '') }}%
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </mat-dialog-content>

    <mat-dialog-actions align="end" class="dialog-actions">
      <button mat-stroked-button type="button" [disabled]="state.savingSettings()" (click)="cancel()">
        Cancel
      </button>
      <button
        mat-flat-button
        color="primary"
        type="button"
        [disabled]="loading() || state.savingSettings() || (mode() === 'STRICT' && preview().errors.length > 0)"
        (click)="save()"
      >
        <mat-icon aria-hidden="true">save</mat-icon>
        <span>{{ state.savingSettings() ? 'Saving...' : 'Save Configuration' }}</span>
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
        min-width: 760px;
        max-width: 960px;
        max-height: 74vh;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .loading-box {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 32px;
      }
      .config-controls {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 14px;
        flex-wrap: wrap;
        background: #f8fafc;
        border: 1px solid var(--color-border);
        border-radius: 8px;
        padding: 12px 14px;
      }
      .mode-group {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .mode-group label {
        font-size: 12px;
        font-weight: 700;
        color: var(--color-text-secondary);
      }
      .mode-group select {
        height: 34px;
        padding: 0 10px;
        border: 1px solid #cbd5e1;
        border-radius: 6px;
        background: #ffffff;
        font-family: inherit;
        font-size: 13px;
      }
      .version-pill {
        font-size: 11.5px;
        font-weight: 700;
        padding: 3px 8px;
        border-radius: 999px;
        background: #e2e8f0;
        color: #334155;
      }
      .alert-box {
        display: flex;
        gap: 10px;
        padding: 10px 14px;
        border-radius: 8px;
        font-size: 12.5px;
      }
      .alert-box ul {
        margin: 4px 0 0 16px;
        padding: 0;
      }
      .error-box {
        background: #fef2f2;
        border: 1px solid #fecaca;
        color: #991b1b;
      }
      .warn-box {
        background: #fffbeb;
        border: 1px solid #fde68a;
        color: #92400e;
      }
      .table-wrap {
        overflow: auto;
        border: 1px solid var(--color-border);
        border-radius: 8px;
      }
      .weight-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 12.5px;
      }
      .weight-table th {
        background: #f1f5f9;
        padding: 9px 10px;
        text-align: left;
        font-size: 11px;
        text-transform: uppercase;
        color: #334155;
        position: sticky;
        top: 0;
        z-index: 2;
      }
      .weight-table td {
        padding: 8px 10px;
        border-top: 1px solid #f1f5f9;
      }
      .weight-table th.num,
      .weight-table td.num {
        text-align: right;
        font-variant-numeric: tabular-nums;
      }
      .row-phase {
        background: #f8fafc;
        font-weight: 700;
      }
      .row-task_group {
        font-weight: 600;
      }
      .node-label {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .id-chip {
        font-family: ui-monospace, monospace;
        font-size: 11px;
        padding: 1px 5px;
        background: #e2e8f0;
        border-radius: 4px;
      }
      .manual-input-cell {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .weight-input {
        width: 82px;
        height: 30px;
        padding: 0 7px;
        border: 1px solid #cbd5e1;
        border-radius: 6px;
        font-size: 12.5px;
      }
      .auto-btn {
        border: 1px solid #cbd5e1;
        background: #ffffff;
        border-radius: 5px;
        padding: 3px 7px;
        font-size: 11px;
        font-weight: 600;
        cursor: pointer;
        color: #2563eb;
      }
      .src-pill {
        font-size: 10.5px;
        font-weight: 700;
        padding: 2px 6px;
        border-radius: 4px;
      }
      .src-manual {
        background: #dbeafe;
        color: #1d4ed8;
      }
      .src-automatic {
        background: #f1f5f9;
        color: #475569;
      }
      .src-normalized {
        background: #fef3c7;
        color: #b45309;
      }
      .dialog-actions {
        padding: 12px 24px 18px;
        gap: 8px;
      }
      @media (max-width: 820px) {
        .dialog-content {
          min-width: auto;
        }
      }
    `
  ]
})
export class ConfigureWeightageDialogComponent implements OnInit {
  public readonly Math = Math;
  public readonly state = inject(WorkspaceStateService);
  private readonly dialogRef = inject(MatDialogRef<ConfigureWeightageDialogComponent>);

  public readonly loading = signal<boolean>(true);
  public readonly settings = signal<MilestoneSettingsResponse | null>(null);
  public readonly mode = signal<MilestoneValidationMode>('STRICT');
  public readonly setAsDefault = signal<boolean>(true);
  public readonly weights = signal<Record<string, number | null>>({});

  public ngOnInit(): void {
    this.state.fetchMilestoneSettings((loaded) => {
      this.settings.set(loaded);
      this.mode.set(loaded.milestoneValidationMode);
      this.setAsDefault.set(loaded.defaultCalculationMethod === 'milestone');
      this.weights.set({ ...loaded.weights });
      this.loading.set(false);
    });
  }

  public setWeight(taskId: string, rawVal: unknown): void {
    const parsed =
      rawVal === null || rawVal === undefined || rawVal === '' ? null : Number(rawVal);
    this.weights.update((prev) => ({
      ...prev,
      [taskId]: parsed !== null && Number.isFinite(parsed) ? parsed : null
    }));
  }

  public clearWeight(taskId: string): void {
    this.weights.update((prev) => ({ ...prev, [taskId]: null }));
  }

  /**
   * Client-side visual preview only (backend validation on Save remains authoritative).
   */
  public readonly preview = computed<{
    rows: PreviewRow[];
    errors: string[];
    warnings: string[];
  }>(() => {
    const s = this.settings();
    if (!s) return { rows: [], errors: [], warnings: [] };

    const map = this.weights();
    const currentMode = this.mode();
    const rows: PreviewRow[] = [];
    const errors: string[] = [];
    const warnings: string[] = [];
    const eps = 1e-6;

    const processSiblings = (
      nodes: MilestoneNodePreview[],
      parentName: string,
      parentBudget: number,
      depth: number
    ): void => {
      if (nodes.length === 0) return;

      let manualSum = 0;
      const unassigned: MilestoneNodePreview[] = [];
      for (const n of nodes) {
        const m = map[n.taskId];
        if (m !== null && m !== undefined) {
          if (m < 0 || m > 100) {
            errors.push(`${n.taskName}: weightage must be between 0% and 100%.`);
          }
          manualSum += m;
        } else {
          unassigned.push(n);
        }
      }

      const effById = new Map<string, { eff: number; src: AllocationSource }>();

      if (currentMode === 'STRICT') {
        if (manualSum > parentBudget + eps) {
          errors.push(
            `Under "${parentName}": manual sum ${manualSum.toFixed(2)}% exceeds ${parentBudget.toFixed(2)}%.`
          );
        } else if (unassigned.length === 0 && Math.abs(manualSum - parentBudget) > eps) {
          errors.push(
            `Under "${parentName}": manual sum ${manualSum.toFixed(2)}% must equal ${parentBudget.toFixed(2)}%.`
          );
        }
        const auto = unassigned.length > 0 ? Math.max(0, parentBudget - manualSum) / unassigned.length : 0;
        for (const n of nodes) {
          const m = map[n.taskId];
          effById.set(n.taskId, {
            eff: m !== null && m !== undefined ? m : auto,
            src: m !== null && m !== undefined ? 'MANUAL' : 'AUTOMATIC'
          });
        }
      } else if (currentMode === 'NORMALIZATION') {
        if (parentBudget <= eps && manualSum > eps) {
          errors.push(
            `Under "${parentName}": cannot normalize positive children under 0% parent.`
          );
        } else if (unassigned.length === 0 && manualSum <= eps && parentBudget > eps) {
          errors.push(
            `Under "${parentName}": all children are manually 0% under ${parentBudget.toFixed(2)}% parent.`
          );
        }

        if (unassigned.length > 0 && manualSum <= parentBudget + eps) {
          const auto = Math.max(0, parentBudget - manualSum) / unassigned.length;
          for (const n of nodes) {
            const m = map[n.taskId];
            effById.set(n.taskId, {
              eff: m !== null && m !== undefined ? m : auto,
              src: m !== null && m !== undefined ? 'MANUAL' : 'AUTOMATIC'
            });
          }
        } else if (unassigned.length === 0 && Math.abs(manualSum - parentBudget) <= eps) {
          for (const n of nodes) {
            const m = map[n.taskId] ?? 0;
            effById.set(n.taskId, { eff: m, src: 'MANUAL' });
          }
        } else if (manualSum > eps) {
          warnings.push(
            `Under "${parentName}": manual total ${manualSum.toFixed(2)}% will be normalized to ${parentBudget.toFixed(2)}%.`
          );
          for (const n of nodes) {
            const m = map[n.taskId];
            if (m !== null && m !== undefined) {
              effById.set(n.taskId, {
                eff: (m / manualSum) * parentBudget,
                src: 'NORMALIZED'
              });
            } else {
              effById.set(n.taskId, { eff: 0, src: 'AUTOMATIC' });
            }
          }
        } else {
          for (const n of nodes) {
            effById.set(n.taskId, { eff: 0, src: 'MANUAL' });
          }
        }
      } else {
        const auto = unassigned.length > 0 ? Math.max(0, parentBudget - manualSum) / unassigned.length : 0;
        if (manualSum > parentBudget + eps) {
          warnings.push(
            `Draft under "${parentName}": manual sum ${manualSum.toFixed(2)}% exceeds ${parentBudget.toFixed(2)}%.`
          );
        } else if (unassigned.length === 0 && Math.abs(manualSum - parentBudget) > eps) {
          warnings.push(
            `Draft under "${parentName}": manual sum ${manualSum.toFixed(2)}% differs from ${parentBudget.toFixed(2)}%.`
          );
        }
        for (const n of nodes) {
          const m = map[n.taskId];
          effById.set(n.taskId, {
            eff: m !== null && m !== undefined ? m : auto,
            src: m !== null && m !== undefined ? 'MANUAL' : 'AUTOMATIC'
          });
        }
      }

      for (const n of nodes) {
        const res = effById.get(n.taskId)!;
        const m = map[n.taskId] ?? null;
        rows.push({
          taskId: n.taskId,
          parentId: n.parentId,
          taskName: n.taskName,
          taskType: n.taskType,
          depth,
          manualWeightage: m,
          effectiveWeightage: res.eff,
          allocationSource: res.src,
          siblingManualSum: manualSum,
          parentBudget
        });
        if (n.children.length > 0) {
          processSiblings(n.children, n.taskName, res.eff, depth + 1);
        }
      }
    };

    processSiblings(s.hierarchy, 'Project Root', 100, 0);
    return { rows, errors, warnings };
  });

  public cancel(): void {
    this.dialogRef.close(false);
  }

  public save(): void {
    const s = this.settings();
    if (!s) return;

    this.state.saveMilestoneSettings(
      {
        defaultCalculationMethod: this.setAsDefault() ? 'milestone' : 'duration',
        milestoneValidationMode: this.mode(),
        expectedVersion: s.milestoneConfigVersion,
        weights: this.weights()
      },
      () => this.dialogRef.close(true)
    );
  }
}
