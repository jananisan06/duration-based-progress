import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  ProjectCalendarResponse,
  ProjectListResponse,
  ProjectProgressResponse,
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

  public getProjectProgress(
    projectId: string,
    asOfDate?: string,
    includeHierarchy: boolean = true
  ): Observable<ProjectProgressResponse> {
    let params = new HttpParams().set('includeHierarchy', String(includeHierarchy));
    if (asOfDate) {
      params = params.set('asOfDate', asOfDate);
    }
    return this.http.get<ProjectProgressResponse>(
      `${this.baseUrl}/projects/${encodeURIComponent(projectId)}/progress`,
      { params }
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

  public getProjectCalendar(projectId: string): Observable<ProjectCalendarResponse> {
    return this.http.get<ProjectCalendarResponse>(
      `${this.baseUrl}/projects/${encodeURIComponent(projectId)}/calendar`
    );
  }
}
