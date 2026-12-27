import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import {
  provideRouter,
  withComponentInputBinding,
  withPreloading,
  withViewTransitions,
} from '@angular/router';
import { authInterceptor } from './core/auth.interceptor';
import { IdlePreload } from './core/idle-preload';
import { loadingInterceptor } from './core/loading.interceptor';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withViewTransitions(),
      withPreloading(IdlePreload),
    ),
    provideHttpClient(withInterceptors([loadingInterceptor, authInterceptor])),
  ],
};
