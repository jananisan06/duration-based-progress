import { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { DataSourceMode, env } from '../config/env';
import {
  CreateProjectPayload,
  CreateTaskPayload,
  ProgressService,
  UpdateMilestoneSettingsPayload
} from '../services/progressService';
import { CalculationMethod, TaskStatus } from '../types/domain';

export class ProgressController {
  constructor(
    private readonly service: ProgressService,
    private readonly dataSource: DataSourceMode = env.dataSource
  ) {}

  public getHealth = (_req: Request, res: Response): void => {
    const dbConnected =
      this.dataSource === 'mock' ? true : mongoose.connection.readyState === 1;

    res.status(dbConnected ? 200 : 503).json({
      success: dbConnected,
      status: dbConnected ? 'ok' : 'degraded',
      dataSource: this.dataSource,
      databaseName:
        this.dataSource === 'mongodb'
          ? mongoose.connection.name || env.mongodbDbName
          : null,
      dbConnected,
      timestamp: new Date().toISOString()
    });
  };

  public listProjects = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const projects = await this.service.listProjects();
      res.status(200).json({
        success: true,
        projects
      });
    } catch (error) {
      next(error);
    }
  };

  public createProject = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const body = res.locals.validatedBody as CreateProjectPayload;
      const created = await this.service.createProject(body);
      res.status(201).json({
        success: true,
        project: created.project,
        calendar: {
          ...created.calendar,
          updatedAt: created.calendar.updatedAt.toISOString()
        }
      });
    } catch (error) {
      next(error);
    }
  };

  public listTasks = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { projectId } = req.params;
      const tasks = await this.service.listTasks(projectId);
      res.status(200).json({
        success: true,
        projectId,
        tasks
      });
    } catch (error) {
      next(error);
    }
  };

  public createTask = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { projectId } = req.params;
      const body = res.locals.validatedBody as CreateTaskPayload;
      const query = (res.locals.validatedQuery ?? {}) as {
        asOfDate?: string;
        method?: CalculationMethod;
      };
      const result = await this.service.createTask(projectId, {
        ...body,
        asOfDate: body.asOfDate ?? query.asOfDate,
        method: body.method ?? query.method
      });
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  };

  public getProjectProgress = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { projectId } = req.params;
      const query = (res.locals.validatedQuery ?? {}) as {
        asOfDate?: string;
        includeHierarchy?: boolean;
        method?: CalculationMethod;
      };

      const result = await this.service.getProjectProgress(
        projectId,
        query.asOfDate,
        query.includeHierarchy ?? true,
        query.method
      );

      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  public getTaskSubtreeProgress = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { projectId, taskId } = req.params;
      const query = (res.locals.validatedQuery ?? {}) as {
        asOfDate?: string;
        method?: CalculationMethod;
      };

      const result = await this.service.getTaskSubtreeProgress(
        projectId,
        taskId,
        query.asOfDate,
        query.method
      );

      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  public updateTaskProgress = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { projectId, taskId } = req.params;
      const body = res.locals.validatedBody as {
        status?: TaskStatus;
        activePercentage?: number | null;
        asOfDate?: string;
        method?: CalculationMethod;
      };
      const query = (res.locals.validatedQuery ?? {}) as {
        asOfDate?: string;
        method?: CalculationMethod;
      };

      const result = await this.service.updateLeafTaskProgress(projectId, taskId, {
        status: body.status,
        activePercentage: body.activePercentage,
        asOfDate: body.asOfDate ?? query.asOfDate,
        method: body.method ?? query.method
      });

      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  public getMilestoneSettings = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { projectId } = req.params;
      const settings = await this.service.getMilestoneSettings(projectId);
      res.status(200).json(settings);
    } catch (error) {
      next(error);
    }
  };

  public updateMilestoneSettings = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { projectId } = req.params;
      const body = res.locals.validatedBody as UpdateMilestoneSettingsPayload;
      const query = (res.locals.validatedQuery ?? {}) as {
        asOfDate?: string;
        method?: CalculationMethod;
      };
      const { settings, projectProgress } = await this.service.updateMilestoneSettings(
        projectId,
        {
          ...body,
          asOfDate: body.asOfDate ?? query.asOfDate,
          method: body.method ?? query.method
        }
      );
      res.status(200).json({
        success: true,
        settings,
        projectProgress
      });
    } catch (error) {
      next(error);
    }
  };

  public getProjectCalendar = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { projectId } = req.params;
      const calendar = await this.service.getProjectCalendar(projectId);
      res.status(200).json({
        success: true,
        projectId: calendar.projectId,
        workingDaysOfWeek: calendar.workingDaysOfWeek,
        holidays: calendar.holidays,
        timezone: calendar.timezone,
        updatedAt: calendar.updatedAt.toISOString()
      });
    } catch (error) {
      next(error);
    }
  };

  public updateProjectCalendar = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { projectId } = req.params;
      const body = res.locals.validatedBody as {
        workingDaysOfWeek: number[];
        holidays: string[];
        timezone: string;
      };
      const calendar = await this.service.updateProjectCalendar(projectId, body);
      res.status(200).json({
        success: true,
        projectId: calendar.projectId,
        workingDaysOfWeek: calendar.workingDaysOfWeek,
        holidays: calendar.holidays,
        timezone: calendar.timezone,
        updatedAt: calendar.updatedAt.toISOString()
      });
    } catch (error) {
      next(error);
    }
  };
}
