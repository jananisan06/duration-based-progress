import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { ValidationError } from '../types/errors';
import { isValidIsoDate } from '../utils/dateUtils';

const idPattern = /^[A-Za-z0-9_-]{1,64}$/;

export const projectIdParamSchema = z.object({
  projectId: z
    .string()
    .trim()
    .regex(idPattern, 'projectId must be 1-64 alphanumeric, underscore, or hyphen characters')
});

export const taskParamsSchema = z.object({
  projectId: z
    .string()
    .trim()
    .regex(idPattern, 'projectId must be 1-64 alphanumeric, underscore, or hyphen characters'),
  taskId: z
    .string()
    .trim()
    .regex(idPattern, 'taskId must be 1-64 alphanumeric, underscore, or hyphen characters')
});

export const progressQuerySchema = z.object({
  asOfDate: z
    .string()
    .trim()
    .refine(isValidIsoDate, 'asOfDate must be a valid YYYY-MM-DD calendar date')
    .optional(),
  includeHierarchy: z
    .enum(['true', 'false'])
    .optional()
    .transform((val) => (val === undefined ? true : val === 'true'))
});

export const patchTaskProgressBodySchema = z
  .object({
    status: z
      .enum(['NOT_STARTED', 'OPEN', 'IN_PROGRESS', 'COMPLETED', 'CLOSED'], {
        errorMap: () => ({
          message:
            'status must be one of NOT_STARTED, OPEN, IN_PROGRESS, COMPLETED, CLOSED'
        })
      })
      .optional(),
    activePercentage: z
      .union([
        z
          .number({
            invalid_type_error: 'activePercentage must be a finite number between 0 and 100 or null'
          })
          .min(0, 'activePercentage cannot be less than 0')
          .max(100, 'activePercentage cannot be greater than 100')
          .refine(Number.isFinite, 'activePercentage must be a finite number'),
        z.null()
      ])
      .optional(),
    asOfDate: z
      .string()
      .trim()
      .refine(isValidIsoDate, 'asOfDate must be a valid YYYY-MM-DD calendar date')
      .optional()
  })
  .refine(
    (data) => data.status !== undefined || data.activePercentage !== undefined,
    {
      message: 'Request body must include at least one of status or activePercentage'
    }
  );

export function validateParams<T extends z.ZodTypeAny>(schema: T) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.params);
    if (!result.success) {
      next(
        new ValidationError(
          result.error.errors.map((e) => e.message).join('; '),
          result.error.flatten()
        )
      );
      return;
    }
    req.params = result.data;
    next();
  };
}

export function validateQuery<T extends z.ZodTypeAny>(schema: T) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      next(
        new ValidationError(
          result.error.errors.map((e) => e.message).join('; '),
          result.error.flatten()
        )
      );
      return;
    }
    res.locals.validatedQuery = result.data;
    next();
  };
}

export function validateBody<T extends z.ZodTypeAny>(schema: T) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      next(
        new ValidationError(
          result.error.errors.map((e) => e.message).join('; '),
          result.error.flatten()
        )
      );
      return;
    }
    res.locals.validatedBody = result.data;
    next();
  };
}
