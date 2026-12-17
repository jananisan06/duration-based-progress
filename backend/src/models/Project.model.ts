import mongoose, { Schema, Document } from 'mongoose';
import { ProjectRecord } from '../types/domain';

export interface ProjectDocument extends ProjectRecord, Document {}

const ProjectSchema = new Schema<ProjectDocument>(
  {
    projectId: { type: String, required: true, unique: true, trim: true },
    projectName: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    timezone: { type: String, required: true, default: 'UTC' }
  },
  {
    timestamps: true,
    collection: 'projects'
  }
);

export const ProjectModel =
  mongoose.models.Project || mongoose.model<ProjectDocument>('Project', ProjectSchema);
