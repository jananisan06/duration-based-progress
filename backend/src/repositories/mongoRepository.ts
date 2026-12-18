import { createSeedDataset } from '../data/seedData';
import { ProjectModel } from '../models/Project.model';
import { ProjectCalendarModel } from '../models/ProjectCalendar.model';
import { TaskModel } from '../models/Task.model';
import {
  ProjectCalendarRecord,
  ProjectRecord,
  TaskRecord
} from '../types/domain';
import { ConflictError, DatabaseError, NotFoundError } from '../types/errors';
import {
  CreateCalendarInput,
  CreateProjectInput,
  CreateTaskInput,
  IProgressRepository,
  ProjectDateBounds,
  TaskProgressPatch,
  UpdateCalendarInput,
  UpdateMilestoneSettingsInput
} from './interfaces';

const PROJECT_PROJECTION = {
  _id: 0,
  projectId: 1,
  projectName: 1,
  description: 1,
  timezone: 1,
  startDate: 1,
  endDate: 1,
  defaultCalculationMethod: 1,
  milestoneValidationMode: 1,
  milestoneConfigStatus: 1,
  milestoneConfigVersion: 1,
  milestoneWeights: 1,
  createdAt: 1,
  updatedAt: 1
} as const;

const TASK_PROJECTION = {
  _id: 0,
  taskId: 1,
  projectId: 1,
  parentId: 1,
  taskName: 1,
  taskType: 1,
  startDate: 1,
  endDate: 1,
  status: 1,
  activePercentage: 1,
  manualMilestonePercentage: 1,
  isDeleted: 1,
  createdAt: 1,
  updatedAt: 1
} as const;

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: number }).code === 11000
  );
}

export class MongoProgressRepository implements IProgressRepository {
  public async ensureSeeded(): Promise<void> {
    try {
      const [projectCount, calendarCount, taskCount] = await Promise.all([
        ProjectModel.countDocuments().exec(),
        ProjectCalendarModel.countDocuments().exec(),
        TaskModel.countDocuments().exec()
      ]);

      if (projectCount > 0 || calendarCount > 0 || taskCount > 0) {
        console.log(
          `Existing records detected in "${ProjectModel.db.name}" (projects=${projectCount}, calendars=${calendarCount}, tasks=${taskCount}); skipping seed without overwriting.`
        );
        return;
      }

      const seed = createSeedDataset();
      await ProjectModel.insertMany(seed.projects);
      await ProjectCalendarModel.insertMany(seed.calendars);
      await TaskModel.insertMany(seed.tasks);
      console.log(
        `Seeded "${ProjectModel.db.name}" with ${seed.projects.length} projects, ${seed.calendars.length} calendars, and ${seed.tasks.length} tasks.`
      );
    } catch (error) {
      throw new DatabaseError('Failed to initialize MongoDB seed data.', {
        cause: error instanceof Error ? error.message : String(error)
      });
    }
  }

  public async getAllProjects(): Promise<ProjectRecord[]> {
    try {
      const docs = await ProjectModel.find({}, PROJECT_PROJECTION)
        .sort({ projectId: 1 })
        .lean<ProjectRecord[]>()
        .exec();
      return docs;
    } catch (error) {
      throw new DatabaseError('Failed to fetch projects from MongoDB.', {
        cause: error instanceof Error ? error.message : String(error)
      });
    }
  }

  public async getProjectById(projectId: string): Promise<ProjectRecord | null> {
    try {
      const doc = await ProjectModel.findOne({ projectId }, PROJECT_PROJECTION)
        .lean<ProjectRecord | null>()
        .exec();
      return doc;
    } catch (error) {
      throw new DatabaseError(`Failed to fetch project "${projectId}" from MongoDB.`, {
        cause: error instanceof Error ? error.message : String(error)
      });
    }
  }

  public async createProjectWithCalendar(
    projectInput: CreateProjectInput,
    calendarInput: CreateCalendarInput
  ): Promise<{ project: ProjectRecord; calendar: ProjectCalendarRecord }> {
    let projectCreated = false;
    try {
      const createdProjectDoc = await ProjectModel.create({
        ...projectInput,
        milestoneConfigStatus: 'UNCONFIGURED',
        milestoneConfigVersion: 1,
        milestoneWeights: {}
      });
      projectCreated = true;

      const createdCalendarDoc = await ProjectCalendarModel.create({
        ...calendarInput
      });

      return {
        project: createdProjectDoc.toObject() as ProjectRecord,
        calendar: createdCalendarDoc.toObject() as ProjectCalendarRecord
      };
    } catch (error) {
      if (projectCreated) {
        await ProjectModel.deleteOne({ projectId: projectInput.projectId }).exec().catch(() => undefined);
      }
      if (isDuplicateKeyError(error)) {
        throw new ConflictError(
          `Project with projectId "${projectInput.projectId}" already exists.`
        );
      }
      throw new DatabaseError(`Failed to create project "${projectInput.projectId}" in MongoDB.`, {
        cause: error instanceof Error ? error.message : String(error)
      });
    }
  }

  public async getActiveTasksByProjectId(projectId: string): Promise<TaskRecord[]> {
    try {
      const docs = await TaskModel.find({ projectId, isDeleted: false }, TASK_PROJECTION)
        .lean<TaskRecord[]>()
        .exec();
      return docs;
    } catch (error) {
      throw new DatabaseError(`Failed to fetch tasks for project "${projectId}" from MongoDB.`, {
        cause: error instanceof Error ? error.message : String(error)
      });
    }
  }

  public async getAllTaskIdsByProjectId(projectId: string): Promise<string[]> {
    try {
      const docs = await TaskModel.find({ projectId }, { _id: 0, taskId: 1 })
        .lean<Array<{ taskId: string }>>()
        .exec();
      return docs.map((d) => d.taskId);
    } catch (error) {
      throw new DatabaseError(`Failed to fetch task IDs for project "${projectId}" from MongoDB.`, {
        cause: error instanceof Error ? error.message : String(error)
      });
    }
  }

  public async getAllTaskDateBoundsByProject(): Promise<Map<string, ProjectDateBounds>> {
    try {
      const aggregated = await TaskModel.aggregate<{
        _id: string;
        startDate: string | null;
        endDate: string | null;
      }>([
        { $match: { isDeleted: false, startDate: { $ne: null }, endDate: { $ne: null } } },
        {
          $group: {
            _id: '$projectId',
            startDate: { $min: '$startDate' },
            endDate: { $max: '$endDate' }
          }
        }
      ]).exec();

      const map = new Map<string, ProjectDateBounds>();
      for (const row of aggregated) {
        map.set(row._id, {
          projectId: row._id,
          startDate: row.startDate,
          endDate: row.endDate
        });
      }
      return map;
    } catch (error) {
      throw new DatabaseError('Failed to aggregate project date bounds from MongoDB.', {
        cause: error instanceof Error ? error.message : String(error)
      });
    }
  }

  public async getTaskById(projectId: string, taskId: string): Promise<TaskRecord | null> {
    try {
      const doc = await TaskModel.findOne(
        { projectId, taskId, isDeleted: false },
        TASK_PROJECTION
      )
        .lean<TaskRecord | null>()
        .exec();
      return doc;
    } catch (error) {
      throw new DatabaseError(`Failed to fetch task "${taskId}" from MongoDB.`, {
        cause: error instanceof Error ? error.message : String(error)
      });
    }
  }

  public async createTask(taskInput: CreateTaskInput): Promise<TaskRecord> {
    try {
      const doc = await TaskModel.create({
        ...taskInput,
        isDeleted: false
      });
      return doc.toObject() as TaskRecord;
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictError(
          `Task with taskId "${taskInput.taskId}" already exists in project "${taskInput.projectId}".`
        );
      }
      throw new DatabaseError(`Failed to create task "${taskInput.taskId}" in MongoDB.`, {
        cause: error instanceof Error ? error.message : String(error)
      });
    }
  }

  public async updateLeafTaskProgress(
    projectId: string,
    taskId: string,
    patch: TaskProgressPatch
  ): Promise<TaskRecord | null> {
    try {
      const updateSet: Record<string, unknown> = {};
      if (patch.status !== undefined) {
        updateSet.status = patch.status;
      }
      if (patch.activePercentage !== undefined) {
        updateSet.activePercentage = patch.activePercentage;
      }

      const updated = await TaskModel.findOneAndUpdate(
        { projectId, taskId, isDeleted: false },
        { $set: updateSet },
        {
          new: true,
          projection: TASK_PROJECTION
        }
      )
        .lean<TaskRecord | null>()
        .exec();

      return updated;
    } catch (error) {
      throw new DatabaseError(`Failed to update task "${taskId}" in MongoDB.`, {
        cause: error instanceof Error ? error.message : String(error)
      });
    }
  }

  /**
   * Single-document atomic update with optimistic concurrency locking (`milestoneConfigVersion`).
   * Works cleanly on standalone Docker MongoDB without requiring replica-set transactions.
   */
  public async updateMilestoneSettings(
    projectId: string,
    expectedVersion: number,
    update: UpdateMilestoneSettingsInput
  ): Promise<ProjectRecord> {
    try {
      const versionFilter =
        expectedVersion === 1
          ? {
              projectId,
              $or: [
                { milestoneConfigVersion: 1 },
                { milestoneConfigVersion: { $exists: false } }
              ]
            }
          : { projectId, milestoneConfigVersion: expectedVersion };

      const setFields: Record<string, unknown> = {
        milestoneValidationMode: update.milestoneValidationMode,
        milestoneConfigStatus: update.milestoneConfigStatus,
        milestoneConfigVersion: expectedVersion + 1,
        milestoneWeights: update.milestoneWeights
      };

      if (update.defaultCalculationMethod !== undefined) {
        setFields.defaultCalculationMethod = update.defaultCalculationMethod;
      }

      const updated = await ProjectModel.findOneAndUpdate(
        versionFilter,
        { $set: setFields },
        { new: true, projection: PROJECT_PROJECTION }
      )
        .lean<ProjectRecord | null>()
        .exec();

      if (!updated) {
        const exists = await ProjectModel.exists({ projectId }).exec();
        if (!exists) {
          throw new NotFoundError(`Project "${projectId}" was not found.`);
        }
        throw new ConflictError(
          `Concurrent milestone configuration modification detected for project "${projectId}". Expected version ${expectedVersion}. Refresh and retry.`
        );
      }

      // Sync task documents in one bulkWrite (best-effort mirror; Project.milestoneWeights is atomic source of truth)
      const bulkOps = Object.entries(update.milestoneWeights).map(([taskId, weight]) => ({
        updateOne: {
          filter: { projectId, taskId, isDeleted: false },
          update: { $set: { manualMilestonePercentage: weight } }
        }
      }));
      if (bulkOps.length > 0) {
        await TaskModel.bulkWrite(bulkOps, { ordered: false });
      }

      return updated;
    } catch (error) {
      if (error instanceof NotFoundError || error instanceof ConflictError) {
        throw error;
      }
      throw new DatabaseError(
        `Failed to update milestone settings for project "${projectId}" in MongoDB.`,
        { cause: error instanceof Error ? error.message : String(error) }
      );
    }
  }

  public async getCalendarByProjectId(projectId: string): Promise<ProjectCalendarRecord | null> {
    try {
      const doc = await ProjectCalendarModel.findOne(
        { projectId },
        {
          _id: 0,
          projectId: 1,
          workingDaysOfWeek: 1,
          holidays: 1,
          timezone: 1,
          updatedAt: 1
        }
      )
        .lean<ProjectCalendarRecord | null>()
        .exec();
      return doc;
    } catch (error) {
      throw new DatabaseError(`Failed to fetch calendar for "${projectId}" from MongoDB.`, {
        cause: error instanceof Error ? error.message : String(error)
      });
    }
  }

  public async updateCalendar(
    projectId: string,
    update: UpdateCalendarInput
  ): Promise<ProjectCalendarRecord> {
    try {
      const updated = await ProjectCalendarModel.findOneAndUpdate(
        { projectId },
        {
          $set: {
            projectId,
            workingDaysOfWeek: update.workingDaysOfWeek,
            holidays: update.holidays,
            timezone: update.timezone
          }
        },
        {
          new: true,
          upsert: true,
          projection: {
            _id: 0,
            projectId: 1,
            workingDaysOfWeek: 1,
            holidays: 1,
            timezone: 1,
            updatedAt: 1
          }
        }
      )
        .lean<ProjectCalendarRecord | null>()
        .exec();

      if (!updated) {
        throw new DatabaseError(`Failed to update calendar for "${projectId}".`);
      }

      return updated;
    } catch (error) {
      throw new DatabaseError(`Failed to update calendar for "${projectId}" in MongoDB.`, {
        cause: error instanceof Error ? error.message : String(error)
      });
    }
  }
}
