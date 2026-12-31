import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { InventoryItem } from '../../interfaces/inventory.interface';
import { toDecimalText, toMinorUnits } from '@core/utils/money';
import { Stepper } from '@shared/ui/stepper/stepper';

const SKU = /^\s*[A-Za-z0-9][A-Za-z0-9._-]*\s*$/;
const HAS_TEXT = /\S/;

export interface InventoryFormValue {
  name: string;
  sku: string;
  description: string;
  /** Minor units; empty when no price was given. */
  unitPrice: string;
  quantity: number;
}

/** The fields of an item, for adding a new one or changing an existing one. */
@Component({
  selector: 'app-inventory-form',
  imports: [ReactiveFormsModule, Stepper],
  templateUrl: './inventory-form.html',
  styleUrl: './inventory-form.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InventoryForm {
  readonly item = input<InventoryItem | null>(null);
  readonly error = input('');
  readonly submitted = output<InventoryFormValue>();

  protected readonly priceError = signal(false);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, Validators.pattern(HAS_TEXT)]],
    sku: ['', [Validators.required, Validators.pattern(SKU)]],
    description: [''],
    price: [''],
    quantity: [1],
  });

  constructor() {
    effect(() => this.reset(this.item()));
  }

  reset(item: InventoryItem | null = this.item()): void {
    this.priceError.set(false);
    this.form.reset(
      item
        ? {
            name: item.name,
            sku: item.sku,
            description: item.description ?? '',
            price: item.unitPrice === null ? '' : toDecimalText(item.unitPrice),
            quantity: item.quantity,
          }
        : { quantity: 1 },
    );
  }

  /** Called by the button in the sheet footer, which sits outside this form. */
  submit(): void {
    const { name, sku, description, price, quantity } = this.form.getRawValue();
    const unitPrice = toMinorUnits(price);
    // A price cannot be removed once set, so a blank field on a priced item is an error.
    const priceWrong = unitPrice === null && (price.trim() !== '' || !!this.item()?.unitPrice);
    this.priceError.set(priceWrong);
    if (this.form.invalid || priceWrong) {
      this.form.markAllAsTouched();
      return;
    }
    this.submitted.emit({
      name: name.trim(),
      sku: sku.trim(),
      description: description.trim(),
      unitPrice: unitPrice ?? '',
      quantity,
    });
  }

  protected get minQuantity(): number {
    return this.item()?.reserved ?? 0;
  }
}
