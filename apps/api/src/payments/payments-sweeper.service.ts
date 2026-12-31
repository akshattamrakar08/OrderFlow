import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { CONFIG_TOKEN } from '../config/enums/config.enum';
import type { AppConfig } from '../config/interfaces/app-config.interface';
import { PAYMENT_SWEEP } from './enums/payments.enum';
import { PaymentsService } from './payments.service';

/**
 * The background job of payments: lets go of stock whose time ran out and retries refunds. It runs
 * on a timer, never overlaps itself, and stops on shutdown.
 */
@Injectable()
export class PaymentsSweeper implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(PaymentsSweeper.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    private readonly payments: PaymentsService,
    @Inject(CONFIG_TOKEN.APP_CONFIG) private readonly config: AppConfig,
  ) {}

  onApplicationBootstrap(): void {
    const seconds = this.config.payments.sweepIntervalSeconds;
    if (seconds > 0) {
      this.timer = setInterval(() => void this.sweep(), seconds * PAYMENT_SWEEP.MILLIS_PER_SECOND);
      this.timer.unref();
    }
  }

  onApplicationShutdown(): void {
    clearInterval(this.timer);
  }

  async sweep(): Promise<void> {
    if (this.running) {
      return;
    }
    this.running = true;
    try {
      await this.payments.expireDue();
      await this.payments.retryRefunds();
    } catch (error) {
      this.logger.error(`Payment sweep failed: ${(error as Error).message}`);
    } finally {
      this.running = false;
    }
  }
}
