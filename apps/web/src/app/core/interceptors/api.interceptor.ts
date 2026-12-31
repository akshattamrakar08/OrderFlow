import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { API_HEADER, API_URL } from '../constants/api.constant';

/** The last step before the network: the API's address and the headers every call carries. */
export const apiInterceptor: HttpInterceptorFn = (request, next) => {
  const base = inject(API_URL);
  return next(
    request.clone({
      url: request.url.startsWith('/') ? base + request.url : request.url,
      setHeaders: { [API_HEADER.ACCEPT]: 'application/json' },
    }),
  );
};
