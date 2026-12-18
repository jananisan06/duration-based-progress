import mongoose, { Schema, Document } from 'mongoose';
import { TaskRecord } from '../types/domain';

export interface TaskDocument extends TaskRecord, Document {}

const TaskSchema = new Schema<TaskDocument>(
  {
    taskId: { type: String, required: true, trim: true },
    projectId: { type: String, required: true, trim: true },
    parentId: { type: String, default: null },
    taskName: { type: String, required: true, trim: true },
    taskType: {
      type: String,
      required: true,
      enum: ['PHASE', 'TASK_GROUP', 'LEAF_TASK']
    },
    startDate: { type: String, default: null },
    endDate: { type: String, default: null },
    status: {
      type: String,
      required: true,
      enum: ['NOT_STARTED', 'OPEN', 'IN_PROGRESS', 'COMPLETED', 'CLOSED'],
      default: 'NOT_STARTED'
    },
    activePercentage: {
      type: Number,
      default: null,
      min: 0,
      max: 100
    },
    manualMilestonePercentage: {
      type: Number,
      default: null,
      min: 0,
      max: 100
    },
    isDeleted: { type: Boolean, default: false }
  },
  {
    timestamps: true,
    collection: 'tasks'
  }
);

TaskSchema.index({ projectId: 1, taskId: 1 }, { unique: true });
TaskSchema.index({ projectId: 1, parentId: 1 });
TaskSchema.index({ projectId: 1, isDeleted: 1 });

export const TaskModel =
  mongoose.models.Task || mongoose.model<TaskDocument>('Task', TaskSchema);
