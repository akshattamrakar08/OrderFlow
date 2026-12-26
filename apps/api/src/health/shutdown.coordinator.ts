import { BeforeApplicationShutdown, Inject, Injectable, OnModuleDestroy } from '@nestjs/common';
import { CONFIG_TOKEN } from '../config/enums/config.enum';
import { AppConfig } from '../config/interfaces/app-config.interface';

/**
 * Tracks whether shutdown has started. Readiness reports not-ready from that moment,
 * and the optional drain delay keeps the server up long enough for load balancers to
 * notice and stop sending traffic before the HTTP server closes.
 */
@Injectable()
export class ShutdownCoordinator implements OnModuleDestroy, BeforeApplicationShutdown {
  private shuttingDown = false;

  constructor(@Inject(CONFIG_TOKEN.APP_CONFIG) private readonly config: AppConfig) {}

  isShuttingDown(): boolean {
    return this.shuttingDown;
  }

  // First hook to run on close: flip readiness before anything is torn down.
  onModuleDestroy(): void {
    this.shuttingDown = true;
  }

  async beforeApplicationShutdown(): Promise<void> {
    if (this.config.shutdownDrainDelayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.config.shutdownDrainDelayMs));
    }
  }
}
