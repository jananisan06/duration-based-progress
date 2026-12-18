import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { ValidationError } from '../types/errors';
import { isValidIsoDate, isValidTimezone } from '../utils/dateUtils';

const idPattern = /^[A-Za-z0-9_-]{1,64}$/;

const isoDateField = z
  .string()
  .trim()
  .refine(isValidIsoDate, 'Date must be a valid YYYY-MM-DD calendar date');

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
  asOfDate: isoDateField.optional(),
  includeHierarchy: z
    .enum(['true', 'false'])
    .optional()
    .transform((val) => (val === undefined ? true : val === 'true')),
  method: z
    .enum(['duration', 'milestone'], {
      errorMap: () => ({
        message: 'method must be either "duration" or "milestone"'
      })
    })
    .optional()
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
            invalid_type_error:
              'activePercentage must be a finite number between 0 and 100 or null'
          })
          .min(0, 'activePercentage cannot be less than 0')
          .max(100, 'activePercentage cannot be greater than 100')
          .refine(Number.isFinite, 'activePercentage must be a finite number'),
        z.null()
      ])
      .optional(),
    asOfDate: isoDateField.optional(),
    method: z.enum(['duration', 'milestone']).optional()
  })
  .refine(
    (data) => data.status !== undefined || data.activePercentage !== undefined,
    {
      message: 'Request body must include at least one of status or activePercentage'
    }
  );

export const createProjectBodySchema = z
  .object({
    projectId: z
      .string()
      .trim()
      .regex(idPattern, 'projectId must be 1-64 alphanumeric, underscore, or hyphen characters')
      .optional(),
    projectName: z.string().trim().min(1, 'projectName is required').max(150),
    description: z.string().trim().max(1000).optional().default(''),
    timezone: z
      .string()
      .trim()
      .min(1)
      .refine(isValidTimezone, 'timezone must be a valid IANA timezone')
      .optional()
      .default('Asia/Kolkata'),
    startDate: z.union([isoDateField, z.null()]).optional().default(null),
    endDate: z.union([isoDateField, z.null()]).optional().default(null),
    workingDaysOfWeek: z
      .array(z.number().int().min(0).max(6))
      .min(1, 'At least one working day of week is required')
      .max(7)
      .optional()
      .default([1, 2, 3, 4, 5]),
    holidays: z.array(isoDateField).optional().default([]),
    defaultCalculationMethod: z
      .enum(['duration', 'milestone'])
      .optional()
      .default('duration'),
    milestoneValidationMode: z
      .enum(['STRICT', 'NORMALIZATION', 'FLEXIBLE'])
      .optional()
      .default('STRICT')
  })
  .refine(
    (d) => !(d.startDate && d.endDate && d.endDate < d.startDate),
    { message: 'endDate cannot be earlier than startDate' }
  );

export const createTaskBodySchema = z
  .object({
    taskId: z
      .string()
      .trim()
      .regex(idPattern, 'taskId must be 1-64 alphanumeric, underscore, or hyphen characters')
      .optional(),
    taskName: z.string().trim().min(1, 'taskName is required').max(200),
    taskType: z.enum(['PHASE', 'TASK_GROUP', 'LEAF_TASK'], {
      errorMap: () => ({
        message: 'taskType must be one of PHASE, TASK_GROUP, LEAF_TASK'
      })
    }),
    parentId: z.union([z.string().trim().regex(idPattern), z.null()]).optional().default(null),
    startDate: z.union([isoDateField, z.null()]).optional().default(null),
    endDate: z.union([isoDateField, z.null()]).optional().default(null),
    status: z
      .enum(['NOT_STARTED', 'OPEN', 'IN_PROGRESS', 'COMPLETED', 'CLOSED'])
      .optional()
      .default('NOT_STARTED'),
    activePercentage: z
      .union([
        z
          .number()
          .min(0, 'activePercentage cannot be less than 0')
          .max(100, 'activePercentage cannot be greater than 100')
          .refine(Number.isFinite, 'activePercentage must be finite'),
        z.null()
      ])
      .optional()
      .default(null),
    manualMilestonePercentage: z
      .union([
        z
          .number()
          .min(0, 'manualMilestonePercentage cannot be less than 0')
          .max(100, 'manualMilestonePercentage cannot be greater than 100')
          .refine(Number.isFinite, 'manualMilestonePercentage must be finite'),
        z.null()
      ])
      .optional()
      .default(null),
    asOfDate: isoDateField.optional(),
    method: z.enum(['duration', 'milestone']).optional()
  })
  .refine(
    (d) => !(d.startDate && d.endDate && d.endDate < d.startDate),
    { message: 'endDate cannot be earlier than startDate' }
  );

export const updateMilestoneSettingsBodySchema = z.object({
  defaultCalculationMethod: z.enum(['duration', 'milestone']).optional(),
  milestoneValidationMode: z.enum(['STRICT', 'NORMALIZATION', 'FLEXIBLE'], {
    errorMap: () => ({
      message: 'milestoneValidationMode must be STRICT, NORMALIZATION, or FLEXIBLE'
    })
  }),
  expectedVersion: z.number().int().min(1).optional(),
  weights: z.record(
    z.string().trim().regex(idPattern),
    z.union([
      z
        .number()
        .min(0, 'Weightage cannot be negative')
        .max(100, 'Weightage cannot exceed 100')
        .refine(Number.isFinite, 'Weightage must be a finite number'),
      z.null()
    ])
  ),
  asOfDate: isoDateField.optional(),
  method: z.enum(['duration', 'milestone']).optional()
});

export const updateCalendarBodySchema = z.object({
  workingDaysOfWeek: z
    .array(z.number().int().min(0).max(6))
    .min(1, 'At least one working day of week is required')
    .max(7),
  holidays: z.array(isoDateField),
  timezone: z
    .string()
    .trim()
    .min(1)
    .refine(isValidTimezone, 'timezone must be a valid IANA timezone')
});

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
