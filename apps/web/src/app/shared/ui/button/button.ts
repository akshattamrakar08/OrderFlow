import { ChangeDetectionStrategy, Component, ElementRef, inject, input } from '@angular/core';
import { Haptics } from '@core/services/haptics';
import { Spinner } from '../spinner/spinner';

export type ButtonVariant = 'primary' | 'ghost' | 'danger' | 'text' | 'icon';

@Component({
  selector: 'button[appButton], a[appButton]',
  imports: [Spinner],
  templateUrl: './button.html',
  styleUrl: './button.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.data-variant]': 'variant()',
    '[class.loading]': 'loading()',
    '[attr.aria-busy]': 'loading() || null',
    '[attr.type]': 'isLink ? null : type()',
    '(pointerdown)': 'haptics.tap()',
  },
})
export class Button {
  protected readonly haptics = inject(Haptics);

  protected readonly isLink = inject(ElementRef).nativeElement.tagName === 'A';

  readonly variant = input<ButtonVariant>('primary');
  readonly loading = input(false);
  readonly type = input<'button' | 'submit'>('button');
}
