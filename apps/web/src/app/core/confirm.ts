import { Injectable, signal } from '@angular/core';

export interface ConfirmRequest {
  title: string;
  message?: string;
  confirmLabel?: string;
  danger?: boolean;
}

@Injectable({ providedIn: 'root' })
export class Confirm {
  private resolver: ((answer: boolean) => void) | undefined;

  /** Stays set after an answer so the closing animation still has its text. */
  readonly current = signal<ConfirmRequest>({ title: '' });
  readonly visible = signal(false);

  ask(request: ConfirmRequest): Promise<boolean> {
    this.resolver?.(false);
    this.current.set(request);
    this.visible.set(true);
    return new Promise((resolve) => (this.resolver = resolve));
  }

  answer(answer: boolean): void {
    this.visible.set(false);
    this.resolver?.(answer);
    this.resolver = undefined;
  }
}
