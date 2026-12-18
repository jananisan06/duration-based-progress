import { Router } from 'express';
import { ProgressController } from '../controllers/progressController';
import {
  createProjectBodySchema,
  createTaskBodySchema,
  patchTaskProgressBodySchema,
  progressQuerySchema,
  projectIdParamSchema,
  taskParamsSchema,
  updateCalendarBodySchema,
  updateMilestoneSettingsBodySchema,
  validateBody,
  validateParams,
  validateQuery
} from '../middleware/validate';

export function createApiRouter(controller: ProgressController): Router {
  const router = Router();

  router.get('/health', controller.getHealth);

  router.get('/projects', controller.listProjects);

  router.post(
    '/projects',
    validateBody(createProjectBodySchema),
    controller.createProject
  );

  router.get(
    '/projects/:projectId/tasks',
    validateParams(projectIdParamSchema),
    controller.listTasks
  );

  router.post(
    '/projects/:projectId/tasks',
    validateParams(projectIdParamSchema),
    validateQuery(progressQuerySchema),
    validateBody(createTaskBodySchema),
    controller.createTask
  );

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
    '/projects/:projectId/milestone-settings',
    validateParams(projectIdParamSchema),
    controller.getMilestoneSettings
  );

  router.patch(
    '/projects/:projectId/milestone-settings',
    validateParams(projectIdParamSchema),
    validateQuery(progressQuerySchema),
    validateBody(updateMilestoneSettingsBodySchema),
    controller.updateMilestoneSettings
  );

  router.get(
    '/projects/:projectId/calendar',
    validateParams(projectIdParamSchema),
    controller.getProjectCalendar
  );

  router.put(
    '/projects/:projectId/calendar',
    validateParams(projectIdParamSchema),
    validateBody(updateCalendarBodySchema),
    controller.updateProjectCalendar
  );

  return router;
}
