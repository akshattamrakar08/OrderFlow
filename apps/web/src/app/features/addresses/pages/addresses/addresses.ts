import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AddressesApi } from '../../services/addresses.api';
import { messageOf } from '@core/utils/api-error';
import { ADDRESS_TYPE } from '../../enums/address.enum';
import { Address, AddressInput } from '../../interfaces/address.interface';
import { Confirm } from '@core/services/confirm';
import { countries } from '@core/constants/countries.constant';
import { Haptics } from '@core/services/haptics';
import { Toast } from '@core/services/toast';
import { Button } from '@shared/ui/button/button';
import { Icon } from '@shared/ui/icon/icon';
import { PullToRefresh } from '@shared/ui/pull-to-refresh/pull-to-refresh';
import { Sheet } from '@shared/ui/sheet/sheet';
import { ListState } from '@shared/ui/list-state/list-state';
import { SwipeRow } from '@shared/directives/swipe-row/swipe-row';

const PHONE = /^\+[1-9]\d{6,14}$/;
const SWIPE_WIDTH = { withDefault: 168, withoutDefault: 112 };

@Component({
  selector: 'app-addresses',
  imports: [ReactiveFormsModule, Button, Icon, PullToRefresh, Sheet, ListState, SwipeRow],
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
  protected readonly types: { label: string; value: ADDRESS_TYPE }[] = [
    { label: 'Shipping', value: ADDRESS_TYPE.SHIPPING },
    { label: 'Billing', value: ADDRESS_TYPE.BILLING },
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
    addressType: [ADDRESS_TYPE.SHIPPING],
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
    this.form.reset({ addressType: ADDRESS_TYPE.SHIPPING, isDefault: false });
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
