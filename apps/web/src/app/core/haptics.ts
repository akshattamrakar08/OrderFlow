import { Injectable } from '@angular/core';

/** Short vibration for taps and results, where the device supports it. */
@Injectable({ providedIn: 'root' })
export class Haptics {
  tap(): void {
    this.vibrate(8);
  }

  success(): void {
    this.vibrate([10, 40, 10]);
  }

  warning(): void {
    this.vibrate([30, 50, 30]);
  }

  private vibrate(pattern: number | number[]): void {
    try {
      navigator.vibrate?.(pattern);
    } catch {
      // vibration is optional
    }
  }
}
