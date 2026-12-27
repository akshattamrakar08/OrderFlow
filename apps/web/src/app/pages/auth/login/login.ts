import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { messageOf } from '../../../core/api/api-error';
import { Haptics } from '../../../core/haptics';
import { Session } from '../../../core/session';
import { Button } from '../../../ui/button/button';
import { PasswordField } from '../../../ui/password-field/password-field';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink, Button, PasswordField],
  templateUrl: './login.html',
  styleUrl: './login.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Login {
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  private readonly haptics = inject(Haptics);

  readonly returnUrl = input<string>();

  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly form = inject(FormBuilder).nonNullable.group({
    identifier: ['', Validators.required],
    password: ['', Validators.required],
  });

  protected submit(): void {
    if (this.form.invalid || this.loading()) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.error.set('');
    this.session.login(this.form.getRawValue()).subscribe({
      next: () => {
        this.haptics.success();
        void this.router.navigateByUrl(this.safeReturnUrl());
      },
      error: (error: unknown) => {
        this.haptics.warning();
        this.error.set(messageOf(error));
        this.loading.set(false);
      },
    });
  }

  private safeReturnUrl(): string {
    const url = this.returnUrl();
    return url?.startsWith('/') && !url.startsWith('//') ? url : '/';
  }
}
