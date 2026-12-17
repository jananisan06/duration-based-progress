import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { catchError, throwError } from 'rxjs';
import { ApiErrorPayload } from '../models/progress.models';

export const httpErrorInterceptor: HttpInterceptorFn = (req, next) => {
  return next(req).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse) {
        if (error.status === 0) {
          return throwError(
            () =>
              new Error(
                'Unable to reach the backend API server. Verify that the backend service is running on port 4000.'
              )
          );
        }

        const payload = error.error as ApiErrorPayload | undefined;
        const message =
          payload?.error?.message ||
          error.message ||
          `Request failed with status ${error.status}`;
        return throwError(() => new Error(message));
      }

      return throwError(() =>
        error instanceof Error ? error : new Error('An unexpected error occurred.')
      );
    })
  );
};
