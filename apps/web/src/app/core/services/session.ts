import { computed, inject, Injectable, signal } from '@angular/core';
import { catchError, firstValueFrom, of, switchMap, tap } from 'rxjs';
import { AuthApi } from './auth.api';
import { CustomersApi } from './customers.api';
import { Customer, CustomerChanges, LoginRequest } from '../interfaces/account.interface';

@Injectable({ providedIn: 'root' })
export class Session {
  private readonly auth = inject(AuthApi);
  private readonly customers = inject(CustomersApi);
  private restored: Promise<void> | undefined;

  readonly customer = signal<Customer | null>(null);
  readonly signedIn = computed(() => this.customer() !== null);
  readonly displayName = computed(() => {
    const customer = this.customer();
    return customer?.fullName || customer?.email || customer?.phoneNumber || '';
  });

  restore(): Promise<void> {
    this.restored ??= firstValueFrom(
      this.customers.get().pipe(
        tap((customer) => this.customer.set(customer)),
        catchError(() => of(null)),
      ),
    ).then(() => undefined);
    return this.restored;
  }

  login(request: LoginRequest) {
    return this.auth.login(request).pipe(
      switchMap(() => this.customers.get()),
      tap((customer) => {
        this.customer.set(customer);
        this.restored = Promise.resolve();
      }),
    );
  }

  async logout(): Promise<void> {
    try {
      await firstValueFrom(this.auth.logout());
    } finally {
      this.clear();
    }
  }

  update(changes: CustomerChanges) {
    return this.customers.update(changes).pipe(
      switchMap(() => this.customers.get()),
      tap((customer) => this.customer.set(customer)),
    );
  }

  clear(): void {
    this.customer.set(null);
    this.restored = Promise.resolve();
  }
}
