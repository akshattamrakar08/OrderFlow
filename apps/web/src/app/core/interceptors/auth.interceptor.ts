import { HttpErrorResponse, HttpInterceptorFn, HttpStatusCode } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, finalize, Observable, shareReplay, switchMap, throwError } from 'rxjs';
import { API_PATH } from '../constants/api.constant';
import { AuthApi } from '../services/auth.api';
import { Session } from '../services/session';

let refreshing: Observable<unknown> | undefined;

/** On a 401, asks for a new access cookie once (shared by parallel calls) and repeats the request. */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AuthApi);
  const session = inject(Session);
  const router = inject(Router);

  return next(request).pipe(
    catchError((error: unknown) => {
      const isAuthCall = request.url.startsWith(`${API_PATH.AUTH}/`);
      if (
        !(error instanceof HttpErrorResponse) ||
        error.status !== HttpStatusCode.Unauthorized ||
        isAuthCall
      ) {
        return throwError(() => error);
      }

      refreshing ??= auth.refresh().pipe(
        shareReplay(1),
        finalize(() => (refreshing = undefined)),
      );
      return refreshing.pipe(
        switchMap(() => next(request)),
        catchError((refreshError: unknown) => {
          const wasSignedIn = session.signedIn();
          session.clear();
          if (wasSignedIn) void router.navigate(['/login']);
          return throwError(() =>
            refreshError instanceof HttpErrorResponse ? error : refreshError,
          );
        }),
      );
    }),
  );
};
