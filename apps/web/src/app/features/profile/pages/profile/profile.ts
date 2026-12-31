import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { messageOf } from '@core/utils/api-error';
import { CustomersApi } from '@core/services/customers.api';
import { CustomerChanges } from '@core/interfaces/account.interface';
import { Confirm } from '@core/services/confirm';
import { Haptics } from '@core/services/haptics';
import { Session } from '@core/services/session';
import { Theme } from '@core/services/theme';
import { Toast } from '@core/services/toast';
import { Button } from '@shared/ui/button/button';
import { Icon } from '@shared/ui/icon/icon';

const TIME_ZONES = Intl.supportedValuesOf('timeZone');

@Component({
  selector: 'app-profile',
  imports: [ReactiveFormsModule, RouterLink, Button, Icon],
  templateUrl: './profile.html',
  styleUrl: './profile.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Profile {
  private readonly session = inject(Session);
  private readonly customers = inject(CustomersApi);
  private readonly router = inject(Router);
  private readonly toast = inject(Toast);
  private readonly confirm = inject(Confirm);
  private readonly haptics = inject(Haptics);

  protected readonly theme = inject(Theme);
  protected readonly customer = this.session.customer;
  protected readonly initial = computed(() => this.session.displayName().charAt(0).toUpperCase());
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
        this.haptics.success();
        this.toast.success('Profile saved');
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.haptics.warning();
        this.error.set(messageOf(error));
      },
    });
  }

  protected async signOut(): Promise<void> {
    await this.session.logout();
    await this.router.navigate(['/login']);
  }

  protected async deleteAccount(): Promise<void> {
    const sure = await this.confirm.ask({
      title: 'Delete your account?',
      message: 'This signs you out and closes your account. It cannot be undone.',
      confirmLabel: 'Delete account',
      danger: true,
    });
    if (!sure) return;
    this.customers.delete().subscribe({
      next: () => {
        this.session.clear();
        this.toast.success('Account deleted');
        void this.router.navigate(['/login']);
      },
      error: (error: unknown) => this.toast.error(messageOf(error)),
    });
  }
}
