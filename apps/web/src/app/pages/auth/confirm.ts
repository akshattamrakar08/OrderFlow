import { Component, effect, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { messageOf } from '../../core/api/api-error';
import { CustomersApi } from '../../core/api/customers.api';

@Component({
  selector: 'app-confirm',
  imports: [ReactiveFormsModule, RouterLink, Button, InputText, Message],
  template: `
    <h1>Confirm your account</h1>
    <form class="form" [formGroup]="form" (ngSubmit)="submit()">
      @if (error()) {
        <p-message severity="error" size="small">{{ error() }}</p-message>
      }
      <div class="field">
        <label for="identifier">Email or phone number</label>
        <input pInputText id="identifier" formControlName="identifier" fluid />
      </div>
      <div class="field">
        <label for="code">Confirmation code</label>
        <input
          pInputText
          id="code"
          formControlName="code"
          inputmode="numeric"
          autocomplete="one-time-code"
          fluid
        />
      </div>
      <p-button type="submit" label="Confirm" [loading]="loading()" fluid />
    </form>
    <p class="muted foot"><a routerLink="/login">Back to sign in</a></p>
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
export class Confirm {
  private readonly customers = inject(CustomersApi);
  private readonly router = inject(Router);
  private readonly messages = inject(MessageService);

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
        this.messages.add({
          severity: 'success',
          summary: 'Account confirmed',
          detail: 'You can sign in now.',
        });
        void this.router.navigate(['/login']);
      },
      error: (error: unknown) => {
        this.error.set(messageOf(error));
        this.loading.set(false);
      },
    });
  }
}
