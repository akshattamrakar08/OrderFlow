import { Injectable, signal } from '@angular/core';

export type ToastKind = 'success' | 'error' | 'info';

export interface ToastAction {
  label: string;
  run: () => void;
}

export interface ToastMessage {
  id: number;
  kind: ToastKind;
  text: string;
  action?: ToastAction;
  /** How long it stays, so the countdown bar can match. */
  lifetimeMs: number;
}

const LIFETIME_MS = 3500;
const UNDO_LIFETIME_MS = 6000;

@Injectable({ providedIn: 'root' })
export class Toast {
  private nextId = 1;
  readonly messages = signal<ToastMessage[]>([]);

  success(text: string): void {
    this.show('success', text);
  }

  error(text: string): void {
    this.show('error', text);
  }

  info(text: string): void {
    this.show('info', text);
  }

  /** A message with an Undo button; the thing it undoes is put back when it is pressed. */
  undoable(text: string, undo: () => void): void {
    this.show('info', text, { label: 'Undo', run: undo }, UNDO_LIFETIME_MS);
  }

  /** Runs the action of a message and closes it. */
  act(message: ToastMessage): void {
    message.action?.run();
    this.dismiss(message.id);
  }

  dismiss(id: number): void {
    this.messages.update((list) => list.filter((message) => message.id !== id));
  }

  private show(
    kind: ToastKind,
    text: string,
    action?: ToastAction,
    lifetimeMs = LIFETIME_MS,
  ): void {
    const id = this.nextId++;
    this.messages.update((list) => [...list.slice(-2), { id, kind, text, action, lifetimeMs }]);
    setTimeout(() => this.dismiss(id), lifetimeMs);
  }
}
