import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  CalculationMethod,
  CreateProjectRequest,
  CreateProjectResponse,
  CreateTaskRequest,
  CreateTaskResponse,
  MilestoneSettingsResponse,
  ProjectCalendarResponse,
  ProjectListResponse,
  ProjectProgressResponse,
  UpdateCalendarRequest,
  UpdateMilestoneSettingsRequest,
  UpdateMilestoneSettingsResponse,
  UpdateTaskProgressRequest,
  UpdateTaskProgressResponse
} from '../models/progress.models';

@Injectable({ providedIn: 'root' })
export class ProgressApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiBaseUrl;

  public getProjects(): Observable<ProjectListResponse> {
    return this.http.get<ProjectListResponse>(`${this.baseUrl}/projects`);
  }

  public createProject(payload: CreateProjectRequest): Observable<CreateProjectResponse> {
    return this.http.post<CreateProjectResponse>(`${this.baseUrl}/projects`, payload);
  }

  public getProjectProgress(
    projectId: string,
    asOfDate?: string,
    includeHierarchy: boolean = true,
    method?: CalculationMethod
  ): Observable<ProjectProgressResponse> {
    let params = new HttpParams().set('includeHierarchy', String(includeHierarchy));
    if (asOfDate) {
      params = params.set('asOfDate', asOfDate);
    }
    if (method) {
      params = params.set('method', method);
    }
    return this.http.get<ProjectProgressResponse>(
      `${this.baseUrl}/projects/${encodeURIComponent(projectId)}/progress`,
      { params }
    );
  }

  public createTask(
    projectId: string,
    payload: CreateTaskRequest
  ): Observable<CreateTaskResponse> {
    return this.http.post<CreateTaskResponse>(
      `${this.baseUrl}/projects/${encodeURIComponent(projectId)}/tasks`,
      payload
    );
  }

  public updateLeafTaskProgress(
    projectId: string,
    taskId: string,
    payload: UpdateTaskProgressRequest
  ): Observable<UpdateTaskProgressResponse> {
    return this.http.patch<UpdateTaskProgressResponse>(
      `${this.baseUrl}/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}/progress`,
      payload
    );
  }

  public getMilestoneSettings(projectId: string): Observable<MilestoneSettingsResponse> {
    return this.http.get<MilestoneSettingsResponse>(
      `${this.baseUrl}/projects/${encodeURIComponent(projectId)}/milestone-settings`
    );
  }

  public updateMilestoneSettings(
    projectId: string,
    payload: UpdateMilestoneSettingsRequest
  ): Observable<UpdateMilestoneSettingsResponse> {
    return this.http.patch<UpdateMilestoneSettingsResponse>(
      `${this.baseUrl}/projects/${encodeURIComponent(projectId)}/milestone-settings`,
      payload
    );
  }

  public getProjectCalendar(projectId: string): Observable<ProjectCalendarResponse> {
    return this.http.get<ProjectCalendarResponse>(
      `${this.baseUrl}/projects/${encodeURIComponent(projectId)}/calendar`
    );
  }

  public updateProjectCalendar(
    projectId: string,
    payload: UpdateCalendarRequest
  ): Observable<ProjectCalendarResponse> {
    return this.http.put<ProjectCalendarResponse>(
      `${this.baseUrl}/projects/${encodeURIComponent(projectId)}/calendar`,
      payload
    );
  }
}
