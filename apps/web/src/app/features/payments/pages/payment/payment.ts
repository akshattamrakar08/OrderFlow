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
import { Icon } from '@shared/ui/icon/icon';
import { Skeleton } from '@shared/ui/skeleton/skeleton';
import { ORDER_STATUS_LABEL } from '../../../orders/constants/order-status.constant';
import { ORDER_STATUS } from '../../../orders/enums/order.enum';
import { OrderUpdate } from '../../../orders/interfaces/order.interface';
import { OrderUpdates } from '../../../orders/services/order-updates';
import {
  CARD_BRAND_LABEL,
  PAYMENT_STATUS_LABEL,
  SLOW_AFTER_MS,
} from '../../constants/payment.constant';
import {
  PAYMENT_STATUS,
  PAYMENT_VIEW,
  STRIPE_ELEMENT,
  STRIPE_RETURN,
} from '../../enums/payment.enum';
import { Payment, SavedMethod, StartedPayment } from '../../interfaces/payment.interface';
import {
  StripeClient,
  StripeElement,
  StripeElements,
  StripeNamedAddress,
} from '../../interfaces/stripe.interface';
import { PaymentsApi } from '../../services/payments.api';
import { StripeLoader } from '../../services/stripe-loader';

const NEW_CARD = 'new';

/**
 * Pays for an order inside the app. Nothing is held while the form is open. The Pay button first
 * asks the server to hold the stock (and learns at once if it is gone, before any money moves),
 * then sends the card to Stripe, whose own form means card numbers never reach us. What decides the
 * outcome is the server's record, set by the provider's webhook and the order workflow, so after
 * confirming this screen waits for the server to push the payment and then the order settling.
 * That also covers a browser that was closed or lost its connection.
 */
@Component({
  selector: 'app-payment',
  imports: [RouterLink, Button, Counter, Icon, Skeleton],
  templateUrl: './payment.html',
  styleUrl: './payment.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaymentPage implements OnInit {
  private readonly api = inject(PaymentsApi);
  private readonly updates = inject(OrderUpdates);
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
  /** What the server says about the payment and about the order: two separate facts, shown apart. */
  protected readonly paymentStatus = signal<PAYMENT_STATUS | null>(null);
  protected readonly orderStatus = signal<ORDER_STATUS | null>(null);
  protected readonly paymentLabel = PAYMENT_STATUS_LABEL;
  protected readonly orderLabel = ORDER_STATUS_LABEL;
  protected readonly methods = signal<SavedMethod[]>([]);
  /** The id of the saved card chosen, or `NEW_CARD` for the card form. */
  protected readonly choice = signal(NEW_CARD);
  protected readonly newCard = NEW_CARD;

  private readonly paymentHost = viewChild<ElementRef<HTMLElement>>('paymentHost');
  private readonly addressHost = viewChild<ElementRef<HTMLElement>>('addressHost');
  private readonly started = signal<StartedPayment | null>(null);
  private stripe?: StripeClient;
  private elements?: StripeElements;
  private addressElement?: StripeElement;
  private cardElement?: StripeElement;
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
    const saved = this.choice() !== NEW_CARD;
    if (!saved && !this.elements) return;
    this.paying.set(true);
    this.error.set('');
    const details = saved ? await this.addressDetails() : undefined;
    if (saved && !details) {
      this.paying.set(false);
      this.error.set('Enter your name and address to pay with a saved card.');
      return;
    }
    if (!saved && !(await this.formIsComplete())) return;
    if (!(await this.holdStock())) return;
    const returnUrl = `${this.document.location.origin}/orders/${this.id()}/pay`;
    const result = await this.stripe.confirmPayment(
      saved && details
        ? {
            clientSecret: started.clientSecret,
            confirmParams: {
              return_url: returnUrl,
              payment_method: this.choice(),
              shipping: details,
            },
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
    this.confirming();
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

  /**
   * Asks the server to hold the stock. Nothing is sent to Stripe unless it does. A sold-out answer
   * means the order was cancelled on the spot, so the customer is told and nothing is charged.
   */
  private async holdStock(): Promise<boolean> {
    try {
      await firstValueFrom(this.api.attempt(this.id()));
      return true;
    } catch (error) {
      this.paying.set(false);
      switch (apiErrorOf(error)?.code) {
        case API_ERROR_CODE.INVENTORY_INSUFFICIENT_STOCK:
          this.haptics.warning();
          this.unmount();
          this.view.set(PAYMENT_VIEW.SOLD_OUT);
          break;
        case API_ERROR_CODE.PAYMENT_ORDER_NOT_PAYABLE:
          this.unmount();
          this.showHowItEnded();
          break;
        default:
          this.error.set(messageOf(error));
      }
      return false;
    }
  }

  /**
   * The form is checked before any stock is held, so the hold does not run out while the customer
   * is still fixing a field.
   */
  private async formIsComplete(): Promise<boolean> {
    const checked = await this.elements?.submit();
    if (checked?.error) {
      this.paying.set(false);
      this.error.set(checked.error.message ?? 'Check your card and address details.');
      return false;
    }
    return true;
  }

  /** The name and address typed into Stripe's address field, or nothing if it is not complete. */
  private async addressDetails(): Promise<StripeNamedAddress | undefined> {
    const answer = await this.addressElement?.getValue?.();
    return answer?.complete ? answer.value : undefined;
  }

  /**
   * Puts Stripe's address field into the page (for every kind of payment: the provider needs the
   * customer's name and address) and the card field when a new card is chosen.
   */
  private mount(): void {
    const address = this.addressHost()?.nativeElement;
    const payment = this.paymentHost()?.nativeElement;
    if (!this.elements) return;
    if (address && !this.addressElement) {
      this.addressElement = this.elements.create(STRIPE_ELEMENT.ADDRESS, { mode: 'billing' });
      this.addressElement.mount(address);
    }
    if (this.choice() !== NEW_CARD) {
      this.cardElement?.destroy();
      this.cardElement = undefined;
    } else if (payment && !this.cardElement) {
      this.cardElement = this.elements.create(STRIPE_ELEMENT.PAYMENT);
      this.cardElement.mount(payment);
    }
  }

  private unmount(): void {
    this.addressElement?.destroy();
    this.cardElement?.destroy();
    this.addressElement = undefined;
    this.cardElement = undefined;
  }

  /**
   * Card sent, or the order was already settled: the server tells this page the status of the
   * payment and of the order each time either changes, over its live connection. They are two
   * separate facts: a payment can fail and the order is cancelled a moment later, and the page shows
   * both. This covers a browser that was closed and comes back, because the first message is the
   * state as it is now.
   */
  private confirming(): void {
    this.unmount();
    this.view.set(PAYMENT_VIEW.CONFIRMING);
    this.slowTimer = setTimeout(() => this.slow.set(true), SLOW_AFTER_MS);
    this.watching?.unsubscribe();
    this.watching = this.updates.watch(this.id()).subscribe({
      next: (update) => this.onUpdate(update),
      error: (error: unknown) => this.fail(error),
    });
  }

  private onUpdate(update: OrderUpdate): void {
    this.paymentStatus.set(update.paymentStatus);
    this.orderStatus.set(update.orderStatus);
    const next = this.viewFor(update);
    if (next !== PAYMENT_VIEW.CONFIRMING && next !== this.view()) {
      clearTimeout(this.slowTimer);
      this.paying.set(false);
      this.unmount();
      if (next === PAYMENT_VIEW.PAID) this.haptics.success();
      else this.haptics.warning();
    }
    this.view.set(next);
    const settled =
      update.orderStatus !== ORDER_STATUS.PENDING &&
      update.paymentStatus !== PAYMENT_STATUS.PENDING;
    if (settled) this.watching?.unsubscribe();
  }

  private viewFor({ orderStatus, paymentStatus }: OrderUpdate): PAYMENT_VIEW {
    if (orderStatus === ORDER_STATUS.CONFIRMED) return PAYMENT_VIEW.PAID;
    switch (paymentStatus) {
      case PAYMENT_STATUS.FAILED:
        return PAYMENT_VIEW.FAILED;
      case PAYMENT_STATUS.EXPIRED:
        return PAYMENT_VIEW.EXPIRED;
      case PAYMENT_STATUS.REFUND_PENDING:
      case PAYMENT_STATUS.REFUNDED:
        return PAYMENT_VIEW.NOT_COMPLETED;
      case PAYMENT_STATUS.SUCCEEDED:
        return orderStatus === ORDER_STATUS.CANCELLED
          ? PAYMENT_VIEW.NOT_COMPLETED
          : PAYMENT_VIEW.CONFIRMING;
      default:
        return orderStatus === ORDER_STATUS.CANCELLED
          ? PAYMENT_VIEW.EXPIRED
          : PAYMENT_VIEW.CONFIRMING;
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
