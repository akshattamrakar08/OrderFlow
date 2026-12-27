import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AddressesApi } from '../../core/api/addresses.api';
import { messageOf } from '../../core/api/api-error';
import { Address, AddressInput, AddressType } from '../../core/api/models';
import { Confirm } from '../../core/confirm';
import { countries } from '../../core/countries';
import { Haptics } from '../../core/haptics';
import { Toast } from '../../core/toast';
import { Button } from '../../ui/button/button';
import { Icon } from '../../ui/icon/icon';
import { PullToRefresh } from '../../ui/pull-to-refresh/pull-to-refresh';
import { Sheet } from '../../ui/sheet/sheet';
import { Skeleton } from '../../ui/skeleton/skeleton';
import { SwipeRow } from '../../ui/swipe-row/swipe-row';

const PHONE = /^\+[1-9]\d{6,14}$/;
const SWIPE_WIDTH = { withDefault: 168, withoutDefault: 112 };

@Component({
  selector: 'app-addresses',
  imports: [ReactiveFormsModule, Button, Icon, PullToRefresh, Sheet, Skeleton, SwipeRow],
  templateUrl: './addresses.html',
  styleUrl: './addresses.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Addresses implements OnInit {
  private readonly api = inject(AddressesApi);
  private readonly toast = inject(Toast);
  private readonly confirm = inject(Confirm);
  private readonly haptics = inject(Haptics);

  protected readonly countries = countries();
  protected readonly swipeWidth = SWIPE_WIDTH;
  protected readonly types: { label: string; value: AddressType }[] = [
    { label: 'Shipping', value: 'SHIPPING' },
    { label: 'Billing', value: 'BILLING' },
  ];

  protected readonly addresses = signal<Address[]>([]);
  protected readonly loading = signal(true);
  protected readonly refreshing = signal(false);
  protected readonly loadError = signal('');
  protected readonly sheetOpen = signal(false);
  protected readonly editing = signal<Address | null>(null);
  protected readonly saving = signal(false);
  protected readonly formError = signal('');
  protected readonly heading = computed(() => (this.editing() ? 'Edit address' : 'New address'));

  protected readonly form = inject(FormBuilder).nonNullable.group({
    addressType: ['SHIPPING' as AddressType],
    recipientName: ['', Validators.required],
    phoneNumber: ['', Validators.pattern(PHONE)],
    line1: ['', Validators.required],
    line2: [''],
    city: ['', Validators.required],
    stateRegion: [''],
    postalCode: [''],
    countryCode: ['', Validators.required],
    isDefault: [false],
  });

  ngOnInit(): void {
    this.load();
  }

  protected reload(): void {
    this.refreshing.set(true);
    this.load();
  }

  protected countryName(code: string): string {
    return this.countries.find((country) => country.code === code)?.name ?? code;
  }

  protected openAdd(): void {
    this.editing.set(null);
    this.formError.set('');
    this.form.reset({ addressType: 'SHIPPING', isDefault: false });
    this.sheetOpen.set(true);
  }

  protected openEdit(address: Address): void {
    this.editing.set(address);
    this.formError.set('');
    this.form.reset({
      addressType: address.addressType,
      recipientName: address.recipientName,
      phoneNumber: address.phoneNumber ?? '',
      line1: address.line1,
      line2: address.line2 ?? '',
      city: address.city,
      stateRegion: address.stateRegion ?? '',
      postalCode: address.postalCode ?? '',
      countryCode: address.countryCode,
      isDefault: address.isDefault,
    });
    this.sheetOpen.set(true);
  }

  protected save(): void {
    if (this.form.invalid || this.saving()) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    const editing = this.editing();
    const input: AddressInput = {
      addressType: value.addressType,
      recipientName: value.recipientName,
      line1: value.line1,
      city: value.city,
      countryCode: value.countryCode,
      ...((editing || value.isDefault) && { isDefault: value.isDefault }),
      ...(value.phoneNumber && { phoneNumber: value.phoneNumber }),
      ...(editing || value.line2 ? { line2: value.line2 } : {}),
      ...(editing || value.stateRegion ? { stateRegion: value.stateRegion } : {}),
      ...(editing || value.postalCode ? { postalCode: value.postalCode } : {}),
    };

    this.saving.set(true);
    this.formError.set('');
    const request = editing ? this.api.update(editing.id, input) : this.api.add(input);
    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.sheetOpen.set(false);
        this.haptics.success();
        this.toast.success(editing ? 'Address updated' : 'Address added');
        this.load();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.haptics.warning();
        this.formError.set(messageOf(error));
      },
    });
  }

  protected makeDefault(address: Address): void {
    this.api.update(address.id, { isDefault: true }).subscribe({
      next: () => {
        this.haptics.success();
        this.toast.success('Default address changed');
        this.load();
      },
      error: (error: unknown) => this.toast.error(messageOf(error)),
    });
  }

  protected async remove(address: Address): Promise<void> {
    const sure = await this.confirm.ask({
      title: 'Delete this address?',
      message: `${address.line1}, ${address.city}`,
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!sure) return;
    this.api.delete(address.id).subscribe({
      next: () => {
        this.haptics.success();
        this.toast.success('Address deleted');
        this.addresses.update((list) => list.filter((item) => item.id !== address.id));
        this.load();
      },
      error: (error: unknown) => this.toast.error(messageOf(error)),
    });
  }

  private load(): void {
    this.api.list().subscribe({
      next: (addresses) => {
        this.addresses.set(addresses);
        this.loadError.set('');
        this.loading.set(false);
        this.refreshing.set(false);
      },
      error: (error: unknown) => {
        this.loadError.set(messageOf(error));
        this.loading.set(false);
        this.refreshing.set(false);
      },
    });
  }
}
