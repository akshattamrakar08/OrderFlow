import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { providePrimeNG } from 'primeng/config';
import { DARK_MODE_SELECTOR, OrderFlowPreset } from './core/theme-preset';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    providePrimeNG({
      theme: { preset: OrderFlowPreset, options: { darkModeSelector: DARK_MODE_SELECTOR } },
    }),
  ],
};
