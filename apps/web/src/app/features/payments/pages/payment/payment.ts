import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom, Subscription } from 'rxjs';
import { API_ERROR_CODE } from '@core/enums/api-error-code.enum';
import { Haptics } from '@core/services/haptics';
import { apiErrorOf, messageOf } from '@core/utils/api-error';
import { formatMoney } from '@core/utils/money';
import { Button } from '@shared/ui/button/button';
import { Counter } from '@shared/ui/counter/counter';
import { Countdown } from '@shared/ui/countdown/countdown';
import { Icon } from '@shared/ui/icon/icon';
import { Skeleton } from '@shared/ui/skeleton/skeleton';
import { CARD_BRAND_LABEL, SLOW_AFTER_MS } from '../../constants/payment.constant';
import {
  PAYMENT_STATUS,
  PAYMENT_VIEW,
  STRIPE_ELEMENT,
  STRIPE_RETURN,
} from '../../enums/payment.enum';
import { Payment, SavedMethod, StartedPayment } from '../../interfaces/payment.interface';
import { StripeClient, StripeElement, StripeElements } from '../../interfaces/stripe.interface';
import { PaymentStream } from '../../services/payment-stream';
import { PaymentsApi } from '../../services/payments.api';
import { StripeLoader } from '../../services/stripe-loader';

const NEW_CARD = 'new';

/**
 * Pays for an order inside the app. The server holds the stock for a few minutes (the countdown);
 * the card form is Stripe's own, so card numbers never reach us. What decides the outcome is the
 * server's record, set by the provider's webhook, so after confirming this screen asks the server
 * until it is settled. That also covers a browser that was closed or lost its connection.
 */
@Component({
  selector: 'app-payment',
  imports: [RouterLink, Button, Counter, Countdown, Icon, Skeleton],
  templateUrl: './payment.html',
  styleUrl: './payment.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaymentPage implements OnInit {
  private readonly api = inject(PaymentsApi);
  private readonly stream = inject(PaymentStream);
  private readonly stripeLoader = inject(StripeLoader);
  private readonly haptics = inject(Haptics);
  private readonly document = inject(DOCUMENT);

  /** The order id, from the route. */
  readonly id = input.required<string>();
  /** Present when Stripe sent the customer back here after 3D Secure. */
  readonly redirect_status = input<string>();

  protected readonly view = signal(PAYMENT_VIEW.LOADING);
  protected readonly views = PAYMENT_VIEW;
  protected readonly payment = signal<Payment | null>(null);
  protected readonly error = signal('');
  protected readonly paying = signal(false);
  protected readonly slow = signal(false);
  protected readonly money = formatMoney;
  protected readonly brandLabel = CARD_BRAND_LABEL;
  protected readonly methods = signal<SavedMethod[]>([]);
  /** The id of the saved card chosen, or `NEW_CARD` for the card form. */
  protected readonly choice = signal(NEW_CARD);
  protected readonly newCard = NEW_CARD;

  private readonly paymentHost = viewChild<ElementRef<HTMLElement>>('paymentHost');
  private readonly addressHost = viewChild<ElementRef<HTMLElement>>('addressHost');
  private readonly started = signal<StartedPayment | null>(null);
  private stripe?: StripeClient;
  private elements?: StripeElements;
  private mounted: StripeElement[] = [];
  private watching?: Subscription;
  private slowTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.slowTimer);
      this.watching?.unsubscribe();
      this.unmount();
    });
    effect(() => this.mount());
  }

  ngOnInit(): void {
    if (this.redirect_status()) {
      this.confirming();
      return;
    }
    this.start();
  }

  protected async pay(): Promise<void> {
    const started = this.started();
    if (!this.stripe || !started || this.paying()) return;
    const returnUrl = `${this.document.location.origin}/orders/${this.id()}/pay`;
    const saved = this.choice() !== NEW_CARD;
    if (!saved && !this.elements) return;
    this.paying.set(true);
    this.error.set('');
    const result = await this.stripe.confirmPayment(
      saved
        ? {
            clientSecret: started.clientSecret,
            confirmParams: { return_url: returnUrl, payment_method: this.choice() },
            redirect: 'if_required',
          }
        : {
            elements: this.elements as StripeElements,
            confirmParams: { return_url: returnUrl },
            redirect: 'if_required',
          },
    );
    if (result.error) {
      this.paying.set(false);
      this.haptics.warning();
      this.error.set(result.error.message ?? 'The payment could not be completed.');
      return;
    }
    this.confirming();
  }

  protected choose(choice: string): void {
    this.choice.set(choice);
    this.error.set('');
  }

  /** The time to pay ran out while the form was open and nothing was sent. */
  protected timeIsUp(): void {
    if (this.view() === PAYMENT_VIEW.READY && !this.paying()) {
      this.unmount();
      this.view.set(PAYMENT_VIEW.EXPIRED);
    }
  }

  protected retryLoad(): void {
    this.view.set(PAYMENT_VIEW.LOADING);
    this.error.set('');
    this.ngOnInit();
  }

  /**
   * Starting is safe to repeat: for an order already being paid it returns the same payment while
   * its time lasts. An order that is already settled answers that it cannot be paid, and then the
   * screen shows how it ended.
   */
  private start(): void {
    this.api.start(this.id()).subscribe({
      next: (started) => void this.open(started),
      error: (error: unknown) => {
        switch (apiErrorOf(error)?.code) {
          case API_ERROR_CODE.PAYMENT_EXPIRED:
            this.view.set(PAYMENT_VIEW.EXPIRED);
            break;
          case API_ERROR_CODE.PAYMENT_ORDER_NOT_PAYABLE:
            this.showHowItEnded();
            break;
          default:
            this.fail(error);
        }
      },
    });
  }

  private showHowItEnded(): void {
    this.api.getForOrder(this.id()).subscribe({
      next: (payment) => {
        this.payment.set(payment);
        if (payment.status === PAYMENT_STATUS.PENDING) this.confirming();
        else this.settle(payment.status);
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  private async open(started: StartedPayment): Promise<void> {
    this.payment.set(started);
    try {
      const [stripe, saved] = await Promise.all([
        this.stripeLoader.load(started.publishableKey),
        firstValueFrom(this.api.methods()).then(
          (result) => result.items,
          () => [],
        ),
      ]);
      this.stripe = stripe;
      this.methods.set(saved);
      this.choice.set(saved[0]?.id ?? NEW_CARD);
    } catch (error) {
      this.fail(error);
      return;
    }
    this.elements = this.stripe.elements({
      clientSecret: started.clientSecret,
      customerSessionClientSecret: started.customerSessionSecret,
      appearance: { variables: { colorPrimary: this.cssColour('--accent') } },
    });
    this.started.set(started);
    this.view.set(PAYMENT_VIEW.READY);
  }

  /** Puts Stripe's address and card fields into the page once both holders are in the DOM. */
  private mount(): void {
    const payment = this.paymentHost()?.nativeElement;
    const address = this.addressHost()?.nativeElement;
    if (this.choice() !== NEW_CARD) {
      this.unmount();
      return;
    }
    if (!this.elements || !payment || !address || this.mounted.length > 0) return;
    const billing = this.elements.create(STRIPE_ELEMENT.ADDRESS, { mode: 'billing' });
    const card = this.elements.create(STRIPE_ELEMENT.PAYMENT);
    billing.mount(address);
    card.mount(payment);
    this.mounted = [billing, card];
  }

  private unmount(): void {
    this.mounted.forEach((element) => element.destroy());
    this.mounted = [];
  }

  /** Card sent: the provider's webhook settles it and the server pushes the result here. */
  private confirming(): void {
    this.unmount();
    this.view.set(PAYMENT_VIEW.CONFIRMING);
    this.slowTimer = setTimeout(() => this.slow.set(true), SLOW_AFTER_MS);
    this.watching?.unsubscribe();
    this.watching = this.stream.watch(this.id()).subscribe((status) => {
      if (status !== PAYMENT_STATUS.PENDING) this.settle(status);
    });
  }

  private settle(status: PAYMENT_STATUS): void {
    clearTimeout(this.slowTimer);
    this.paying.set(false);
    this.unmount();
    switch (status) {
      case PAYMENT_STATUS.SUCCEEDED:
        this.haptics.success();
        this.view.set(PAYMENT_VIEW.PAID);
        break;
      case PAYMENT_STATUS.EXPIRED:
        this.view.set(PAYMENT_VIEW.EXPIRED);
        break;
      default:
        this.haptics.warning();
        this.view.set(PAYMENT_VIEW.FAILED);
    }
  }

  private fail(error: unknown): void {
    this.paying.set(false);
    this.error.set(error instanceof Error && !apiErrorOf(error) ? error.message : messageOf(error));
    this.view.set(PAYMENT_VIEW.ERROR);
  }

  private cssColour(name: string): string {
    const root = this.document.documentElement;
    return this.document.defaultView?.getComputedStyle(root).getPropertyValue(name).trim() ?? '';
  }
}
