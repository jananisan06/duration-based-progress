import { DataSourceMode, env } from '../config/env';
import { IProgressRepository } from './interfaces';
import { MockProgressRepository } from './mockRepository';
import { MongoProgressRepository } from './mongoRepository';

export function createRepository(mode: DataSourceMode = env.dataSource): IProgressRepository {
  if (mode === 'mongodb') {
    return new MongoProgressRepository();
  }
  return new MockProgressRepository();
}

export * from './interfaces';
export * from './mockRepository';
export * from './mongoRepository';
