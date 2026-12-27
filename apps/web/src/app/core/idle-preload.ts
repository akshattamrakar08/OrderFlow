import { Injectable } from '@angular/core';
import { PreloadingStrategy, Route } from '@angular/router';
import { Observable, of, timer } from 'rxjs';
import { mergeMap } from 'rxjs/operators';

export const PRELOAD_DELAY_MS = 3000;

/** Loads the other pages in the background once the first one has settled, so taps feel instant. */
@Injectable({ providedIn: 'root' })
export class IdlePreload implements PreloadingStrategy {
  preload(route: Route, load: () => Observable<unknown>): Observable<unknown> {
    return route.loadComponent || route.loadChildren
      ? timer(PRELOAD_DELAY_MS).pipe(mergeMap(() => load()))
      : of(null);
  }
}
