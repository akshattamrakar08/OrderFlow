import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';
import { SelectButton } from 'primeng/selectbutton';
import { Tag } from 'primeng/tag';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { messageOf } from '../../core/api/api-error';
import { AddressesApi } from '../../core/api/addresses.api';
import { Address, AddressInput, AddressType } from '../../core/api/models';
import { countries } from '../../core/countries';

const PHONE = /^\+[1-9]\d{6,14}$/;

@Component({
  selector: 'app-addresses',
  imports: [
    ReactiveFormsModule,
    Button,
    Dialog,
    InputText,
    Message,
    Select,
    SelectButton,
    Tag,
    ToggleSwitch,
  ],
  templateUrl: './addresses.html',
  styleUrl: './addresses.css',
})
export class Addresses implements OnInit {
  private readonly api = inject(AddressesApi);
  private readonly messages = inject(MessageService);
  private readonly confirmation = inject(ConfirmationService);

  protected readonly countries = countries();
  protected readonly types: { label: string; value: AddressType }[] = [
    { label: 'Shipping', value: 'SHIPPING' },
    { label: 'Billing', value: 'BILLING' },
  ];

  protected readonly addresses = signal<Address[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly dialogOpen = signal(false);
  protected readonly editing = signal<Address | null>(null);
  protected readonly saving = signal(false);
  protected readonly formError = signal('');
  protected readonly title = computed(() => (this.editing() ? 'Edit address' : 'Add address'));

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

  protected countryName(code: string): string {
    return this.countries.find((country) => country.code === code)?.name ?? code;
  }

  protected openAdd(): void {
    this.editing.set(null);
    this.formError.set('');
    this.form.reset({ addressType: 'SHIPPING', isDefault: false });
    this.dialogOpen.set(true);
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
    this.dialogOpen.set(true);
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
        this.dialogOpen.set(false);
        this.messages.add({
          severity: 'success',
          summary: editing ? 'Address updated' : 'Address added',
        });
        this.load();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.formError.set(messageOf(error));
      },
    });
  }

  protected makeDefault(address: Address): void {
    this.api.update(address.id, { isDefault: true }).subscribe({
      next: () => this.load(),
      error: (error: unknown) =>
        this.messages.add({ severity: 'error', summary: messageOf(error) }),
    });
  }

  protected confirmDelete(address: Address): void {
    this.confirmation.confirm({
      header: 'Delete this address?',
      message: `${address.line1}, ${address.city}`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Delete',
      rejectLabel: 'Cancel',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', variant: 'text' },
      accept: () =>
        this.api.delete(address.id).subscribe({
          next: () => {
            this.messages.add({ severity: 'success', summary: 'Address deleted' });
            this.load();
          },
          error: (error: unknown) =>
            this.messages.add({ severity: 'error', summary: messageOf(error) }),
        }),
    });
  }

  private load(): void {
    this.api.list().subscribe({
      next: (addresses) => {
        this.addresses.set(addresses);
        this.loadError.set('');
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loadError.set(messageOf(error));
        this.loading.set(false);
      },
    });
  }
}
