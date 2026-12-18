import mongoose, { Schema, Document } from 'mongoose';
import { ProjectRecord } from '../types/domain';

export interface ProjectDocument extends ProjectRecord, Document {}

const ProjectSchema = new Schema<ProjectDocument>(
  {
    projectId: { type: String, required: true, unique: true, trim: true },
    projectName: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    timezone: { type: String, required: true, default: 'UTC' },
    startDate: { type: String, default: null },
    endDate: { type: String, default: null },
    defaultCalculationMethod: {
      type: String,
      enum: ['duration', 'milestone'],
      default: 'duration'
    },
    milestoneValidationMode: {
      type: String,
      enum: ['STRICT', 'NORMALIZATION', 'FLEXIBLE'],
      default: 'STRICT'
    },
    milestoneConfigStatus: {
      type: String,
      enum: ['UNCONFIGURED', 'DRAFT', 'FINALIZED'],
      default: 'UNCONFIGURED'
    },
    milestoneConfigVersion: {
      type: Number,
      default: 1,
      min: 1
    },
    milestoneWeights: {
      type: Schema.Types.Mixed,
      default: () => ({})
    }
  },
  {
    timestamps: true,
    collection: 'projects'
  }
);

export const ProjectModel =
  mongoose.models.Project || mongoose.model<ProjectDocument>('Project', ProjectSchema);
