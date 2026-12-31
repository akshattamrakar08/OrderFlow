import { ChangeDetectionStrategy, Component, forwardRef, input, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { Button } from '../button/button';
import { Icon } from '../icon/icon';

/** A number with big minus and plus buttons, easy to use with a thumb. */
@Component({
  selector: 'app-stepper',
  imports: [Button, Icon],
  templateUrl: './stepper.html',
  styleUrl: './stepper.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => Stepper), multi: true }],
})
export class Stepper implements ControlValueAccessor {
  readonly inputId = input('quantity');
  readonly min = input(0);
  readonly max = input(1_000_000);

  protected readonly value = signal(0);
  protected readonly disabled = signal(false);

  private onChange: (value: number) => void = () => undefined;
  protected onTouched: () => void = () => undefined;

  writeValue(value: number | null): void {
    this.value.set(value ?? this.min());
  }

  registerOnChange(fn: (value: number) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.disabled.set(disabled);
  }

  protected step(by: number): void {
    this.set(this.value() + by);
    this.onTouched();
  }

  protected typed(event: Event): void {
    const text = (event.target as HTMLInputElement).value;
    const number = Number(text);
    this.set(text.trim() === '' || Number.isNaN(number) ? this.min() : Math.trunc(number));
    (event.target as HTMLInputElement).value = String(this.value());
  }

  private set(next: number): void {
    const clamped = Math.min(this.max(), Math.max(this.min(), next));
    this.value.set(clamped);
    this.onChange(clamped);
  }
}
