import dotenv from 'dotenv';
import { TaskStatus } from '../types/domain';

dotenv.config();

export type DataSourceMode = 'mock' | 'mongodb';

function parseDataSource(raw: string | undefined): DataSourceMode {
  if (!raw || raw.trim() === '') {
    return 'mock';
  }
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'mongodb') return 'mongodb';
  if (normalized === 'mock') return 'mock';
  throw new Error(
    `Invalid DATA_SOURCE="${raw}". Expected "mock" or "mongodb" (never silently falling back).`
  );
}

function parseNumber(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

export const env = {
  port: parseNumber(process.env.PORT, 4000),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  dataSource: parseDataSource(process.env.DATA_SOURCE),
  mongodbUri: process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/duration_progress_db',
  mongodbDbName: process.env.MONGODB_DB_NAME ?? 'duration_progress_db',
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:4200',
  onTrackTolerance: parseNumber(process.env.ON_TRACK_TOLERANCE, 0.01)
};

/**
 * Proposed configurable business rules for deriving actual progress
 * when an explicit `activePercentage` is unavailable (null or undefined).
 */
export const STATUS_FALLBACK_PERCENTAGES: Record<TaskStatus, number> = {
  NOT_STARTED: 0,
  OPEN: 0,
  IN_PROGRESS: 50,
  COMPLETED: 100,
  CLOSED: 100
};

export const VALID_TASK_STATUSES: ReadonlySet<TaskStatus> = new Set<TaskStatus>([
  'NOT_STARTED',
  'OPEN',
  'IN_PROGRESS',
  'COMPLETED',
  'CLOSED'
]);
