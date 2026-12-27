import { Component, effect, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { messageOf } from '../../core/api/api-error';
import { CustomersApi } from '../../core/api/customers.api';
import { CustomerChanges } from '../../core/api/models';
import { Session } from '../../core/session';

const TIME_ZONES = Intl.supportedValuesOf('timeZone');

@Component({
  selector: 'app-profile',
  imports: [ReactiveFormsModule, Button, InputText, Message, Select, ToggleSwitch],
  templateUrl: './profile.html',
  styleUrl: './profile.css',
})
export class Profile {
  private readonly session = inject(Session);
  private readonly customers = inject(CustomersApi);
  private readonly router = inject(Router);
  private readonly messages = inject(MessageService);
  private readonly confirmation = inject(ConfirmationService);

  protected readonly customer = this.session.customer;
  protected readonly timeZones = TIME_ZONES;
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly form = inject(FormBuilder).nonNullable.group({
    fullName: ['', Validators.required],
    dateOfBirth: [''],
    locale: ['', Validators.pattern(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/)],
    currencyCode: ['', Validators.pattern(/^[A-Za-z]{3}$/)],
    timeZone: [''],
    notifyByEmail: [true],
    notifyBySms: [false],
    marketingOptIn: [false],
  });

  constructor() {
    effect(() => {
      const customer = this.customer();
      if (!customer) return;
      this.form.reset({
        fullName: customer.fullName ?? '',
        dateOfBirth: customer.dateOfBirth ?? '',
        locale: customer.locale ?? '',
        currencyCode: customer.currencyCode ?? '',
        timeZone: customer.timeZone ?? '',
        notifyByEmail: customer.notifyByEmail,
        notifyBySms: customer.notifyBySms,
        marketingOptIn: customer.marketingOptIn,
      });
    });
  }

  protected save(): void {
    if (this.form.invalid || this.saving()) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    const changes: CustomerChanges = {
      fullName: value.fullName,
      notifyByEmail: value.notifyByEmail,
      notifyBySms: value.notifyBySms,
      marketingOptIn: value.marketingOptIn,
      ...(value.dateOfBirth && { dateOfBirth: value.dateOfBirth }),
      ...(value.locale && { locale: value.locale }),
      ...(value.currencyCode && { currencyCode: value.currencyCode.toUpperCase() }),
      ...(value.timeZone && { timeZone: value.timeZone }),
    };
    this.saving.set(true);
    this.error.set('');
    this.session.update(changes).subscribe({
      next: () => {
        this.saving.set(false);
        this.messages.add({ severity: 'success', summary: 'Profile saved' });
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.error.set(messageOf(error));
      },
    });
  }

  protected confirmDelete(): void {
    this.confirmation.confirm({
      header: 'Delete your account?',
      message: 'This signs you out and closes your account. It cannot be undone.',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Delete account',
      rejectLabel: 'Cancel',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', variant: 'text' },
      accept: () =>
        this.customers.delete().subscribe({
          next: () => {
            this.session.clear();
            this.messages.add({ severity: 'success', summary: 'Account deleted' });
            void this.router.navigate(['/login']);
          },
          error: (error: unknown) =>
            this.messages.add({ severity: 'error', summary: messageOf(error) }),
        }),
    });
  }
}
