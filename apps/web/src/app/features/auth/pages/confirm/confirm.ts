import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { messageOf } from '@core/utils/api-error';
import { CustomersApi } from '@core/services/customers.api';
import { Haptics } from '@core/services/haptics';
import { Toast } from '@core/services/toast';
import { Button } from '@shared/ui/button/button';

const RESEND_COOLDOWN_SECONDS = 60;
const TICK_MS = 1_000;

@Component({
  selector: 'app-confirm',
  imports: [ReactiveFormsModule, RouterLink, Button],
  templateUrl: './confirm.html',
  styleUrl: './confirm.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Confirm {
  private readonly customers = inject(CustomersApi);
  private readonly router = inject(Router);
  private readonly toast = inject(Toast);
  private readonly haptics = inject(Haptics);
  private readonly destroyRef = inject(DestroyRef);
  private timer?: ReturnType<typeof setInterval>;

  readonly identifier = input('');

  protected readonly loading = signal(false);
  protected readonly error = signal('');
  /** Seconds before a new code can be asked for; 0 when it can. */
  protected readonly waitSeconds = signal(RESEND_COOLDOWN_SECONDS);
  protected readonly resending = signal(false);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    identifier: ['', Validators.required],
    code: ['', Validators.required],
  });

  constructor() {
    effect(() => this.form.controls.identifier.setValue(this.identifier()));
    this.startCooldown();
    this.destroyRef.onDestroy(() => clearInterval(this.timer));
  }

  protected resend(): void {
    const identifier = this.form.controls.identifier.value.trim();
    if (!identifier || this.waitSeconds() > 0 || this.resending()) {
      return;
    }
    this.resending.set(true);
    this.error.set('');
    this.customers.resendConfirmation({ identifier }).subscribe({
      next: () => {
        this.haptics.success();
        this.toast.success('If that account is waiting, a new code is on its way.');
        this.resending.set(false);
        this.startCooldown();
      },
      error: (error: unknown) => {
        this.haptics.warning();
        this.error.set(messageOf(error));
        this.resending.set(false);
      },
    });
  }

  private startCooldown(): void {
    clearInterval(this.timer);
    this.waitSeconds.set(RESEND_COOLDOWN_SECONDS);
    this.timer = setInterval(() => {
      this.waitSeconds.update((seconds) => Math.max(0, seconds - 1));
      if (this.waitSeconds() === 0) {
        clearInterval(this.timer);
      }
    }, TICK_MS);
  }

  protected submit(): void {
    if (this.form.invalid || this.loading()) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.error.set('');
    this.customers.confirm(this.form.getRawValue()).subscribe({
      next: () => {
        this.haptics.success();
        this.toast.success('Account confirmed. You can sign in now.');
        void this.router.navigate(['/login']);
      },
      error: (error: unknown) => {
        this.haptics.warning();
        this.error.set(messageOf(error));
        this.loading.set(false);
      },
    });
  }
}
