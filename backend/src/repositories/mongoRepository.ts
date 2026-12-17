import { createSeedDataset } from '../data/seedData';
import { ProjectModel } from '../models/Project.model';
import { ProjectCalendarModel } from '../models/ProjectCalendar.model';
import { TaskModel } from '../models/Task.model';
import {
  ProjectCalendarRecord,
  ProjectRecord,
  TaskRecord
} from '../types/domain';
import { DatabaseError } from '../types/errors';
import {
  IProgressRepository,
  ProjectDateBounds,
  TaskProgressPatch
} from './interfaces';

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
      const docs = await ProjectModel.find(
        {},
        {
          _id: 0,
          projectId: 1,
          projectName: 1,
          description: 1,
          timezone: 1,
          createdAt: 1,
          updatedAt: 1
        }
      )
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
      const doc = await ProjectModel.findOne(
        { projectId },
        {
          _id: 0,
          projectId: 1,
          projectName: 1,
          description: 1,
          timezone: 1,
          createdAt: 1,
          updatedAt: 1
        }
      )
        .lean<ProjectRecord | null>()
        .exec();
      return doc;
    } catch (error) {
      throw new DatabaseError(`Failed to fetch project "${projectId}" from MongoDB.`, {
        cause: error instanceof Error ? error.message : String(error)
      });
    }
  }

  public async getActiveTasksByProjectId(projectId: string): Promise<TaskRecord[]> {
    try {
      const docs = await TaskModel.find(
        { projectId, isDeleted: false },
        {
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
          isDeleted: 1,
          createdAt: 1,
          updatedAt: 1
        }
      )
        .lean<TaskRecord[]>()
        .exec();
      return docs;
    } catch (error) {
      throw new DatabaseError(`Failed to fetch tasks for project "${projectId}" from MongoDB.`, {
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
        {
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
          isDeleted: 1,
          createdAt: 1,
          updatedAt: 1
        }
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
          projection: {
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
            isDeleted: 1,
            createdAt: 1,
            updatedAt: 1
          }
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
}
