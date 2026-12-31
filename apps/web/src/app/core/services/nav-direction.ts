import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';
import { NavigationStart, Router } from '@angular/router';
import { NAV_ITEMS } from '../constants/nav.constant';

const DEPTH_STEP = 10;
const UNKNOWN = 99;

/** Where a url sits: the tab it belongs to, then how deep it is inside that tab. */
export function rank(url: string): number {
  const segments = url.split(/[?#]/)[0].split('/').filter(Boolean);
  const tab = NAV_ITEMS.findIndex((item) => item.path === (segments[0] ?? ''));
  return (tab === -1 ? UNKNOWN : tab) * DEPTH_STEP + segments.length;
}

/**
 * Tells the page transition which way you are travelling, as `data-nav` on <html>: moving to a
 * later tab or deeper into one slides forward (left), the other way slides back (right).
 */
@Injectable({ providedIn: 'root' })
export class NavDirection {
  private readonly root = inject(DOCUMENT).documentElement;
  private readonly router = inject(Router);
  private current = rank(this.router.url);

  constructor() {
    this.router.events.subscribe((event) => {
      if (!(event instanceof NavigationStart)) return;
      const next = rank(event.url);
      this.root.dataset['nav'] = next < this.current ? 'back' : 'forward';
      this.current = next;
    });
  }
}
