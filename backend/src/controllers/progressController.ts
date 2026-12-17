import { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { DataSourceMode, env } from '../config/env';
import { ProgressService } from '../services/progressService';
import { TaskStatus } from '../types/domain';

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
      };

      const result = await this.service.getProjectProgress(
        projectId,
        query.asOfDate,
        query.includeHierarchy ?? true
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
      const query = (res.locals.validatedQuery ?? {}) as { asOfDate?: string };

      const result = await this.service.getTaskSubtreeProgress(
        projectId,
        taskId,
        query.asOfDate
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
      };
      const query = (res.locals.validatedQuery ?? {}) as { asOfDate?: string };

      const result = await this.service.updateLeafTaskProgress(projectId, taskId, {
        status: body.status,
        activePercentage: body.activePercentage,
        asOfDate: body.asOfDate ?? query.asOfDate
      });

      res.status(200).json(result);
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
}
