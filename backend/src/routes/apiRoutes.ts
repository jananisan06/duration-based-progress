import { Router } from 'express';
import { ProgressController } from '../controllers/progressController';
import {
  patchTaskProgressBodySchema,
  progressQuerySchema,
  projectIdParamSchema,
  taskParamsSchema,
  validateBody,
  validateParams,
  validateQuery
} from '../middleware/validate';

export function createApiRouter(controller: ProgressController): Router {
  const router = Router();

  router.get('/health', controller.getHealth);

  router.get('/projects', controller.listProjects);

  router.get(
    '/projects/:projectId/progress',
    validateParams(projectIdParamSchema),
    validateQuery(progressQuerySchema),
    controller.getProjectProgress
  );

  router.get(
    '/projects/:projectId/tasks/:taskId/progress',
    validateParams(taskParamsSchema),
    validateQuery(progressQuerySchema),
    controller.getTaskSubtreeProgress
  );

  router.patch(
    '/projects/:projectId/tasks/:taskId/progress',
    validateParams(taskParamsSchema),
    validateQuery(progressQuerySchema),
    validateBody(patchTaskProgressBodySchema),
    controller.updateTaskProgress
  );

  router.get(
    '/projects/:projectId/calendar',
    validateParams(projectIdParamSchema),
    controller.getProjectCalendar
  );

  return router;
}
