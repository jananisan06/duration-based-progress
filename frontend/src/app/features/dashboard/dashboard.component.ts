import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { WorkspaceStateService } from '../../core/services/workspace-state.service';
import { KpiCardComponent } from '../../shared/components/kpi-card/kpi-card.component';
import { ScheduleBadgeComponent } from '../../shared/components/schedule-badge/schedule-badge.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    KpiCardComponent,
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
              <app-schedule-badge [indicator]="p.scheduleIndicator"></app-schedule-badge>
            </div>
            <p class="project-desc">{{ p.description }}</p>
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
              
            </div>
          </div>
          <div class="header-actions">
            <a mat-flat-button color="primary" routerLink="/planner">
              <mat-icon aria-hidden="true">account_tree</mat-icon>
              <span>Open Project Planner</span>
            </a>
          </div>
        </section>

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
            label="Overall Planned"
            [value]="formatPct(p.plannedProgress)"
            [subtitle]="'As of ' + p.asOfDate"
            icon="schedule"
            accent="planned"
          ></app-kpi-card>

          <app-kpi-card
            label="Overall Actual"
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
                      <span class="metric-pill planned-text">Plan: {{ formatPct(task.plannedProgress) }}</span>
                      <span class="metric-pill actual-text">Act: {{ formatPct(task.actualProgress) }}</span>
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
                      <span class="metric-pill actual-text">{{ formatPct(task.actualProgress) }}</span>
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
        gap: 12px;
        flex-wrap: wrap;
      }
      .project-title {
        margin: 0;
        font-size: 20px;
        font-weight: 700;
        color: var(--color-text-primary);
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

  public readonly varianceAccent = computed<'ahead' | 'behind' | 'planned'>(() => {
    const indicator = this.state.projectProgress()?.scheduleIndicator;
    if (indicator === 'AHEAD_OF_SCHEDULE') return 'ahead';
    if (indicator === 'BEHIND_SCHEDULE') return 'behind';
    return 'planned';
  });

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
