import { computed, inject, Injectable, signal } from '@angular/core';
import { OrderLineInput } from '../interfaces/order.interface';
import { Session } from '@core/services/session';

export const MAX_LINES = 50;
export const MAX_UNITS = 1000;

interface StoredDraft {
  quantities: Record<string, number>;
  key: string;
  /** The items the key was made for. */
  signature: string;
}

/**
 * The basket being ordered and its idempotency key. Both are kept in sessionStorage, per customer,
 * so a retry after a reload still sends the same key and cannot create a second order.
 */
@Injectable({ providedIn: 'root' })
export class OrderDraft {
  private readonly session = inject(Session);

  readonly quantities = signal<Record<string, number>>({});
  readonly lines = computed<OrderLineInput[]>(() =>
    Object.entries(this.quantities()).map(([productId, quantity]) => ({ productId, quantity })),
  );

  private key = '';
  private signature = '';

  restore(): void {
    const stored = this.read();
    this.quantities.set(stored?.quantities ?? {});
    this.key = stored?.key ?? '';
    this.signature = stored?.signature ?? '';
  }

  set(productId: string, quantity: number): void {
    const next = { ...this.quantities() };
    if (quantity <= 0) delete next[productId];
    else if (productId in next || Object.keys(next).length < MAX_LINES) {
      next[productId] = Math.min(quantity, MAX_UNITS);
    }
    this.quantities.set(next);
    this.save();
  }

  /** The key for the current basket: the same one until the items change. */
  keyForBasket(): string {
    const signature = this.lines()
      .map((line) => `${line.productId}:${line.quantity}`)
      .sort()
      .join(',');
    if (!this.key || signature !== this.signature) {
      this.key = randomKey();
      this.signature = signature;
      this.save();
    }
    return this.key;
  }

  /** After the server accepted the order. */
  clear(): void {
    this.quantities.set({});
    this.key = '';
    this.signature = '';
    sessionStorage.removeItem(this.storageKey());
  }

  private save(): void {
    const draft: StoredDraft = {
      quantities: this.quantities(),
      key: this.key,
      signature: this.signature,
    };
    sessionStorage.setItem(this.storageKey(), JSON.stringify(draft));
  }

  private read(): StoredDraft | null {
    try {
      return JSON.parse(sessionStorage.getItem(this.storageKey()) ?? 'null') as StoredDraft | null;
    } catch {
      return null;
    }
  }

  private storageKey(): string {
    return `orderflow.order-draft.${this.session.customer()?.id ?? 'unknown'}`;
  }
}

/** `crypto.randomUUID` needs HTTPS or localhost; this also works on a phone over the LAN. */
function randomKey(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}
