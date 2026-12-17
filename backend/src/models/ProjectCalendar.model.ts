import mongoose, { Schema, Document } from 'mongoose';
import { ProjectCalendarRecord } from '../types/domain';

export interface ProjectCalendarDocument extends ProjectCalendarRecord, Document {}

const ProjectCalendarSchema = new Schema<ProjectCalendarDocument>(
  {
    projectId: { type: String, required: true, unique: true, trim: true },
    workingDaysOfWeek: { type: [Number], required: true, default: [1, 2, 3, 4, 5] },
    holidays: { type: [String], required: true, default: [] },
    timezone: { type: String, required: true, default: 'UTC' }
  },
  {
    timestamps: { createdAt: false, updatedAt: true },
    collection: 'project_calendars'
  }
);

export const ProjectCalendarModel =
  mongoose.models.ProjectCalendar ||
  mongoose.model<ProjectCalendarDocument>('ProjectCalendar', ProjectCalendarSchema);
