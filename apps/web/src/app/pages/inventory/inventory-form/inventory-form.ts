import { ChangeDetectionStrategy, Component, effect, inject, input, output } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { InventoryItem } from '../../../core/api/models';
import { Stepper } from '../../../ui/stepper/stepper';

const SKU = /^\s*[A-Za-z0-9][A-Za-z0-9._-]*\s*$/;
const HAS_TEXT = /\S/;

export interface InventoryFormValue {
  name: string;
  sku: string;
  description: string;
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

  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, Validators.pattern(HAS_TEXT)]],
    sku: ['', [Validators.required, Validators.pattern(SKU)]],
    description: [''],
    quantity: [1],
  });

  constructor() {
    effect(() => this.reset(this.item()));
  }

  reset(item: InventoryItem | null = this.item()): void {
    this.form.reset(
      item
        ? {
            name: item.name,
            sku: item.sku,
            description: item.description ?? '',
            quantity: item.quantity,
          }
        : { quantity: 1 },
    );
  }

  /** Called by the button in the sheet footer, which sits outside this form. */
  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { name, sku, description, quantity } = this.form.getRawValue();
    this.submitted.emit({
      name: name.trim(),
      sku: sku.trim(),
      description: description.trim(),
      quantity,
    });
  }

  protected get minQuantity(): number {
    return this.item()?.reserved ?? 0;
  }
}
