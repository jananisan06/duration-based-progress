import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { MockProgressRepository } from '../src/repositories/mockRepository';

describe('REST API Integration Tests', () => {
  let repository: MockProgressRepository;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    repository = new MockProgressRepository();
    app = createApp({ repository });
  });

  it('GET /api/health returns healthy mock status', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.status).toBe('ok');
    expect(res.body.dbConnected).toBe(true);
  });

  it('GET /api/projects returns seeded projects', async () => {
    const res = await request(app).get('/api/projects');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.projects.length).toBeGreaterThanOrEqual(2);
    expect(res.body.projects[0].projectId).toBe('P001');
  });

  it('GET /api/projects/P001/progress calculates accurate metrics for reference date 2026-12-15', async () => {
    const res = await request(app).get(
      '/api/projects/P001/progress?asOfDate=2026-12-15&includeHierarchy=true'
    );
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.projectId).toBe('P001');
    expect(res.body.asOfDate).toBe('2026-12-15');
    expect(res.body.totalTaskCount).toBe(14);
    expect(res.body.leafTaskCount).toBe(8);
    expect(res.body.tasks).toHaveLength(2); // Explore Phase + Realize Phase

    // Verify Gap Identification (T006): 2026-12-13..2026-12-16 => 3 working days, 2 elapsed -> 66.67% planned, 40% actual
    const explorePhase = res.body.tasks.find((t: { taskId: string }) => t.taskId === 'T001');
    const reqAnalysis = explorePhase.children.find((t: { taskId: string }) => t.taskId === 'T005');
    const gapId = reqAnalysis.children.find((t: { taskId: string }) => t.taskId === 'T006');
    expect(gapId.workingDays.totalPlannedWorkingDays).toBe(3);
    expect(gapId.workingDays.elapsedWorkingDays).toBe(2);
    expect(gapId.plannedProgress).toBe(66.67);
    expect(gapId.actualProgress).toBe(40);
    expect(gapId.variance).toBe(-26.67);
    expect(gapId.scheduleIndicator).toBe('BEHIND_SCHEDULE');
  });

  it('supports historical and future asOfDate recalculations without fabricating historical actual progress', async () => {
    const pastRes = await request(app).get(
      '/api/projects/P001/progress?asOfDate=2026-11-30'
    );
    expect(pastRes.status).toBe(200);
    expect(pastRes.body.plannedProgress).toBe(0);
    expect(pastRes.body.actualProgressNote).toContain('latest recorded value');

    const futureRes = await request(app).get(
      '/api/projects/P001/progress?asOfDate=2027-02-01'
    );
    expect(futureRes.status).toBe(200);
    expect(futureRes.body.plannedProgress).toBe(100);
  });

  it('enforces cross-project isolation on task subtree and update endpoints', async () => {
    // T103 belongs to P002, not P001
    const res = await request(app).get('/api/projects/P001/tasks/T103/progress');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });

  it('PATCH /api/projects/:projectId/tasks/:taskId/progress updates leaf task and recalculates parent hierarchy', async () => {
    const patchRes = await request(app)
      .patch('/api/projects/P001/tasks/T006/progress?asOfDate=2026-12-15')
      .send({ status: 'COMPLETED', activePercentage: 100 });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.success).toBe(true);
    expect(patchRes.body.updatedTask.actualProgress).toBe(100);
    expect(patchRes.body.updatedTask.scheduleIndicator).toBe('AHEAD_OF_SCHEDULE');

    // Verify subsequent GET reflects updated value
    const afterGet = await request(app).get(
      '/api/projects/P001/tasks/T005/progress?asOfDate=2026-12-15'
    );
    expect(afterGet.status).toBe(200);
    // T005 has T006 (100%) and T007 (50% fallback) => 75% actual
    expect(afterGet.body.task.actualProgress).toBe(75);
  });

  it('rejects manual updates on parent tasks, invalid percentages, invalid dates, and missing projects', async () => {
    const parentPatch = await request(app)
      .patch('/api/projects/P001/tasks/T001/progress')
      .send({ activePercentage: 90 });
    expect(parentPatch.status).toBe(400);
    expect(parentPatch.body.success).toBe(false);

    const invalidPct = await request(app)
      .patch('/api/projects/P001/tasks/T006/progress')
      .send({ activePercentage: 150 });
    expect(invalidPct.status).toBe(400);

    const invalidDate = await request(app).get(
      '/api/projects/P001/progress?asOfDate=2026-02-30'
    );
    expect(invalidDate.status).toBe(400);

    const missingProject = await request(app).get('/api/projects/P999/progress');
    expect(missingProject.status).toBe(404);
  });

  it('GET /api/projects/:projectId/calendar returns project calendar configuration', async () => {
    const res = await request(app).get('/api/projects/P001/calendar');
    expect(res.status).toBe(200);
    expect(res.body.workingDaysOfWeek).toEqual([1, 2, 3, 4, 5]);
    expect(res.body.holidays).toContain('2026-12-25');
  });

  it('keeps Duration-Based progress, variance, and rollup identical before and after changing milestone weightages and validation modes', async () => {
    const asOfDate = '2026-12-15';

    const durBefore = await request(app).get(
      `/api/projects/P001/progress?method=duration&asOfDate=${asOfDate}`
    );
    const msBefore = await request(app).get(
      `/api/projects/P001/progress?method=milestone&asOfDate=${asOfDate}`
    );
    expect(durBefore.status).toBe(200);
    expect(msBefore.status).toBe(200);

    // Update milestone weightages heavily towards Explore Phase (T001=90%, T008=10%)
    const patchStrict = await request(app)
      .patch(`/api/projects/P001/milestone-settings?asOfDate=${asOfDate}`)
      .send({
        milestoneValidationMode: 'STRICT',
        expectedVersion: 1,
        weights: { T001: 90, T008: 10, T002: 70, T005: 20 }
      });
    expect(patchStrict.status).toBe(200);

    // Also test switching validation mode to NORMALIZATION and FLEXIBLE
    const patchNorm = await request(app)
      .patch(`/api/projects/P001/milestone-settings?asOfDate=${asOfDate}`)
      .send({
        milestoneValidationMode: 'NORMALIZATION',
        expectedVersion: 2,
        weights: { T001: 80, T008: 40 }
      });
    expect(patchNorm.status).toBe(200);

    const durAfter = await request(app).get(
      `/api/projects/P001/progress?method=duration&asOfDate=${asOfDate}`
    );
    const durDefaultAfter = await request(app).get(
      `/api/projects/P001/progress?asOfDate=${asOfDate}`
    );
    const msAfter = await request(app).get(
      `/api/projects/P001/progress?method=milestone&asOfDate=${asOfDate}`
    );

    expect(durAfter.status).toBe(200);
    expect(durDefaultAfter.status).toBe(200);
    expect(msAfter.status).toBe(200);

    // Duration-Based results must remain 100% identical
    expect(durAfter.body.plannedProgress).toBe(durBefore.body.plannedProgress);
    expect(durAfter.body.actualProgress).toBe(durBefore.body.actualProgress);
    expect(durAfter.body.variance).toBe(durBefore.body.variance);
    expect(durAfter.body.scheduleIndicator).toBe(durBefore.body.scheduleIndicator);
    expect(durAfter.body.phaseSummary).toEqual(durBefore.body.phaseSummary);
    expect(durDefaultAfter.body.plannedProgress).toBe(durBefore.body.plannedProgress);
    expect(durDefaultAfter.body.actualProgress).toBe(durBefore.body.actualProgress);
    expect(durDefaultAfter.body.variance).toBe(durBefore.body.variance);

    // Strip updatedAt timestamps to verify every calculated metric in the entire tree is identical
    const stripTimestamps = (nodes: Array<Record<string, unknown>>): unknown[] =>
      nodes.map(({ updatedAt: _u, children, ...rest }) => ({
        ...rest,
        children: stripTimestamps((children as Array<Record<string, unknown>>) ?? [])
      }));
    expect(stripTimestamps(durAfter.body.tasks)).toEqual(stripTimestamps(durBefore.body.tasks));

    // Milestone-Based results must change appropriately
    expect(msAfter.body.plannedProgress).not.toBe(msBefore.body.plannedProgress);
    expect(msAfter.body.actualProgress).not.toBe(msBefore.body.actualProgress);
  });
});
