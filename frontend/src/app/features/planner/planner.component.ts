import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
  computed,
  effect,
  inject,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Subject, debounceTime, distinctUntilChanged, takeUntil } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import {
  ScheduleIndicator,
  TaskProgressNode,
  TaskStatus,
  TaskType
} from '../../core/models/progress.models';
import { WorkspaceStateService } from '../../core/services/workspace-state.service';
import { ProgressBarComponent } from '../../shared/components/progress-bars/progress-bars.component';
import { ScheduleBadgeComponent } from '../../shared/components/schedule-badge/schedule-badge.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import { ConfigureWeightageDialogComponent } from './configure-weightage-dialog.component';
import { CreateTaskDialogComponent } from './create-task-dialog.component';
import { EditTaskDialogComponent } from './edit-task-dialog.component';

export interface FlattenedTreeRow {
  node: TaskProgressNode;
  depth: number;
  hasChildren: boolean;
  isExpanded: boolean;
}

type SortField = 'default' | 'taskName' | 'plannedProgress' | 'actualProgress' | 'variance' | 'startDate';

@Component({
  selector: 'app-planner',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    MatTooltipModule,
    ProgressBarComponent,
    ScheduleBadgeComponent,
    StatusBadgeComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="planner-page">
      <!-- Toolbar & Creation Actions -->
      <section class="enterprise-card toolbar-card">
        <div class="toolbar-top">
          <div>
            <div class="title-row">
              <h1 class="page-title">Hierarchical Project Planner</h1>
              <span class="method-chip" [class.milestone]="isMilestoneMode()">
                {{ isMilestoneMode() ? 'Milestone-Based' : 'Duration-Based' }}
              </span>
              @if (isMilestoneMode() && state.projectProgress()?.milestoneValidationMode) {
                <span class="mode-chip">
                  {{ state.projectProgress()?.milestoneValidationMode }} Mode ·
                  {{ state.projectProgress()?.milestoneConfigStatus }}
                </span>
              }
            </div>
            <p class="page-sub">
              {{
                isMilestoneMode()
                  ? 'Top-down weightage distribution and bottom-up weighted contribution rollup'
                  : 'Bottom-up equal-child arithmetic mean across Phases, Task Groups, and Leaf Tasks'
              }} (as of {{ state.asOfDate() }})
            </p>
          </div>
          <div class="toolbar-actions">
            <button mat-flat-button color="primary" type="button" (click)="openCreateTask('PHASE')">
              <mat-icon aria-hidden="true">create_new_folder</mat-icon>
              <span>Create Phase</span>
            </button>
            <button mat-stroked-button color="primary" type="button" (click)="openCreateTask('TASK_GROUP')">
              <mat-icon aria-hidden="true">workspaces</mat-icon>
              <span>Create Task Group</span>
            </button>
            <button mat-stroked-button color="primary" type="button" (click)="openCreateTask('LEAF_TASK')">
              <mat-icon aria-hidden="true">add_task</mat-icon>
              <span>Create Leaf Task</span>
            </button>
            @if (isMilestoneMode()) {
              <button mat-stroked-button type="button" (click)="openConfigureWeightage()">
                <mat-icon aria-hidden="true">tune</mat-icon>
                <span>Configure Weightage</span>
              </button>
            }
            <button mat-stroked-button type="button" (click)="expandAll()">
              <mat-icon aria-hidden="true">unfold_more</mat-icon>
              <span>Expand All</span>
            </button>
            <button mat-stroked-button type="button" (click)="collapseAll()">
              <mat-icon aria-hidden="true">unfold_less</mat-icon>
              <span>Collapse All</span>
            </button>
          </div>
        </div>

        @if (isMilestoneMode() && (state.projectProgress()?.validationWarnings?.length ?? 0) > 0) {
          <div class="planner-warning-bar" role="alert">
            <mat-icon aria-hidden="true">warning_amber</mat-icon>
            <div>
              <strong>Milestone & Schedule Warnings:</strong>
              @for (w of state.projectProgress()!.validationWarnings!; track w.message) {
                <span class="warn-item">{{ w.message }}</span>
              }
            </div>
          </div>
        }

        <div class="filters-row">
          <div class="filter-field search-field">
            <label for="planner-search">Search Task ID or Name</label>
            <div class="input-with-icon">
              <mat-icon aria-hidden="true">search</mat-icon>
              <input
                id="planner-search"
                type="text"
                [formControl]="searchControl"
                placeholder="e.g. T006 or Finance..."
              />
            </div>
          </div>

          <div class="filter-field">
            <label for="phase-filter">Phase</label>
            <select
              id="phase-filter"
              [value]="selectedPhaseId()"
              (change)="onPhaseFilterChange($event)"
            >
              <option value="ALL">All Phases</option>
              @for (ph of phases(); track ph.taskId) {
                <option [value]="ph.taskId">{{ ph.taskName }}</option>
              }
            </select>
          </div>

          <div class="filter-field">
            <label for="status-filter">Task Status</label>
            <select
              id="status-filter"
              [value]="selectedStatus()"
              (change)="onStatusFilterChange($event)"
            >
              <option value="ALL">All Statuses</option>
              <option value="NOT_STARTED">Not Started</option>
              <option value="OPEN">Open</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="COMPLETED">Completed</option>
              <option value="CLOSED">Closed</option>
            </select>
          </div>

          <div class="filter-field">
            <label for="indicator-filter">Schedule Indicator</label>
            <select
              id="indicator-filter"
              [value]="selectedIndicator()"
              (change)="onIndicatorFilterChange($event)"
            >
              <option value="ALL">All Indicators</option>
              <option value="AHEAD_OF_SCHEDULE">Ahead of Schedule</option>
              <option value="ON_TRACK">On Track</option>
              <option value="BEHIND_SCHEDULE">Behind Schedule</option>
              <option value="NOT_APPLICABLE">Not Applicable</option>
            </select>
          </div>

          <div class="filter-field">
            <label for="sort-select">Hierarchy-Safe Sort</label>
            <select id="sort-select" [value]="sortField()" (change)="onSortChange($event)">
              <option value="default">Default Hierarchy Order</option>
              <option value="taskName">Task Name (A–Z)</option>
              <option value="plannedProgress">Planned % (High–Low)</option>
              <option value="actualProgress">Actual % (High–Low)</option>
              <option value="variance">Variance (Low–High)</option>
              <option value="startDate">Start Date (Earliest)</option>
            </select>
          </div>

          @if (hasActiveFilters()) {
            <button mat-button type="button" class="clear-filters-btn" (click)="clearFilters()">
              Clear Filters
            </button>
          }
        </div>
      </section>

      <!-- Tree Table -->
      <section class="enterprise-card table-container">
        @if (state.loadingProgress() && !state.projectProgress()) {
          <div class="skeleton-rows">
            @for (r of [1, 2, 3, 4, 5, 6]; track r) {
              <div class="skeleton-line" style="height: 36px; width: 100%;"></div>
            }
          </div>
        } @else if (visibleRows().length === 0) {
          <div class="empty-state">
            <mat-icon aria-hidden="true">account_tree</mat-icon>
            <h3>No tasks found</h3>
            <p>
              {{
                hasActiveFilters()
                  ? 'Try adjusting your search query or active filters.'
                  : 'Create your first Phase to start planning this project.'
              }}
            </p>
            @if (hasActiveFilters()) {
              <button mat-stroked-button type="button" (click)="clearFilters()">Reset Filters</button>
            } @else {
              <button mat-flat-button color="primary" type="button" (click)="openCreateTask('PHASE')">
                Create First Phase
              </button>
            }
          </div>
        } @else {
          <div class="table-scroll">
            <table class="planner-table" aria-label="Hierarchical Project Planner">
              <thead>
                <tr>
                  <th class="sticky-id">Task ID</th>
                  <th class="sticky-name col-name">Task Name</th>
                  <th>Task Type</th>
                  <th>Start Date</th>
                  <th>End Date</th>
                  <th class="num">Total Days</th>
                  <th class="num">Elapsed Days</th>

                  @if (isMilestoneMode()) {
                    <th class="num">Manual Wt %</th>
                    <th class="num">Effective Wt %</th>
                    <th>Source</th>
                    <th>Plan Compl %</th>
                    <th>Act Compl %</th>
                    <th class="num">Plan Contrib %</th>
                    <th class="num">Act Contrib %</th>
                  } @else {
                    <th>Planned Progress</th>
                    <th>Actual Progress</th>
                  }

                  <th class="num">Variance</th>
                  <th>Status</th>
                  <th>Schedule Indicator</th>
                  <th class="col-actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (row of visibleRows(); track row.node.taskId) {
                  <tr [class]="'row-' + row.node.taskType.toLowerCase()">
                    <td class="sticky-id">
                      <span class="id-chip">{{ row.node.taskId }}</span>
                    </td>

                    <td class="sticky-name col-name">
                      <div class="tree-cell" [style.padding-left.px]="row.depth * 20">
                        @if (row.hasChildren) {
                          <button
                            type="button"
                            class="expand-btn"
                            (click)="toggleNode(row.node.taskId)"
                            [attr.aria-expanded]="row.isExpanded"
                            [attr.aria-label]="(row.isExpanded ? 'Collapse ' : 'Expand ') + row.node.taskName"
                          >
                            <mat-icon aria-hidden="true">
                              {{ row.isExpanded ? 'expand_more' : 'chevron_right' }}
                            </mat-icon>
                          </button>
                        } @else {
                          <span class="leaf-spacer"></span>
                        }

                        <mat-icon class="type-icon" [class]="'icon-' + row.node.taskType.toLowerCase()" aria-hidden="true">
                          {{ getTaskTypeIcon(row.node.taskType) }}
                        </mat-icon>

                        <span class="task-name-text">{{ row.node.taskName }}</span>

                        @if ((row.node.dateWarnings?.length ?? 0) > 0) {
                          <mat-icon
                            class="date-warn-icon"
                            [matTooltip]="row.node.dateWarnings!.join(' ')"
                          >
                            schedule
                          </mat-icon>
                        }
                      </div>
                    </td>

                    <td>
                      <span class="type-pill" [class]="'pill-' + row.node.taskType.toLowerCase()">
                        {{ formatTaskType(row.node.taskType) }}
                      </span>
                    </td>

                    <td class="date-cell">{{ row.node.startDate || '—' }}</td>
                    <td class="date-cell">{{ row.node.endDate || '—' }}</td>

                    <td class="num">
                      {{ row.node.workingDays?.totalPlannedWorkingDays ?? '—' }}
                    </td>
                    <td class="num">
                      {{ row.node.workingDays?.elapsedWorkingDays ?? '—' }}
                    </td>

                    @if (isMilestoneMode()) {
                      <td class="num">
                        {{ row.node.manualMilestoneWeightage !== null && row.node.manualMilestoneWeightage !== undefined ? formatPct(row.node.manualMilestoneWeightage) : 'Auto' }}
                      </td>
                      <td class="num">
                        <strong>{{ formatPct(row.node.effectiveMilestoneWeightage) }}</strong>
                      </td>
                      <td>
                        <span class="src-pill" [class]="'src-' + (row.node.allocationSource || 'automatic').toLowerCase()">
                          {{ row.node.allocationSource || 'AUTOMATIC' }}
                        </span>
                      </td>
                      <td>
                        <app-progress-bar [value]="row.node.plannedCompletion ?? null" variant="planned"></app-progress-bar>
                      </td>
                      <td>
                        <app-progress-bar [value]="row.node.actualCompletion ?? null" variant="actual"></app-progress-bar>
                      </td>
                      <td class="num planned-num">{{ formatPct(row.node.plannedContribution) }}</td>
                      <td class="num actual-num">{{ formatPct(row.node.actualContribution) }}</td>
                    } @else {
                      <td>
                        <app-progress-bar [value]="row.node.plannedProgress" variant="planned"></app-progress-bar>
                      </td>
                      <td>
                        <app-progress-bar [value]="row.node.actualProgress" variant="actual"></app-progress-bar>
                      </td>
                    }

                    <td
                      class="num variance-cell"
                      [class.neg]="(row.node.variance ?? 0) < -0.01"
                      [class.pos]="(row.node.variance ?? 0) > 0.01"
                    >
                      {{ formatVariance(row.node.variance) }}
                    </td>

                    <td>
                      <app-status-badge [status]="row.node.status"></app-status-badge>
                    </td>

                    <td>
                      <app-schedule-badge [indicator]="row.node.scheduleIndicator"></app-schedule-badge>
                    </td>

                    <td class="col-actions">
                      @if (row.node.taskType === 'LEAF_TASK') {
                        <button
                          mat-stroked-button
                          color="primary"
                          type="button"
                          class="edit-btn"
                          (click)="openEditDialog(row.node)"
                          [attr.aria-label]="'Edit progress for ' + row.node.taskName"
                        >
                          <mat-icon aria-hidden="true">edit</mat-icon>
                          <span>Edit</span>
                        </button>
                      } @else {
                        <span
                          class="readonly-tag"
                          [matTooltip]="isMilestoneMode() ? 'Sum of immediate children contributions' : 'Calculated automatically as arithmetic mean of immediate children'"
                        >
                          <mat-icon aria-hidden="true">lock_outline</mat-icon>
                          <span>Calculated</span>
                        </span>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>
    </div>
  `,
  styles: [
    `
      .planner-page {
        display: flex;
        flex-direction: column;
        gap: 16px;
      }
      .toolbar-card {
        padding: 18px 20px;
        display: flex;
        flex-direction: column;
        gap: 14px;
      }
      .toolbar-top {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 12px;
        flex-wrap: wrap;
      }
      .title-row {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
      .page-title {
        margin: 0;
        font-size: 19px;
        font-weight: 700;
      }
      .method-chip {
        font-size: 11px;
        font-weight: 700;
        padding: 2px 9px;
        border-radius: 999px;
        background: #dbeafe;
        color: #1e40af;
      }
      .method-chip.milestone {
        background: #ccfbf1;
        color: #0f766e;
      }
      .mode-chip {
        font-size: 11px;
        font-weight: 600;
        padding: 2px 8px;
        border-radius: 999px;
        background: #f1f5f9;
        color: #334155;
      }
      .page-sub {
        margin: 4px 0 0;
        font-size: 13px;
        color: var(--color-text-secondary);
      }
      .toolbar-actions {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
      }
      .planner-warning-bar {
        display: flex;
        align-items: flex-start;
        gap: 8px;
        padding: 10px 14px;
        border-radius: 8px;
        background: #fffbeb;
        border: 1px solid #fde68a;
        color: #92400e;
        font-size: 12.5px;
      }
      .warn-item {
        display: block;
        margin-top: 2px;
      }
      .filters-row {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
        align-items: flex-end;
      }
      .filter-field {
        display: flex;
        flex-direction: column;
        gap: 4px;
        min-width: 155px;
      }
      .search-field {
        flex: 1;
        min-width: 210px;
      }
      .filter-field label {
        font-size: 11px;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.03em;
        color: var(--color-text-muted);
      }
      .filter-field select,
      .input-with-icon input {
        height: 36px;
        border: 1px solid #cbd5e1;
        border-radius: 7px;
        padding: 0 10px;
        font-family: inherit;
        font-size: 13px;
        background: #ffffff;
        color: var(--color-text-primary);
      }
      .input-with-icon {
        position: relative;
        display: flex;
        align-items: center;
      }
      .input-with-icon mat-icon {
        position: absolute;
        left: 9px;
        font-size: 18px;
        width: 18px;
        height: 18px;
        color: var(--color-text-muted);
      }
      .input-with-icon input {
        width: 100%;
        padding-left: 32px;
      }
      .clear-filters-btn {
        height: 36px;
      }

      .table-container {
        overflow: hidden;
      }
      .skeleton-rows {
        padding: 20px;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .empty-state {
        padding: 48px 20px;
        text-align: center;
        color: var(--color-text-secondary);
      }
      .empty-state mat-icon {
        font-size: 40px;
        width: 40px;
        height: 40px;
        color: var(--color-text-muted);
      }
      .table-scroll {
        overflow: auto;
        max-height: calc(100vh - 280px);
      }
      .planner-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 13px;
      }
      .planner-table thead th {
        position: sticky;
        top: 0;
        z-index: 5;
        background: #f1f5f9;
        color: #334155;
        font-size: 11px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.03em;
        padding: 11px 10px;
        text-align: left;
        border-bottom: 1px solid var(--color-border);
        white-space: nowrap;
      }
      .planner-table td {
        padding: 10px;
        border-bottom: 1px solid #f1f5f9;
        vertical-align: middle;
        white-space: nowrap;
      }
      .planner-table th.num,
      .planner-table td.num {
        text-align: right;
        font-variant-numeric: tabular-nums;
      }
      .sticky-id {
        position: sticky;
        left: 0;
        z-index: 3;
        background: inherit;
        min-width: 72px;
      }
      .planner-table thead th.sticky-id {
        z-index: 7;
      }
      .row-phase {
        background: #f8fafc;
        font-weight: 700;
      }
      .row-phase .task-name-text {
        color: #0f172a;
        font-size: 13.5px;
      }
      .row-task_group {
        background: #ffffff;
        font-weight: 600;
      }
      .row-leaf_task {
        background: #ffffff;
      }
      .planner-table tbody tr:hover {
        background: #eff6ff;
      }
      .tree-cell {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 230px;
      }
      .expand-btn {
        width: 24px;
        height: 24px;
        border: 1px solid #cbd5e1;
        border-radius: 5px;
        background: #ffffff;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        padding: 0;
        color: #334155;
      }
      .expand-btn:hover {
        background: #e2e8f0;
      }
      .expand-btn mat-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
      }
      .leaf-spacer {
        width: 24px;
        display: inline-block;
      }
      .type-icon {
        font-size: 17px;
        width: 17px;
        height: 17px;
      }
      .icon-phase {
        color: #1e40af;
      }
      .icon-task_group {
        color: #0f766e;
      }
      .icon-leaf_task {
        color: #64748b;
      }
      .date-warn-icon {
        font-size: 16px;
        width: 16px;
        height: 16px;
        color: #d97706;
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
      .type-pill {
        font-size: 11px;
        font-weight: 600;
        padding: 2px 7px;
        border-radius: 5px;
      }
      .pill-phase {
        background: #dbeafe;
        color: #1e40af;
      }
      .pill-task_group {
        background: #ccfbf1;
        color: #115e59;
      }
      .pill-leaf_task {
        background: #f1f5f9;
        color: #475569;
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
      .planned-num {
        color: var(--color-planned);
        font-weight: 600;
      }
      .actual-num {
        color: var(--color-actual);
        font-weight: 600;
      }
      .date-cell {
        color: var(--color-text-secondary);
        font-variant-numeric: tabular-nums;
      }
      .variance-cell {
        font-weight: 700;
      }
      .neg {
        color: var(--color-behind);
      }
      .pos {
        color: var(--color-ahead);
      }
      .edit-btn {
        height: 30px;
        line-height: 28px;
        font-size: 12px;
        padding: 0 10px;
      }
      .edit-btn mat-icon {
        font-size: 15px;
        width: 15px;
        height: 15px;
        margin-right: 4px;
      }
      .readonly-tag {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-size: 11.5px;
        color: var(--color-text-muted);
      }
      .readonly-tag mat-icon {
        font-size: 14px;
        width: 14px;
        height: 14px;
      }
    `
  ]
})
export class PlannerComponent implements OnInit, OnDestroy {
  public readonly state = inject(WorkspaceStateService);
  private readonly dialog = inject(MatDialog);

  public readonly searchControl = new FormControl<string>('', { nonNullable: true });
  public readonly searchQuery = signal<string>('');
  public readonly selectedPhaseId = signal<string>('ALL');
  public readonly selectedStatus = signal<TaskStatus | 'ALL'>('ALL');
  public readonly selectedIndicator = signal<ScheduleIndicator | 'ALL'>('ALL');
  public readonly sortField = signal<SortField>('default');
  public readonly expandedIds = signal<Set<string>>(new Set());

  private lastExpandedProjectId = '';
  private readonly destroy$ = new Subject<void>();

  public readonly isMilestoneMode = computed(
    () => this.state.calculationMethod() === 'milestone'
  );
  public readonly phases = computed(() => this.state.projectProgress()?.tasks ?? []);

  public readonly hasActiveFilters = computed(
    () =>
      this.searchQuery().trim().length > 0 ||
      this.selectedPhaseId() !== 'ALL' ||
      this.selectedStatus() !== 'ALL' ||
      this.selectedIndicator() !== 'ALL'
  );

  constructor() {
    // Expand all parent nodes when a project loads for the first time,
    // while preserving user collapse state across edits on the same project.
    effect(() => {
      const progress = this.state.projectProgress();
      if (!progress) return;

      if (progress.projectId !== this.lastExpandedProjectId) {
        this.lastExpandedProjectId = progress.projectId;
        this.expandedIds.set(this.collectAllParentIds(progress.tasks));
      }
    });
  }

  public ngOnInit(): void {
    this.searchControl.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntil(this.destroy$))
      .subscribe((value) => {
        this.searchQuery.set(value.trim().toLowerCase());
      });
  }

  public ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  public readonly visibleRows = computed<FlattenedTreeRow[]>(() => {
    const progress = this.state.projectProgress();
    if (!progress) return [];

    const phaseFilter = this.selectedPhaseId();
    const roots =
      phaseFilter === 'ALL'
        ? progress.tasks
        : progress.tasks.filter((t) => t.taskId === phaseFilter);

    const filtering = this.hasActiveFilters();
    const filteredTree = filtering ? this.filterTreePreservingAncestors(roots) : roots;
    const sortedTree = this.sortTreePreservingHierarchy(filteredTree, this.sortField());

    const expanded = this.expandedIds();
    const rows: FlattenedTreeRow[] = [];

    const walk = (nodes: TaskProgressNode[], depth: number): void => {
      for (const node of nodes) {
        const hasChildren = node.children.length > 0;
        const isExpanded = filtering ? true : expanded.has(node.taskId);
        rows.push({ node, depth, hasChildren, isExpanded });
        if (hasChildren && isExpanded) {
          walk(node.children, depth + 1);
        }
      }
    };

    walk(sortedTree, 0);
    return rows;
  });

  public toggleNode(taskId: string): void {
    this.expandedIds.update((prev) => {
      const next = new Set(prev);
      if (next.has(taskId)) {
        next.delete(taskId);
      } else {
        next.add(taskId);
      }
      return next;
    });
  }

  public expandAll(): void {
    const roots = this.state.projectProgress()?.tasks ?? [];
    this.expandedIds.set(this.collectAllParentIds(roots));
  }

  public collapseAll(): void {
    this.expandedIds.set(new Set());
  }

  public onPhaseFilterChange(event: Event): void {
    this.selectedPhaseId.set((event.target as HTMLSelectElement).value);
  }

  public onStatusFilterChange(event: Event): void {
    this.selectedStatus.set((event.target as HTMLSelectElement).value as TaskStatus | 'ALL');
  }

  public onIndicatorFilterChange(event: Event): void {
    this.selectedIndicator.set(
      (event.target as HTMLSelectElement).value as ScheduleIndicator | 'ALL'
    );
  }

  public onSortChange(event: Event): void {
    this.sortField.set((event.target as HTMLSelectElement).value as SortField);
  }

  public clearFilters(): void {
    this.searchControl.setValue('');
    this.searchQuery.set('');
    this.selectedPhaseId.set('ALL');
    this.selectedStatus.set('ALL');
    this.selectedIndicator.set('ALL');
  }

  public openCreateTask(initialTaskType: TaskType): void {
    const ref = this.dialog.open(CreateTaskDialogComponent, {
      data: {
        initialTaskType,
        phases: this.phases()
      },
      width: '540px',
      autoFocus: false
    });
    ref.afterClosed().subscribe((created) => {
      if (created) {
        const roots = this.state.projectProgress()?.tasks ?? [];
        this.expandedIds.set(this.collectAllParentIds(roots));
      }
    });
  }

  public openConfigureWeightage(): void {
    this.dialog.open(ConfigureWeightageDialogComponent, {
      width: '880px',
      maxWidth: '96vw',
      autoFocus: false
    });
  }

  public openEditDialog(node: TaskProgressNode): void {
    if (node.taskType !== 'LEAF_TASK') return;
    this.dialog.open(EditTaskDialogComponent, {
      data: node,
      width: '460px',
      autoFocus: false
    });
  }

  public getTaskTypeIcon(type: TaskProgressNode['taskType']): string {
    switch (type) {
      case 'PHASE':
        return 'folder_special';
      case 'TASK_GROUP':
        return 'workspaces';
      default:
        return 'check_box_outline_blank';
    }
  }

  public formatTaskType(type: TaskProgressNode['taskType']): string {
    switch (type) {
      case 'PHASE':
        return 'Phase';
      case 'TASK_GROUP':
        return 'Task Group';
      default:
        return 'Leaf Task';
    }
  }

  public formatPct(value: number | null | undefined): string {
    if (value === null || value === undefined) return 'N/A';
    return `${value.toFixed(2).replace(/\.00$/, '')}%`;
  }

  public formatVariance(value: number | null): string {
    if (value === null) return '—';
    const sign = value > 0 ? '+' : '';
    return `${sign}${value.toFixed(2).replace(/\.00$/, '')}%`;
  }

  private collectAllParentIds(nodes: TaskProgressNode[]): Set<string> {
    const ids = new Set<string>();
    const stack = [...nodes];
    while (stack.length > 0) {
      const current = stack.pop()!;
      if (current.children.length > 0) {
        ids.add(current.taskId);
        stack.push(...current.children);
      }
    }
    return ids;
  }

  private filterTreePreservingAncestors(nodes: TaskProgressNode[]): TaskProgressNode[] {
    const q = this.searchQuery();
    const status = this.selectedStatus();
    const indicator = this.selectedIndicator();

    const matchesNode = (node: TaskProgressNode): boolean => {
      const matchesSearch =
        !q ||
        node.taskName.toLowerCase().includes(q) ||
        node.taskId.toLowerCase().includes(q);
      const matchesStatus = status === 'ALL' || node.status === status;
      const matchesIndicator = indicator === 'ALL' || node.scheduleIndicator === indicator;
      return matchesSearch && matchesStatus && matchesIndicator;
    };

    const filterRec = (items: TaskProgressNode[]): TaskProgressNode[] => {
      const result: TaskProgressNode[] = [];
      for (const item of items) {
        const filteredChildren = filterRec(item.children);
        if (matchesNode(item) || filteredChildren.length > 0) {
          result.push({ ...item, children: filteredChildren });
        }
      }
      return result;
    };

    return filterRec(nodes);
  }

  private sortTreePreservingHierarchy(
    nodes: TaskProgressNode[],
    field: SortField
  ): TaskProgressNode[] {
    if (field === 'default') return nodes;

    const compare = (a: TaskProgressNode, b: TaskProgressNode): number => {
      switch (field) {
        case 'taskName':
          return a.taskName.localeCompare(b.taskName);
        case 'plannedProgress':
          return (b.plannedProgress ?? -1) - (a.plannedProgress ?? -1);
        case 'actualProgress':
          return (b.actualProgress ?? -1) - (a.actualProgress ?? -1);
        case 'variance':
          return (a.variance ?? 999) - (b.variance ?? 999);
        case 'startDate':
          return (a.startDate ?? '9999-12-31').localeCompare(b.startDate ?? '9999-12-31');
        default:
          return 0;
      }
    };

    return [...nodes]
      .sort(compare)
      .map((n) => ({
        ...n,
        children: this.sortTreePreservingHierarchy(n.children, field)
      }));
  }
}
