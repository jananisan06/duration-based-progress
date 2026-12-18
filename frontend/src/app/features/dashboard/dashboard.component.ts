import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { WorkspaceStateService } from '../../core/services/workspace-state.service';
import { KpiCardComponent } from '../../shared/components/kpi-card/kpi-card.component';
import { ProgressBarComponent } from '../../shared/components/progress-bars/progress-bars.component';
import { ScheduleBadgeComponent } from '../../shared/components/schedule-badge/schedule-badge.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import { CreateProjectDialogComponent } from '../projects/create-project-dialog.component';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    KpiCardComponent,
    ProgressBarComponent,
    ScheduleBadgeComponent,
    StatusBadgeComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (state.loadingProgress() && !state.projectProgress()) {
      <div class="skeleton-grid">
        @for (item of [1, 2, 3, 4, 5, 6]; track item) {
          <div class="enterprise-card skeleton-card">
            <div class="skeleton-line" style="height: 14px; width: 55%;"></div>
            <div class="skeleton-line" style="height: 30px; width: 40%; margin-top: 12px;"></div>
          </div>
        }
      </div>
    } @else if (state.projectProgress(); as p) {
      <div class="dashboard-page">
        <!-- Project Metadata Header -->
        <section class="enterprise-card project-header">
          <div class="header-main">
            <div class="title-line">
              <h1 class="project-title">{{ p.projectName }}</h1>
              <span class="method-pill" [class.milestone]="p.calculationMethodType === 'milestone'">
                {{ p.calculationMethodType === 'milestone' ? 'Milestone-Based' : 'Duration-Based' }}
              </span>
              @if (p.calculationMethodType === 'milestone' && p.milestoneValidationMode) {
                <span class="mode-pill">
                  {{ p.milestoneValidationMode }} Mode · {{ p.milestoneConfigStatus }}
                </span>
              }
              <app-schedule-badge [indicator]="p.scheduleIndicator"></app-schedule-badge>
            </div>
            <p class="project-desc">{{ p.description || 'No project description provided.' }}</p>
            <div class="meta-pills">
              <span class="meta-item">
                <mat-icon aria-hidden="true">date_range</mat-icon>
                Range:
                <strong>{{ p.projectDateRange.startDate || 'N/A' }}</strong> to
                <strong>{{ p.projectDateRange.endDate || 'N/A' }}</strong>
              </span>
              <span class="meta-item">
                <mat-icon aria-hidden="true">event</mat-icon>
                As-Of Date: <strong>{{ p.asOfDate }}</strong>
              </span>
              <span class="meta-item">
                <mat-icon aria-hidden="true">public</mat-icon>
                Timezone: <strong>{{ p.timezone }}</strong>
              </span>
              <span class="meta-item">
                <mat-icon aria-hidden="true">functions</mat-icon>
                Rollup:
                <strong>
                  {{
                    p.calculationMethodType === 'milestone'
                      ? 'Weighted Contribution Sum'
                      : 'Equal-Child Arithmetic Mean'
                  }}
                </strong>
              </span>
            </div>
          </div>
          <div class="header-actions">
            <button mat-stroked-button type="button" (click)="openCreateProject()">
              <mat-icon aria-hidden="true">create_new_folder</mat-icon>
              <span>Create Project</span>
            </button>
            <a mat-flat-button color="primary" routerLink="/planner">
              <mat-icon aria-hidden="true">account_tree</mat-icon>
              <span>Open Project Planner</span>
            </a>
          </div>
        </section>

        @if (p.calculationMethodType === 'milestone' && p.isFinalizedReport === false) {
          <div class="draft-banner enterprise-card" role="alert">
            <mat-icon aria-hidden="true">warning_amber</mat-icon>
            <div>
              <strong>Draft Milestone Configuration (Not Finalized):</strong>
              <span>
                Current weightages do not form a finalized 100% allocation. Values below are draft estimates;
                adjust weightages in the Project Planner to finalize.
              </span>
            </div>
          </div>
        }

        @if ((p.validationWarnings?.length ?? 0) > 0) {
          <div class="warn-banner enterprise-card">
            <mat-icon aria-hidden="true">notifications_active</mat-icon>
            <div class="warn-list">
              <strong>Configuration & Schedule Warnings ({{ p.validationWarnings!.length }}):</strong>
              <ul>
                @for (w of p.validationWarnings!; track w.message) {
                  <li>{{ w.message }}</li>
                }
              </ul>
            </div>
          </div>
        }

        <div class="info-note enterprise-card">
          <mat-icon aria-hidden="true">info</mat-icon>
          <span>
            {{ p.actualProgressNote }}
            <strong>Latest Data Timestamp:</strong> {{ p.actualProgressDataTimestamp | date: 'medium' }}
          </span>
        </div>

        <!-- 6 KPI Cards -->
        <section class="kpi-grid" aria-label="Key Performance Indicators">
          <app-kpi-card
            [label]="p.calculationMethodType === 'milestone' ? 'Planned Weighted Progress' : 'Overall Planned'"
            [value]="formatPct(p.plannedProgress)"
            [subtitle]="'As of ' + p.asOfDate"
            icon="schedule"
            accent="planned"
          ></app-kpi-card>

          <app-kpi-card
            [label]="p.calculationMethodType === 'milestone' ? 'Actual Weighted Progress' : 'Overall Actual'"
            [value]="formatPct(p.actualProgress)"
            subtitle="Latest recorded progress"
            icon="trending_up"
            accent="actual"
          ></app-kpi-card>

          <app-kpi-card
            label="Progress Variance"
            [value]="formatVariance(p.variance)"
            [subtitle]="p.scheduleIndicator.replaceAll('_', ' ')"
            icon="compare_arrows"
            [accent]="varianceAccent()"
          ></app-kpi-card>

          <app-kpi-card
            label="Total Tasks"
            [value]="p.totalTaskCount + ''"
            [subtitle]="p.leafTaskCount + ' executable leaf tasks'"
            icon="format_list_bulleted"
            accent="neutral"
          ></app-kpi-card>

          <app-kpi-card
            label="Completed Leaves"
            [value]="p.completedLeafTaskCount + ' / ' + p.leafTaskCount"
            subtitle="Status Completed/Closed or 100%"
            icon="task_alt"
            accent="ahead"
          ></app-kpi-card>

          <app-kpi-card
            label="Behind Schedule"
            [value]="p.behindScheduleLeafTaskCount + ''"
            subtitle="Leaf tasks with negative variance"
            icon="warning_amber"
            [accent]="p.behindScheduleLeafTaskCount > 0 ? 'behind' : 'ahead'"
          ></app-kpi-card>
        </section>

        <!-- Phase-wise Progress Summary -->
        <section class="enterprise-card table-card">
          <div class="card-header">
            <h2>Phase-wise Progress Summary</h2>
            <span class="card-sub">
              {{
                p.calculationMethodType === 'milestone'
                  ? 'Milestone weightages, individual phase completion, and weighted project contributions'
                  : 'Bottom-up arithmetic mean from immediate child task groups'
              }}
            </span>
          </div>
          @if (p.phaseSummary.length === 0) {
            <p class="empty-msg">
              No phases created yet. Open the Project Planner to create a Phase, Task Group, and Leaf Tasks.
            </p>
          } @else {
            <div class="table-scroll">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Phase</th>
                    @if (p.calculationMethodType === 'milestone') {
                      <th class="num">Effective Weight</th>
                      <th>Planned Completion</th>
                      <th>Actual Completion</th>
                    }
                    <th>{{ p.calculationMethodType === 'milestone' ? 'Planned Contribution' : 'Planned Progress' }}</th>
                    <th>{{ p.calculationMethodType === 'milestone' ? 'Actual Contribution' : 'Actual Progress' }}</th>
                    <th class="num">Variance</th>
                    <th>Schedule Status</th>
                    <th class="num">Completed Leaves</th>
                    <th class="num">Behind Leaves</th>
                  </tr>
                </thead>
                <tbody>
                  @for (phase of p.phaseSummary; track phase.taskId) {
                    <tr>
                      <td>
                        <div class="phase-name">
                          <strong>{{ phase.taskName }}</strong>
                          <span class="id-chip">{{ phase.taskId }}</span>
                        </div>
                      </td>
                      @if (p.calculationMethodType === 'milestone') {
                        <td class="num-cell">{{ formatPct(phase.effectiveMilestoneWeightage) }}</td>
                        <td><app-progress-bar [value]="phase.plannedCompletion ?? null" variant="planned"></app-progress-bar></td>
                        <td><app-progress-bar [value]="phase.actualCompletion ?? null" variant="actual"></app-progress-bar></td>
                      }
                      <td><app-progress-bar [value]="phase.plannedProgress" variant="planned"></app-progress-bar></td>
                      <td><app-progress-bar [value]="phase.actualProgress" variant="actual"></app-progress-bar></td>
                      <td class="num-cell" [class.neg]="(phase.variance ?? 0) < -0.01" [class.pos]="(phase.variance ?? 0) > 0.01">
                        {{ formatVariance(phase.variance) }}
                      </td>
                      <td><app-schedule-badge [indicator]="phase.scheduleIndicator"></app-schedule-badge></td>
                      <td class="num-cell">{{ phase.completedLeafTaskCount }} / {{ phase.leafTaskCount }}</td>
                      <td class="num-cell">{{ phase.behindScheduleLeafTaskCount }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </section>

        <!-- Behind Schedule & Recently Updated Lists -->
        <section class="lists-grid">
          <div class="enterprise-card list-card">
            <div class="card-header">
              <h2>Behind-Schedule Leaf Tasks</h2>
              <span class="card-sub">Sorted by most negative variance</span>
            </div>
            @if (state.behindScheduleLeaves().length === 0) {
              <div class="empty-inline">
                <mat-icon aria-hidden="true">check_circle</mat-icon>
                <span>No tasks are currently behind schedule as of {{ p.asOfDate }}.</span>
              </div>
            } @else {
              <div class="task-list">
                @for (task of state.behindScheduleLeaves(); track task.taskId) {
                  <div class="task-row">
                    <div class="task-row-main">
                      <span class="id-chip">{{ task.taskId }}</span>
                      <strong>{{ task.taskName }}</strong>
                      <span class="task-dates">
                        {{ task.startDate }} → {{ task.endDate }}
                        ({{ task.workingDays?.elapsedWorkingDays ?? 0 }}/{{ task.workingDays?.totalPlannedWorkingDays ?? 0 }} working days)
                      </span>
                    </div>
                    <div class="task-row-metrics">
                      <span class="metric-pill planned-text">
                        Plan: {{ formatPct(p.calculationMethodType === 'milestone' ? task.plannedContribution : task.plannedProgress) }}
                      </span>
                      <span class="metric-pill actual-text">
                        Act: {{ formatPct(p.calculationMethodType === 'milestone' ? task.actualContribution : task.actualProgress) }}
                      </span>
                      <span class="metric-pill neg">{{ formatVariance(task.variance) }}</span>
                    </div>
                  </div>
                }
              </div>
            }
          </div>

          <div class="enterprise-card list-card">
            <div class="card-header">
              <h2>Recently Updated Leaf Tasks</h2>
              <span class="card-sub">Latest recorded actual progress entries</span>
            </div>
            @if (state.recentlyUpdatedLeaves().length === 0) {
              <div class="empty-inline">
                <mat-icon aria-hidden="true">inbox</mat-icon>
                <span>No leaf tasks available.</span>
              </div>
            } @else {
              <div class="task-list">
                @for (task of state.recentlyUpdatedLeaves(); track task.taskId) {
                  <div class="task-row">
                    <div class="task-row-main">
                      <span class="id-chip">{{ task.taskId }}</span>
                      <strong>{{ task.taskName }}</strong>
                      <span class="task-dates">
                        Updated {{ task.updatedAt | date: 'MMM d, y HH:mm' }} ·
                        Source: {{ task.actualProgressSource === 'EXPLICIT' ? 'Explicit %' : 'Status Fallback' }}
                      </span>
                    </div>
                    <div class="task-row-metrics">
                      <app-status-badge [status]="task.status"></app-status-badge>
                      <span class="metric-pill actual-text">
                        {{ formatPct(p.calculationMethodType === 'milestone' ? task.actualCompletion : task.actualProgress) }}
                      </span>
                    </div>
                  </div>
                }
              </div>
            }
          </div>
        </section>
      </div>
    }
  `,
  styles: [
    `
      .dashboard-page {
        display: flex;
        flex-direction: column;
        gap: 18px;
      }
      .skeleton-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
        gap: 16px;
      }
      .skeleton-card {
        padding: 20px;
      }
      .project-header {
        padding: 20px 22px;
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 16px;
        flex-wrap: wrap;
      }
      .title-line {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
      }
      .project-title {
        margin: 0;
        font-size: 20px;
        font-weight: 700;
        color: var(--color-text-primary);
      }
      .method-pill {
        font-size: 11.5px;
        font-weight: 700;
        padding: 3px 10px;
        border-radius: 999px;
        background: #dbeafe;
        color: #1e40af;
      }
      .method-pill.milestone {
        background: #ccfbf1;
        color: #0f766e;
      }
      .mode-pill {
        font-size: 11.5px;
        font-weight: 600;
        padding: 3px 9px;
        border-radius: 999px;
        background: #f1f5f9;
        color: #334155;
      }
      .header-actions {
        display: flex;
        gap: 10px;
        flex-wrap: wrap;
      }
      .project-desc {
        margin: 8px 0 12px;
        color: var(--color-text-secondary);
        font-size: 13.5px;
        max-width: 780px;
      }
      .meta-pills {
        display: flex;
        flex-wrap: wrap;
        gap: 14px;
        font-size: 12.5px;
        color: var(--color-text-secondary);
      }
      .meta-item {
        display: inline-flex;
        align-items: center;
        gap: 5px;
      }
      .meta-item mat-icon {
        font-size: 16px;
        width: 16px;
        height: 16px;
        color: var(--color-planned);
      }
      .draft-banner {
        padding: 12px 16px;
        display: flex;
        align-items: flex-start;
        gap: 10px;
        background: #fef2f2;
        border-color: #fecaca;
        color: #991b1b;
        font-size: 13px;
      }
      .warn-banner {
        padding: 12px 16px;
        display: flex;
        align-items: flex-start;
        gap: 10px;
        background: #fffbeb;
        border-color: #fde68a;
        color: #92400e;
        font-size: 12.5px;
      }
      .warn-list ul {
        margin: 4px 0 0 18px;
        padding: 0;
      }
      .info-note {
        padding: 10px 16px;
        display: flex;
        align-items: center;
        gap: 10px;
        font-size: 12.5px;
        color: var(--color-text-secondary);
        background: #eff6ff;
        border-color: #bfdbfe;
      }
      .info-note mat-icon {
        color: var(--color-planned);
        font-size: 18px;
        width: 18px;
        height: 18px;
        flex-shrink: 0;
      }
      .kpi-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
        gap: 14px;
      }
      .table-card,
      .list-card {
        padding: 18px 20px;
      }
      .card-header {
        margin-bottom: 14px;
      }
      .card-header h2 {
        margin: 0;
        font-size: 15px;
        font-weight: 700;
        color: var(--color-text-primary);
      }
      .card-sub {
        font-size: 12px;
        color: var(--color-text-muted);
      }
      .table-scroll {
        overflow-x: auto;
      }
      .data-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 13px;
      }
      .data-table th {
        text-align: left;
        padding: 10px 12px;
        font-size: 11.5px;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.03em;
        color: var(--color-text-muted);
        border-bottom: 1px solid var(--color-border);
        background: #f8fafc;
        white-space: nowrap;
      }
      .data-table th.num {
        text-align: right;
      }
      .data-table td {
        padding: 12px;
        border-bottom: 1px solid #f1f5f9;
        vertical-align: middle;
        white-space: nowrap;
      }
      .phase-name {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .num-cell {
        text-align: right;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
      }
      .id-chip {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 11px;
        padding: 2px 6px;
        border-radius: 5px;
        background: #f1f5f9;
        color: #334155;
        font-weight: 600;
      }
      .neg {
        color: var(--color-behind);
      }
      .pos {
        color: var(--color-ahead);
      }
      .lists-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 16px;
      }
      .task-list {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .task-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        padding: 10px 12px;
        border: 1px solid #f1f5f9;
        border-radius: 8px;
        background: #f8fafc;
        flex-wrap: wrap;
      }
      .task-row-main {
        display: flex;
        flex-direction: column;
        gap: 3px;
      }
      .task-row-main strong {
        font-size: 13px;
      }
      .task-dates {
        font-size: 11.5px;
        color: var(--color-text-muted);
      }
      .task-row-metrics {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
      .metric-pill {
        font-size: 12px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
      }
      .planned-text {
        color: var(--color-planned);
      }
      .actual-text {
        color: var(--color-actual);
      }
      .empty-msg,
      .empty-inline {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 16px;
        color: var(--color-text-muted);
        font-size: 13px;
      }

      @media (max-width: 1100px) {
        .lists-grid {
          grid-template-columns: 1fr;
        }
      }
    `
  ]
})
export class DashboardComponent {
  public readonly state = inject(WorkspaceStateService);
  private readonly dialog = inject(MatDialog);

  public readonly varianceAccent = computed<'ahead' | 'behind' | 'planned'>(() => {
    const indicator = this.state.projectProgress()?.scheduleIndicator;
    if (indicator === 'AHEAD_OF_SCHEDULE') return 'ahead';
    if (indicator === 'BEHIND_SCHEDULE') return 'behind';
    return 'planned';
  });

  public openCreateProject(): void {
    this.dialog.open(CreateProjectDialogComponent, {
      width: '640px',
      autoFocus: false
    });
  }

  public formatPct(value: number | null | undefined): string {
    if (value === null || value === undefined) return 'N/A';
    return `${value.toFixed(2).replace(/\.00$/, '')}%`;
  }

  public formatVariance(value: number | null | undefined): string {
    if (value === null || value === undefined) return 'N/A';
    const sign = value > 0 ? '+' : '';
    return `${sign}${value.toFixed(2).replace(/\.00$/, '')} pts`;
  }
}
