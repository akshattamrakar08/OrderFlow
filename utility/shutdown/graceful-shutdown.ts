import { INestApplication, Logger } from '@nestjs/common';
import { SHUTDOWN_SIGNAL } from './shutdown.enum';

const FORCED_SHUTDOWN_EXIT_CODE = 1;

export interface GracefulShutdownOptions {
  /** Hard limit: if draining takes longer than this after a signal, exit with code 1. */
  timeoutMs: number;
}

/**
 * Closes the app cleanly on SIGTERM and SIGINT: Nest stops accepting connections, waits for
 * in-flight requests and runs the destroy/shutdown hooks (which close database and cache).
 * A hard timeout forces exit if draining hangs. SIGKILL cannot be handled.
 */
export function setupGracefulShutdown(
  app: INestApplication,
  { timeoutMs }: GracefulShutdownOptions,
): void {
  const logger = new Logger('Shutdown');
  const signals = Object.values(SHUTDOWN_SIGNAL);
  app.enableShutdownHooks(signals);

  for (const signal of signals) {
    process.once(signal, () => {
      logger.log(`${signal} received, draining (timeout ${timeoutMs}ms)`);
      setTimeout(() => {
        logger.error('Shutdown timed out, forcing exit');
        process.exit(FORCED_SHUTDOWN_EXIT_CODE);
      }, timeoutMs).unref();
    });
  }
}
