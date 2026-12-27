import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { messageOf } from '../../../core/api/api-error';
import { CustomersApi } from '../../../core/api/customers.api';
import { Haptics } from '../../../core/haptics';
import { Toast } from '../../../core/toast';
import { Button } from '../../../ui/button/button';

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

  readonly identifier = input('');

  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly form = inject(FormBuilder).nonNullable.group({
    identifier: ['', Validators.required],
    code: ['', Validators.required],
  });

  constructor() {
    effect(() => this.form.controls.identifier.setValue(this.identifier()));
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
