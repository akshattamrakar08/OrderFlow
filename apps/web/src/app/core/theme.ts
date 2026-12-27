import { Injectable, signal } from '@angular/core';

const STORAGE_KEY = 'orderflow-theme';
const DARK_CLASS = 'app-dark';

function readStored(): boolean {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) return stored === 'dark';
  } catch {
    // storage can be blocked; fall back to the system setting
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}

@Injectable({ providedIn: 'root' })
export class Theme {
  readonly dark = signal(readStored());

  constructor() {
    this.apply();
  }

  toggle(): void {
    this.dark.update((value) => !value);
    this.apply();
    try {
      localStorage.setItem(STORAGE_KEY, this.dark() ? 'dark' : 'light');
    } catch {
      // the choice just won't be remembered
    }
  }

  private apply(): void {
    document.documentElement.classList.toggle(DARK_CLASS, this.dark());
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', this.dark() ? '#09090b' : '#f6f6f8');
  }
}
