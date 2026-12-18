import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  OnInit,
  computed,
  inject,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { CalculationMethod } from '../../core/models/progress.models';
import { WorkspaceStateService } from '../../core/services/workspace-state.service';
import { CreateProjectDialogComponent } from '../../features/projects/create-project-dialog.component';

interface NavItem {
  label: string;
  route: string;
  icon: string;
}

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [
    CommonModule,
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatProgressBarModule,
    MatSelectModule,
    MatTooltipModule
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="app-layout" [class.sidebar-collapsed]="collapsed()">
      @if (mobileMenuOpen()) {
        <div class="mobile-backdrop" (click)="mobileMenuOpen.set(false)"></div>
      }

      <aside class="sidebar" [class.mobile-open]="mobileMenuOpen()">
        <div class="sidebar-brand">
          <div class="brand-mark">
            <mat-icon aria-hidden="true">timeline</mat-icon>
          </div>
          @if (!collapsed()) {
            <div class="brand-text">
              <span class="brand-title">Project Progress</span>
              <span class="brand-subtitle">Enterprise PMO Control</span>
            </div>
          }
        </div>

        <nav class="nav-list" aria-label="Primary Navigation">
          @for (item of navItems; track item.route) {
            <a
              class="nav-item"
              [routerLink]="item.route"
              routerLinkActive="active"
              (click)="mobileMenuOpen.set(false)"
              [matTooltip]="collapsed() ? item.label : ''"
              matTooltipPosition="right"
            >
              <mat-icon class="nav-icon" aria-hidden="true">{{ item.icon }}</mat-icon>
              @if (!collapsed()) {
                <span class="nav-label">{{ item.label }}</span>
              }
            </a>
          }
        </nav>

        <div class="sidebar-footer">
          <button
            type="button"
            class="collapse-btn"
            (click)="toggleCollapse()"
            [attr.aria-label]="collapsed() ? 'Expand sidebar' : 'Collapse sidebar'"
          >
            <mat-icon aria-hidden="true">{{ collapsed() ? 'chevron_right' : 'chevron_left' }}</mat-icon>
            @if (!collapsed()) {
              <span>Collapse Menu</span>
            }
          </button>
        </div>
      </aside>

      <div class="workspace-shell">
        <header class="topbar">
          <div class="topbar-left">
            <button
              mat-icon-button
              type="button"
              class="mobile-menu-btn"
              aria-label="Open navigation menu"
              (click)="mobileMenuOpen.set(!mobileMenuOpen())"
            >
              <mat-icon>menu</mat-icon>
            </button>

            <div class="breadcrumb-block">
              <div class="app-title-row">
                <span class="app-name">Project Progress Management</span>
                <span class="sep">/</span>
                <span class="project-crumb">{{ state.activeProject()?.projectName || 'Loading...' }}</span>
                <span class="sep">/</span>
                <span class="page-crumb">{{ currentPageTitle() }}</span>
              </div>
            </div>
          </div>

          <div class="topbar-controls">
            <div class="control-group">
              <label for="project-select" class="control-label">Project</label>
              <select
                id="project-select"
                class="control-input project-select"
                [value]="state.selectedProjectId()"
                (change)="onProjectChange($event)"
                [disabled]="state.loadingProjects()"
              >
                @for (p of state.projects(); track p.projectId) {
                  <option [value]="p.projectId">{{ p.projectId }} — {{ p.projectName }}</option>
                }
              </select>
            </div>

            <div class="control-group">
              <label for="calc-method-select" class="control-label">Calculation Method</label>
              <select
                id="calc-method-select"
                class="control-input method-select"
                [value]="state.calculationMethod()"
                (change)="onMethodChange($event)"
              >
                <option value="duration">Duration-Based</option>
                <option value="milestone">Milestone-Based</option>
              </select>
            </div>

            <div class="control-group">
              <label for="as-of-date-input" class="control-label">Calculation Date</label>
              <input
                id="as-of-date-input"
                type="date"
                class="control-input date-input"
                [value]="state.asOfDate()"
                (change)="onDateChange($event)"
              />
            </div>

            <button
              mat-flat-button
              color="primary"
              type="button"
              class="create-project-btn"
              (click)="openCreateProject()"
            >
              <mat-icon aria-hidden="true">add</mat-icon>
              <span>Create Project</span>
            </button>

            <button
              mat-stroked-button
              type="button"
              class="refresh-btn"
              (click)="state.refresh()"
              [disabled]="state.loadingProgress()"
              aria-label="Refresh project progress data"
            >
              <mat-icon aria-hidden="true">refresh</mat-icon>
              <span>Refresh</span>
            </button>
          </div>
        </header>

        @if (state.loadingProgress() || state.loadingProjects()) {
          <mat-progress-bar mode="indeterminate" class="top-loader"></mat-progress-bar>
        }

        <main class="main-content">
          @if (state.errorMessage(); as error) {
            <div class="error-banner enterprise-card" role="alert">
              <mat-icon class="error-icon">error_outline</mat-icon>
              <div class="error-text">
                <strong>Unable to load project data</strong>
                <span>{{ error }}</span>
              </div>
              <button mat-flat-button color="primary" type="button" (click)="state.refresh()">
                Retry
              </button>
            </div>
          }

          <router-outlet></router-outlet>
        </main>
      </div>
    </div>
  `,
  styles: [
    `
      .app-layout {
        display: flex;
        min-height: 100vh;
        background: var(--color-bg);
      }
      .sidebar {
        width: 248px;
        flex-shrink: 0;
        background: var(--color-sidebar-bg);
        color: #e2e8f0;
        display: flex;
        flex-direction: column;
        transition: width 200ms ease, transform 200ms ease;
        position: sticky;
        top: 0;
        height: 100vh;
        z-index: 30;
      }
      .sidebar-collapsed .sidebar {
        width: 72px;
      }
      .sidebar-brand {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 18px 16px;
        border-bottom: 1px solid rgba(148, 163, 184, 0.16);
      }
      .brand-mark {
        width: 36px;
        height: 36px;
        border-radius: 9px;
        background: var(--color-sidebar-active);
        color: #ffffff;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .brand-text {
        display: flex;
        flex-direction: column;
        overflow: hidden;
      }
      .brand-title {
        font-size: 13.5px;
        font-weight: 700;
        color: #ffffff;
        white-space: nowrap;
      }
      .brand-subtitle {
        font-size: 11px;
        color: #94a3b8;
        white-space: nowrap;
      }
      .nav-list {
        flex: 1;
        padding: 14px 10px;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .nav-item {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 10px 12px;
        border-radius: 8px;
        color: #cbd5e1;
        text-decoration: none;
        font-size: 13.5px;
        font-weight: 500;
        transition: background-color 150ms ease, color 150ms ease;
      }
      .nav-item:hover {
        background: var(--color-sidebar-hover);
        color: #ffffff;
      }
      .nav-item.active {
        background: var(--color-sidebar-active);
        color: #ffffff;
        font-weight: 600;
      }
      .nav-icon {
        font-size: 20px;
        width: 20px;
        height: 20px;
        flex-shrink: 0;
      }
      .sidebar-collapsed .nav-item {
        justify-content: center;
        padding: 10px;
      }
      .sidebar-footer {
        padding: 12px 10px;
        border-top: 1px solid rgba(148, 163, 184, 0.16);
      }
      .collapse-btn {
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        padding: 9px 10px;
        border: none;
        border-radius: 8px;
        background: rgba(148, 163, 184, 0.1);
        color: #cbd5e1;
        font-size: 12.5px;
        font-weight: 500;
        cursor: pointer;
        transition: background 150ms ease;
      }
      .collapse-btn:hover {
        background: rgba(148, 163, 184, 0.2);
        color: #ffffff;
      }
      .workspace-shell {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
      }
      .topbar {
        position: sticky;
        top: 0;
        z-index: 20;
        background: var(--color-surface);
        border-bottom: 1px solid var(--color-border);
        padding: 10px 24px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 14px;
        flex-wrap: wrap;
      }
      .topbar-left {
        display: flex;
        align-items: center;
        gap: 10px;
        min-width: 0;
      }
      .mobile-menu-btn {
        display: none;
      }
      .app-title-row {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
        font-size: 13px;
      }
      .app-name {
        font-weight: 700;
        color: var(--color-text-primary);
      }
      .sep {
        color: #94a3b8;
      }
      .project-crumb {
        color: var(--color-text-secondary);
        font-weight: 500;
      }
      .page-crumb {
        color: var(--color-planned);
        font-weight: 600;
      }
      .topbar-controls {
        display: flex;
        align-items: flex-end;
        gap: 10px;
        flex-wrap: wrap;
      }
      .control-group {
        display: flex;
        flex-direction: column;
        gap: 3px;
      }
      .control-label {
        font-size: 11px;
        font-weight: 600;
        color: var(--color-text-muted);
        text-transform: uppercase;
        letter-spacing: 0.03em;
      }
      .control-input {
        height: 36px;
        padding: 0 10px;
        border: 1px solid #cbd5e1;
        border-radius: 7px;
        background: #ffffff;
        color: var(--color-text-primary);
        font-family: inherit;
        font-size: 13px;
        font-weight: 500;
      }
      .control-input:focus {
        outline: 2px solid rgba(37, 99, 235, 0.25);
        border-color: var(--color-planned);
      }
      .project-select {
        min-width: 210px;
      }
      .method-select {
        min-width: 155px;
      }
      .create-project-btn,
      .refresh-btn {
        height: 36px;
      }
      .top-loader {
        height: 3px;
      }
      .main-content {
        flex: 1;
        padding: 22px 24px 32px;
        max-width: 1560px;
        width: 100%;
        margin: 0 auto;
      }
      .error-banner {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 14px 18px;
        margin-bottom: 18px;
        border-left: 4px solid var(--color-behind);
        background: #fef2f2;
      }
      .error-icon {
        color: var(--color-behind);
      }
      .error-text {
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 2px;
        font-size: 13px;
      }
      .mobile-backdrop {
        display: none;
      }

      @media (max-width: 960px) {
        .topbar {
          padding: 10px 16px;
        }
        .main-content {
          padding: 16px;
        }
        .mobile-menu-btn {
          display: inline-flex;
        }
        .sidebar {
          position: fixed;
          left: 0;
          top: 0;
          transform: translateX(-100%);
          width: 248px !important;
        }
        .sidebar.mobile-open {
          transform: translateX(0);
        }
        .mobile-backdrop {
          display: block;
          position: fixed;
          inset: 0;
          background: rgba(15, 23, 42, 0.45);
          z-index: 25;
        }
        .sidebar-footer {
          display: none;
        }
      }
    `
  ]
})
export class ShellComponent implements OnInit {
  public readonly state = inject(WorkspaceStateService);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);

  public readonly collapsed = signal<boolean>(false);
  public readonly mobileMenuOpen = signal<boolean>(false);
  private readonly currentUrl = signal<string>(this.router.url);

  public readonly navItems: NavItem[] = [
    { label: 'Project Overview', route: '/overview', icon: 'dashboard' },
    { label: 'Project Planner', route: '/planner', icon: 'account_tree' },
    { label: 'Progress Analytics', route: '/analytics', icon: 'bar_chart' },
    { label: 'Project Calendar', route: '/calendar', icon: 'calendar_month' }
  ];

  public readonly currentPageTitle = computed(() => {
    const url = this.currentUrl();
    const match = this.navItems.find((item) => url.startsWith(item.route));
    return match?.label ?? 'Project Overview';
  });

  public ngOnInit(): void {
    this.state.initialize();
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((event) => {
        this.currentUrl.set(event.urlAfterRedirects);
      });
    this.syncResponsiveCollapse(window.innerWidth);
  }

  @HostListener('window:resize', ['$event'])
  public onResize(event: UIEvent): void {
    const width = (event.target as Window).innerWidth;
    this.syncResponsiveCollapse(width);
  }

  public toggleCollapse(): void {
    this.collapsed.update((c) => !c);
  }

  public onProjectChange(event: Event): void {
    const target = event.target as HTMLSelectElement;
    this.state.selectProject(target.value);
  }

  public onMethodChange(event: Event): void {
    const target = event.target as HTMLSelectElement;
    this.state.changeCalculationMethod(target.value as CalculationMethod);
  }

  public onDateChange(event: Event): void {
    const target = event.target as HTMLInputElement;
    if (target.value) {
      this.state.changeAsOfDate(target.value);
    }
  }

  public openCreateProject(): void {
    this.dialog.open(CreateProjectDialogComponent, {
      width: '640px',
      autoFocus: false
    });
  }

  private syncResponsiveCollapse(width: number): void {
    if (width >= 960 && width < 1200) {
      this.collapsed.set(true);
    } else if (width >= 1200) {
      this.collapsed.set(false);
    }
  }
}
