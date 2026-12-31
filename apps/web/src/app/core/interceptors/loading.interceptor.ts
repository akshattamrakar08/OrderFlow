import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { finalize } from 'rxjs';
import { Loading } from '../services/loading';

export const loadingInterceptor: HttpInterceptorFn = (request, next) => {
  const loading = inject(Loading);
  loading.begin();
  return next(request).pipe(finalize(() => loading.end()));
};
