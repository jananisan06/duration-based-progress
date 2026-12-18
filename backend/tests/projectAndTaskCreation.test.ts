import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { ProjectModel } from '../src/models/Project.model';
import { ProjectCalendarModel } from '../src/models/ProjectCalendar.model';
import { TaskModel } from '../src/models/Task.model';
import { MockProgressRepository } from '../src/repositories/mockRepository';
import { MongoProgressRepository } from '../src/repositories/mongoRepository';

describe('Dynamic Project & Task Creation + Milestone APIs', () => {
  let repository: MockProgressRepository;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    repository = new MockProgressRepository();
    app = createApp({ repository });
  });

  it('creates a new project dynamically with custom calendar and supports empty project progress', async () => {
    const createRes = await request(app)
      .post('/api/projects')
      .send({
        projectName: 'SAP BTP Migration',
        description: 'New enterprise migration wave',
        timezone: 'Asia/Kolkata',
        startDate: '2026-12-01',
        endDate: '2027-02-01',
        workingDaysOfWeek: [1, 2, 3, 4, 5],
        holidays: ['2026-12-25'],
        defaultCalculationMethod: 'milestone',
        milestoneValidationMode: 'STRICT'
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.success).toBe(true);
    expect(createRes.body.project.projectId).toBe('P003');
    expect(createRes.body.project.defaultCalculationMethod).toBe('milestone');

    // Duplicate explicit projectId rejected with 409
    const dupRes = await request(app)
      .post('/api/projects')
      .send({
        projectId: 'P003',
        projectName: 'Duplicate Project'
      });
    expect(dupRes.status).toBe(409);

    // Invalid date range rejected with 400
    const badDateRes = await request(app)
      .post('/api/projects')
      .send({
        projectName: 'Bad Dates',
        startDate: '2026-12-20',
        endDate: '2026-12-10'
      });
    expect(badDateRes.status).toBe(400);

    // Empty project progress returns valid 200 with NOT_APPLICABLE
    const emptyProgress = await request(app).get('/api/projects/P003/progress?method=milestone');
    expect(emptyProgress.status).toBe(200);
    expect(emptyProgress.body.totalTaskCount).toBe(0);
    expect(emptyProgress.body.scheduleIndicator).toBe('NOT_APPLICABLE');
  });

  it('creates Phase -> Task Group -> Leaf Task hierarchy dynamically and enforces hierarchy validation', async () => {
    await request(app).post('/api/projects').send({
      projectId: 'P_DYN',
      projectName: 'Dynamic Build Test',
      startDate: '2026-12-10',
      endDate: '2026-12-20',
      defaultCalculationMethod: 'milestone',
      milestoneValidationMode: 'STRICT'
    });

    // Reject Task Group without Phase parent
    const badGroup = await request(app)
      .post('/api/projects/P_DYN/tasks')
      .send({ taskName: 'Orphan Group', taskType: 'TASK_GROUP', parentId: null });
    expect(badGroup.status).toBe(400);

    // Reject cross-project parent
    const crossParent = await request(app)
      .post('/api/projects/P_DYN/tasks')
      .send({ taskName: 'Cross Group', taskType: 'TASK_GROUP', parentId: 'T001' });
    expect(crossParent.status).toBe(400);

    // Create Phase
    const phaseRes = await request(app)
      .post('/api/projects/P_DYN/tasks')
      .send({ taskName: 'Deploy Phase', taskType: 'PHASE', parentId: null });
    expect(phaseRes.status).toBe(201);
    const phaseId = phaseRes.body.task.taskId;

    // Create Task Group
    const groupRes = await request(app)
      .post('/api/projects/P_DYN/tasks')
      .send({ taskName: 'Cutover Prep', taskType: 'TASK_GROUP', parentId: phaseId });
    expect(groupRes.status).toBe(201);
    const groupId = groupRes.body.task.taskId;

    // Reject Leaf directly under Phase
    const leafUnderPhase = await request(app)
      .post('/api/projects/P_DYN/tasks')
      .send({
        taskName: 'Bad Leaf',
        taskType: 'LEAF_TASK',
        parentId: phaseId,
        startDate: '2026-12-11',
        endDate: '2026-12-15'
      });
    expect(leafUnderPhase.status).toBe(400);

    // Create Leaf outside project baseline dates -> allowed with warning
    const leafRes = await request(app)
      .post('/api/projects/P_DYN/tasks?asOfDate=2026-12-15&method=milestone')
      .send({
        taskName: 'Smoke Cutover',
        taskType: 'LEAF_TASK',
        parentId: groupId,
        startDate: '2026-12-08',
        endDate: '2026-12-15',
        status: 'IN_PROGRESS',
        activePercentage: 50
      });
    expect(leafRes.status).toBe(201);
    expect(leafRes.body.task.dateWarnings?.length).toBe(1);
    expect(leafRes.body.projectProgress.actualProgress).toBe(50);
  });

  it('supports GET/PATCH milestone-settings with optimistic concurrency protection across all 3 modes', async () => {
    const getSettings = await request(app).get('/api/projects/P001/milestone-settings');
    expect(getSettings.status).toBe(200);
    expect(getSettings.body.milestoneConfigVersion).toBe(1);

    // Strict reject over-allocation
    const badStrict = await request(app)
      .patch('/api/projects/P001/milestone-settings')
      .send({
        milestoneValidationMode: 'STRICT',
        expectedVersion: 1,
        weights: { T001: 70, T008: 50 }
      });
    expect(badStrict.status).toBe(400);

    // Valid Strict save bumps version to 2
    const goodStrict = await request(app)
      .patch('/api/projects/P001/milestone-settings?asOfDate=2026-12-15')
      .send({
        milestoneValidationMode: 'STRICT',
        expectedVersion: 1,
        weights: { T001: 40, T008: 60 }
      });
    expect(goodStrict.status).toBe(200);
    expect(goodStrict.body.settings.milestoneConfigVersion).toBe(2);

    // Stale version 1 rejected with 409 Conflict
    const staleUpdate = await request(app)
      .patch('/api/projects/P001/milestone-settings')
      .send({
        milestoneValidationMode: 'NORMALIZATION',
        expectedVersion: 1,
        weights: { T001: 50, T008: 50 }
      });
    expect(staleUpdate.status).toBe(409);

    // Reject cross-project task key in weights
    const crossKey = await request(app)
      .patch('/api/projects/P001/milestone-settings')
      .send({
        milestoneValidationMode: 'STRICT',
        expectedVersion: 2,
        weights: { T101: 50 }
      });
    expect(crossKey.status).toBe(400);
  });

  it('supports updating project calendar via PUT /api/projects/:projectId/calendar', async () => {
    const putRes = await request(app)
      .put('/api/projects/P001/calendar')
      .send({
        workingDaysOfWeek: [1, 2, 3, 4, 5],
        holidays: ['2026-12-25', '2026-12-14'],
        timezone: 'Asia/Kolkata'
      });
    expect(putRes.status).toBe(200);
    expect(putRes.body.holidays).toContain('2026-12-14');
  });
});

// Isolated MongoDB integration test against `duration_progress_test_db` ONLY (never touches `duration_progress_db`)
const RUN_MONGO_TEST = process.env.RUN_ISOLATED_MONGO_TEST === 'true';

describe.skipIf(!RUN_MONGO_TEST)('Isolated MongoDB Persistence Integration (duration_progress_test_db)', () => {
  const testDbUri = 'mongodb://127.0.0.1:27017/duration_progress_test_db';
  let mongoRepo: MongoProgressRepository;
  let mongoApp: ReturnType<typeof createApp>;

  beforeAll(async () => {
    await mongoose.connect(testDbUri, {
      dbName: 'duration_progress_test_db',
      serverSelectionTimeoutMS: 5000,
      family: 4
    });
    await Promise.all([
      ProjectModel.deleteMany({}).exec(),
      TaskModel.deleteMany({}).exec(),
      ProjectCalendarModel.deleteMany({}).exec()
    ]);
    mongoRepo = new MongoProgressRepository();
    await mongoRepo.ensureSeeded();
    mongoApp = createApp({ repository: mongoRepo });
  });

  afterAll(async () => {
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  });

  it('persists newly created project, tasks, and milestone settings across disconnect/reconnect', async () => {
    const pRes = await request(mongoApp)
      .post('/api/projects')
      .send({
        projectName: 'Isolated Mongo Persistence Check',
        startDate: '2026-12-01',
        endDate: '2026-12-31',
        defaultCalculationMethod: 'milestone',
        milestoneValidationMode: 'NORMALIZATION'
      });
    expect(pRes.status).toBe(201);
    const createdId = pRes.body.project.projectId;

    const ph = await request(mongoApp)
      .post(`/api/projects/${createdId}/tasks`)
      .send({ taskName: 'Phase One', taskType: 'PHASE', parentId: null });
    expect(ph.status).toBe(201);

    const grp = await request(mongoApp)
      .post(`/api/projects/${createdId}/tasks`)
      .send({ taskName: 'Group One', taskType: 'TASK_GROUP', parentId: ph.body.task.taskId });
    expect(grp.status).toBe(201);

    const leaf = await request(mongoApp)
      .post(`/api/projects/${createdId}/tasks`)
      .send({
        taskName: 'Leaf One',
        taskType: 'LEAF_TASK',
        parentId: grp.body.task.taskId,
        startDate: '2026-12-01',
        endDate: '2026-12-10',
        status: 'IN_PROGRESS',
        activePercentage: 60
      });
    expect(leaf.status).toBe(201);

    const mRes = await request(mongoApp)
      .patch(`/api/projects/${createdId}/milestone-settings?asOfDate=2026-12-15`)
      .send({
        milestoneValidationMode: 'NORMALIZATION',
        expectedVersion: leaf.body.projectProgress.milestoneConfigVersion,
        weights: { [ph.body.task.taskId]: 80 }
      });
    expect(mRes.status).toBe(200);

    // Simulate server restart by disconnecting and reconnecting Mongoose
    await mongoose.disconnect();
    await mongoose.connect(testDbUri, {
      dbName: 'duration_progress_test_db',
      serverSelectionTimeoutMS: 5000,
      family: 4
    });

    const restartedRepo = new MongoProgressRepository();
    const restartedApp = createApp({ repository: restartedRepo });
    const progressRes = await request(restartedApp).get(
      `/api/projects/${createdId}/progress?method=milestone&asOfDate=2026-12-15`
    );
    expect(progressRes.status).toBe(200);
    expect(progressRes.body.plannedProgress).toBe(100);
    expect(progressRes.body.actualProgress).toBe(60);
    expect(progressRes.body.tasks[0].effectiveMilestoneWeightage).toBe(100);
  });
});
