import { Component, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Button } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Password } from 'primeng/password';
import { messageOf } from '../../core/api/api-error';
import { Session } from '../../core/session';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink, Button, InputText, Password, Message],
  template: `
    <h1>Sign in</h1>
    <form class="form" [formGroup]="form" (ngSubmit)="submit()">
      @if (error()) {
        <p-message severity="error" size="small">{{ error() }}</p-message>
      }
      <div class="field">
        <label for="identifier">Email or phone number</label>
        <input
          pInputText
          id="identifier"
          formControlName="identifier"
          autocomplete="username"
          fluid
        />
      </div>
      <div class="field">
        <label for="password">Password</label>
        <p-password
          inputId="password"
          formControlName="password"
          [feedback]="false"
          [toggleMask]="true"
          autocomplete="current-password"
          fluid
        />
      </div>
      <p-button type="submit" label="Sign in" [loading]="loading()" fluid />
    </form>
    <p class="muted foot">
      New here? <a routerLink="/register">Create an account</a><br />
      Have a code? <a routerLink="/confirm">Confirm your account</a>
    </p>
  `,
  styles: `
    h1 {
      margin: 0 0 1.25rem;
      font-size: 1.25rem;
      font-weight: 600;
    }

    .foot {
      margin: 1.25rem 0 0;
      font-size: 0.875rem;
      line-height: 1.7;
    }

    a {
      color: var(--p-primary-color);
    }
  `,
})
export class Login {
  private readonly session = inject(Session);
  private readonly router = inject(Router);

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
      next: () => void this.router.navigateByUrl(this.safeReturnUrl()),
      error: (error: unknown) => {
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
