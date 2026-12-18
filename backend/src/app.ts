import cors from 'cors';
import express, { Express } from 'express';
import { env } from './config/env';
import { ProgressController } from './controllers/progressController';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { createRepository, IProgressRepository, MongoProgressRepository } from './repositories';
import { createApiRouter } from './routes/apiRoutes';
import { ProgressService } from './services/progressService';

export interface CreateAppOptions {
  repository?: IProgressRepository;
}

export function createApp(options: CreateAppOptions = {}): Express {
  const app = express();
  const repository = options.repository ?? createRepository(env.dataSource);
  const activeDataSource =
    repository instanceof MongoProgressRepository ? 'mongodb' : 'mock';
  const service = new ProgressService(repository);
  const controller = new ProgressController(service, activeDataSource);

  const allowedOrigins = env.corsOrigin
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin) || allowedOrigins.includes('*')) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization']
    })
  );

  app.use(express.json({ limit: '1mb' }));

  app.use('/api', createApiRouter(controller));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
