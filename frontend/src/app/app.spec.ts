import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { WorkspaceStateService } from './core/services/workspace-state.service';
import { PlannerComponent } from './features/planner/planner.component';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App, PlannerComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();
  });

  it('should create the application shell', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render the enterprise application heading, calculation method selector, and Create Project button', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Project Progress Management');
    expect(compiled.textContent).toContain('Calculation Method');
    expect(compiled.textContent).toContain('Create Project');
  });

  it('should switch calculation method cleanly in WorkspaceStateService', () => {
    const state = TestBed.inject(WorkspaceStateService);
    expect(state.calculationMethod()).toBe('duration');
    state.changeCalculationMethod('milestone');
    expect(state.calculationMethod()).toBe('milestone');
  });

  it('should display Configure Weightage button only in Milestone-Based mode and hide milestone controls in Duration-Based mode', () => {
    const state = TestBed.inject(WorkspaceStateService);
    state.calculationMethod.set('duration');

    const fixture = TestBed.createComponent(PlannerComponent);
    fixture.detectChanges();
    let compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).not.toContain('Configure Weightage');
    expect(compiled.textContent).toContain('Duration-Based');

    state.calculationMethod.set('milestone');
    fixture.detectChanges();
    compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Configure Weightage');
    expect(compiled.textContent).toContain('Milestone-Based');
  });

  it('should keep Duration-Based state isolated when saving milestone settings', () => {
    const state = TestBed.inject(WorkspaceStateService);
    const httpMock = TestBed.inject(HttpTestingController);

    state.selectedProjectId.set('P001');
    state.calculationMethod.set('duration');
    state.asOfDate.set('2026-12-15');

    state.saveMilestoneSettings({
      defaultCalculationMethod: 'duration',
      milestoneValidationMode: 'STRICT',
      expectedVersion: 1,
      weights: { T001: 40, T008: 60 }
    });

    const patchReq = httpMock.expectOne(
      (req) => req.method === 'PATCH' && req.url.endsWith('/projects/P001/milestone-settings')
    );
    expect(patchReq.request.body.method).toBe('duration');
    patchReq.flush({
      success: true,
      settings: {
        success: true,
        projectId: 'P001',
        projectName: 'SAP S/4HANA Implementation',
        defaultCalculationMethod: 'duration',
        milestoneValidationMode: 'STRICT',
        milestoneConfigStatus: 'FINALIZED',
        milestoneConfigVersion: 2,
        isValidFinalized: true,
        warnings: [],
        weights: { T001: 40, T008: 60 },
        hierarchy: []
      },
      projectProgress: {
        success: true,
        projectId: 'P001',
        projectName: 'SAP S/4HANA Implementation',
        description: '',
        timezone: 'Asia/Kolkata',
        projectDateRange: { startDate: '2026-12-01', endDate: '2027-01-15' },
        asOfDate: '2026-12-15',
        plannedProgress: 33.33,
        actualProgress: 48.75,
        variance: 15.42,
        scheduleIndicator: 'AHEAD_OF_SCHEDULE',
        totalTaskCount: 14,
        leafTaskCount: 8,
        completedLeafTaskCount: 1,
        behindScheduleLeafTaskCount: 2,
        calculationMethod: 'DURATION_BASED_EQUAL_CHILD_MEAN',
        calculationMethodType: 'duration',
        actualProgressNote: '',
        actualProgressDataTimestamp: '2026-12-15T09:00:00.000Z',
        phaseSummary: [],
        statusDistribution: {
          NOT_STARTED: 4,
          OPEN: 1,
          IN_PROGRESS: 2,
          COMPLETED: 1,
          CLOSED: 0
        },
        tasks: []
      }
    });

    const projectsReq = httpMock.expectOne((req) => req.url.endsWith('/api/projects'));
    projectsReq.flush({ success: true, projects: [] });

    expect(state.calculationMethod()).toBe('duration');
    expect(state.projectProgress()?.calculationMethodType).toBe('duration');
    expect(state.projectProgress()?.plannedProgress).toBe(33.33);
    httpMock.verify();
  });
});
