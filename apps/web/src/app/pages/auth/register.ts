import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Password } from 'primeng/password';
import { messageOf } from '../../core/api/api-error';
import { CustomersApi } from '../../core/api/customers.api';
import { RegisterRequest } from '../../core/api/models';

const E164 = /^\+[1-9]\d{6,14}$/;

@Component({
  selector: 'app-register',
  imports: [ReactiveFormsModule, RouterLink, Button, InputText, Password, Message],
  template: `
    <h1>Create your account</h1>
    <form class="form" [formGroup]="form" (ngSubmit)="submit()">
      @if (error()) {
        <p-message severity="error" size="small">{{ error() }}</p-message>
      }
      <div class="field">
        <label for="fullName">Full name</label>
        <input pInputText id="fullName" formControlName="fullName" autocomplete="name" fluid />
      </div>
      <div class="field">
        <label for="email">Email</label>
        <input
          pInputText
          id="email"
          type="email"
          formControlName="email"
          autocomplete="email"
          fluid
        />
      </div>
      <div class="field">
        <label for="phoneNumber">Phone number (optional)</label>
        <input
          pInputText
          id="phoneNumber"
          formControlName="phoneNumber"
          placeholder="+14155550123"
          autocomplete="tel"
          fluid
        />
        @if (form.controls.phoneNumber.touched && form.controls.phoneNumber.invalid) {
          <small>Use the international form, such as +14155550123.</small>
        }
      </div>
      <div class="field">
        <label for="password">Password</label>
        <p-password
          inputId="password"
          formControlName="password"
          [feedback]="false"
          [toggleMask]="true"
          autocomplete="new-password"
          fluid
        />
        <small>At least 10 characters.</small>
      </div>
      <p-button type="submit" label="Create account" [loading]="loading()" fluid />
    </form>
    <p class="muted foot">Already registered? <a routerLink="/login">Sign in</a></p>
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
    }

    a {
      color: var(--p-primary-color);
    }
  `,
})
export class Register {
  private readonly customers = inject(CustomersApi);
  private readonly router = inject(Router);
  private readonly messages = inject(MessageService);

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
        this.messages.add({
          severity: 'success',
          summary: 'Account created',
          detail: 'Enter the confirmation code we sent you.',
        });
        void this.router.navigate(['/confirm'], {
          queryParams: { identifier: email || phoneNumber },
        });
      },
      error: (error: unknown) => {
        this.error.set(messageOf(error));
        this.loading.set(false);
      },
    });
  }
}
