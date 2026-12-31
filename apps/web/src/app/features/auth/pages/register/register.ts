import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { messageOf } from '@core/utils/api-error';
import { CustomersApi } from '@core/services/customers.api';
import { RegisterRequest } from '@core/interfaces/account.interface';
import { Haptics } from '@core/services/haptics';
import { Toast } from '@core/services/toast';
import { Button } from '@shared/ui/button/button';
import { PasswordField } from '@shared/ui/password-field/password-field';

const E164 = /^\+[1-9]\d{6,14}$/;

@Component({
  selector: 'app-register',
  imports: [ReactiveFormsModule, RouterLink, Button, PasswordField],
  templateUrl: './register.html',
  styleUrl: './register.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Register {
  private readonly customers = inject(CustomersApi);
  private readonly router = inject(Router);
  private readonly toast = inject(Toast);
  private readonly haptics = inject(Haptics);

  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly form = inject(FormBuilder).nonNullable.group({
    fullName: ['', Validators.required],
    email: ['', Validators.email],
    phoneNumber: ['', Validators.pattern(E164)],
    password: ['', [Validators.required, Validators.minLength(10)]],
  });

  protected submit(): void {
    const { fullName, email, phoneNumber, password } = this.form.getRawValue();
    if (this.form.invalid || this.loading()) {
      this.form.markAllAsTouched();
      return;
    }
    if (!email && !phoneNumber) {
      this.haptics.warning();
      this.error.set('Enter an email address or a phone number.');
      return;
    }
    const request: RegisterRequest = {
      fullName,
      password,
      ...(email && { email }),
      ...(phoneNumber && { phoneNumber }),
    };
    this.loading.set(true);
    this.error.set('');
    this.customers.register(request).subscribe({
      next: () => {
        this.haptics.success();
        this.toast.success('Account created');
        void this.router.navigate(['/confirm'], {
          queryParams: { identifier: email || phoneNumber },
        });
      },
      error: (error: unknown) => {
        this.haptics.warning();
        this.error.set(messageOf(error));
        this.loading.set(false);
      },
    });
  }
}
