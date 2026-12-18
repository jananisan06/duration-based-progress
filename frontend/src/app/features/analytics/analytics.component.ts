import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { ChartConfiguration } from 'chart.js';
import { WorkspaceStateService } from '../../core/services/workspace-state.service';
import { ChartCanvasComponent } from '../../shared/components/chart-canvas/chart-canvas.component';

@Component({
  selector: 'app-analytics',
  standalone: true,
  imports: [CommonModule, MatIconModule, ChartCanvasComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (state.projectProgress(); as p) {
      <div class="analytics-page">
        <section class="enterprise-card page-header">
          <div>
            <h1>Progress Analytics ({{ p.calculationMethodType === 'milestone' ? 'Milestone-Based' : 'Duration-Based' }})</h1>
            <p>
              Real-time analytical breakdown for <strong>{{ p.projectName }}</strong> as of
              <strong>{{ p.asOfDate }}</strong>
            </p>
          </div>
          <div class="disclaimer-pill">
            <mat-icon aria-hidden="true">info_outline</mat-icon>
            <span>{{ p.actualProgressNote }}</span>
          </div>
        </section>

        @if (p.calculationMethodType === 'milestone' && p.isFinalizedReport === false) {
          <section class="enterprise-card draft-alert" role="alert">
            <mat-icon aria-hidden="true">warning_amber</mat-icon>
            <div>
              <strong>Draft Milestone Configuration Detected:</strong>
              <span>
                Weightages are currently in draft status and do not form a finalized 100% report.
                Charts below display draft estimates until weightages are finalized.
              </span>
            </div>
          </section>
        }

        <section class="charts-grid">
          <div class="enterprise-card chart-card">
            <div class="card-head">
              <h2>
                {{
                  p.calculationMethodType === 'milestone'
                    ? 'Overall Weighted Planned vs Actual Progress'
                    : 'Overall Planned vs Actual Progress'
                }}
              </h2>
              <span>Project-wide aggregate (%)</span>
            </div>
            <app-chart-canvas [config]="overallConfig()" [height]="260"></app-chart-canvas>
          </div>

          <div class="enterprise-card chart-card">
            <div class="card-head">
              <h2>
                {{
                  p.calculationMethodType === 'milestone'
                    ? 'Phase-wise Weighted Contribution (Planned vs Actual)'
                    : 'Phase-wise Planned vs Actual Progress'
                }}
              </h2>
              <span>
                {{
                  p.calculationMethodType === 'milestone'
                    ? 'Weighted project contribution per phase (%)'
                    : 'Comparison across root phases (%)'
                }}
              </span>
            </div>
            <app-chart-canvas [config]="phaseComparisonConfig()" [height]="260"></app-chart-canvas>
          </div>

          <div class="enterprise-card chart-card">
            <div class="card-head">
              <h2>Progress Variance by Phase</h2>
              <span>Actual minus Planned (percentage points)</span>
            </div>
            <app-chart-canvas [config]="phaseVarianceConfig()" [height]="260"></app-chart-canvas>
          </div>

          <div class="enterprise-card chart-card">
            <div class="card-head">
              <h2>
                {{
                  p.calculationMethodType === 'milestone'
                    ? 'Phase Milestone Weightage Distribution'
                    : 'Task Status Distribution'
                }}
              </h2>
              <span>
                {{
                  p.calculationMethodType === 'milestone'
                    ? 'Effective milestone weightage share per phase (%)'
                    : 'Count of leaf tasks by status'
                }}
              </span>
            </div>
            <app-chart-canvas [config]="fourthChartConfig()" [height]="260"></app-chart-canvas>
          </div>

          <div class="enterprise-card chart-card span-two">
            <div class="card-head">
              <h2>Completed vs Pending Leaf Tasks</h2>
              <span>Leaf task execution readiness across the project</span>
            </div>
            <app-chart-canvas [config]="completedVsPendingConfig()" [height]="240"></app-chart-canvas>
          </div>
        </section>
      </div>
    }
  `,
  styles: [
    `
      .analytics-page {
        display: flex;
        flex-direction: column;
        gap: 18px;
      }
      .page-header {
        padding: 18px 22px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 16px;
        flex-wrap: wrap;
      }
      .page-header h1 {
        margin: 0;
        font-size: 19px;
        font-weight: 700;
      }
      .page-header p {
        margin: 4px 0 0;
        font-size: 13px;
        color: var(--color-text-secondary);
      }
      .disclaimer-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 7px 12px;
        border-radius: 8px;
        background: #eff6ff;
        border: 1px solid #bfdbfe;
        font-size: 12px;
        color: #1e40af;
      }
      .disclaimer-pill mat-icon {
        font-size: 16px;
        width: 16px;
        height: 16px;
      }
      .draft-alert {
        padding: 12px 16px;
        display: flex;
        align-items: flex-start;
        gap: 10px;
        background: #fef2f2;
        border-color: #fecaca;
        color: #991b1b;
        font-size: 13px;
      }
      .charts-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 16px;
      }
      .chart-card {
        padding: 18px 20px;
      }
      .span-two {
        grid-column: 1 / -1;
      }
      .card-head {
        margin-bottom: 14px;
      }
      .card-head h2 {
        margin: 0;
        font-size: 15px;
        font-weight: 700;
      }
      .card-head span {
        font-size: 12px;
        color: var(--color-text-muted);
      }
      @media (max-width: 960px) {
        .charts-grid {
          grid-template-columns: 1fr;
        }
      }
    `
  ]
})
export class AnalyticsComponent {
  public readonly state = inject(WorkspaceStateService);

  public readonly overallConfig = computed<ChartConfiguration>(() => {
    const p = this.state.projectProgress();
    return {
      type: 'bar',
      data: {
        labels: ['Planned Progress', 'Actual Progress'],
        datasets: [
          {
            label: 'Percentage (%)',
            data: [p?.plannedProgress ?? 0, p?.actualProgress ?? 0],
            backgroundColor: ['#2563eb', '#0d9488'],
            borderRadius: 6,
            barThickness: 54
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          y: { beginAtZero: true, max: 100, ticks: { callback: (v) => `${v}%` } }
        }
      }
    };
  });

  public readonly phaseComparisonConfig = computed<ChartConfiguration>(() => {
    const phases = this.state.projectProgress()?.phaseSummary ?? [];
    const isMilestone = this.state.projectProgress()?.calculationMethodType === 'milestone';
    return {
      type: 'bar',
      data: {
        labels: phases.map((ph) => ph.taskName),
        datasets: [
          {
            label: isMilestone ? 'Planned Contribution (%)' : 'Planned (%)',
            data: phases.map((ph) => ph.plannedProgress ?? 0),
            backgroundColor: '#2563eb',
            borderRadius: 5
          },
          {
            label: isMilestone ? 'Actual Contribution (%)' : 'Actual (%)',
            data: phases.map((ph) => ph.actualProgress ?? 0),
            backgroundColor: '#0d9488',
            borderRadius: 5
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: { beginAtZero: true, max: 100, ticks: { callback: (v) => `${v}%` } }
        }
      }
    };
  });

  public readonly phaseVarianceConfig = computed<ChartConfiguration>(() => {
    const phases = this.state.projectProgress()?.phaseSummary ?? [];
    return {
      type: 'bar',
      data: {
        labels: phases.map((ph) => ph.taskName),
        datasets: [
          {
            label: 'Variance (pts)',
            data: phases.map((ph) => ph.variance ?? 0),
            backgroundColor: phases.map((ph) =>
              (ph.variance ?? 0) >= 0 ? '#16a34a' : '#dc2626'
            ),
            borderRadius: 5,
            barThickness: 48
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          y: {
            ticks: { callback: (v) => `${v} pts` }
          }
        }
      }
    };
  });

  public readonly fourthChartConfig = computed<ChartConfiguration>(() => {
    const p = this.state.projectProgress();
    if (p?.calculationMethodType === 'milestone') {
      const phases = p.phaseSummary ?? [];
      const palette = ['#2563eb', '#0d9488', '#7c3aed', '#d97706', '#16a34a', '#0284c7'];
      return {
        type: 'doughnut',
        data: {
          labels: phases.map((ph) => ph.taskName),
          datasets: [
            {
              data: phases.map((ph) => ph.effectiveMilestoneWeightage ?? 0),
              backgroundColor: phases.map((_, idx) => palette[idx % palette.length]),
              borderWidth: 2,
              borderColor: '#ffffff'
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'right' } }
        }
      };
    }

    const dist = p?.statusDistribution;
    return {
      type: 'doughnut',
      data: {
        labels: ['Completed', 'Closed', 'In Progress', 'Open', 'Not Started'],
        datasets: [
          {
            data: [
              dist?.COMPLETED ?? 0,
              dist?.CLOSED ?? 0,
              dist?.IN_PROGRESS ?? 0,
              dist?.OPEN ?? 0,
              dist?.NOT_STARTED ?? 0
            ],
            backgroundColor: ['#16a34a', '#15803d', '#d97706', '#94a3b8', '#cbd5e1'],
            borderWidth: 2,
            borderColor: '#ffffff'
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'right' } }
      }
    };
  });

  public readonly completedVsPendingConfig = computed<ChartConfiguration>(() => {
    const p = this.state.projectProgress();
    const completed = p?.completedLeafTaskCount ?? 0;
    const total = p?.leafTaskCount ?? 0;
    const pending = Math.max(0, total - completed);
    return {
      type: 'bar',
      data: {
        labels: ['Leaf Tasks'],
        datasets: [
          {
            label: `Completed (${completed})`,
            data: [completed],
            backgroundColor: '#16a34a',
            borderRadius: 5,
            barThickness: 38
          },
          {
            label: `Pending / In Progress (${pending})`,
            data: [pending],
            backgroundColor: '#d97706',
            borderRadius: 5,
            barThickness: 38
          }
        ]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: { stacked: true, beginAtZero: true },
          y: { stacked: true }
        }
      }
    };
  });
}
