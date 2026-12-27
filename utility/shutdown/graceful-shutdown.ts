import { INestApplication, Logger } from '@nestjs/common';
import { SHUTDOWN_SIGNAL } from './shutdown.enum';

const CLEAN_EXIT_CODE = 0;
const FAILED_EXIT_CODE = 1;

export interface GracefulShutdownOptions {
  /** Hard limit: if shutting down takes longer than this after a signal, exit with code 1. */
  timeoutMs: number;
  /**
   * Runs after the app has fully closed (HTTP drained, destroy and shutdown hooks done, database
   * and cache closed). Use it to flush telemetry, so the spans and log lines of the shutdown
   * itself are sent too and nothing a hook does is lost.
   */
  afterClose?: () => Promise<void>;
}

/**
 * Shuts the app down cleanly on SIGTERM and SIGINT, in a fixed order:
 * stop accepting connections and drain in-flight requests, run the destroy/shutdown hooks (which
 * close the database and cache), run `afterClose`, then exit. A hard timeout forces exit if any
 * step hangs. SIGKILL cannot be handled.
 *
 * Do not also call `app.enableShutdownHooks()`: this function owns the signals.
 */
export function setupGracefulShutdown(
  app: INestApplication,
  { timeoutMs, afterClose }: GracefulShutdownOptions,
): void {
  const logger = new Logger('Shutdown');

  const shutDown = async (signal: SHUTDOWN_SIGNAL): Promise<void> => {
    logger.log(`${signal} received, draining (timeout ${timeoutMs}ms)`);
    setTimeout(() => {
      logger.error('Shutdown timed out, forcing exit');
      process.exit(FAILED_EXIT_CODE);
    }, timeoutMs).unref();

    try {
      await app.close();
      logger.log('Application closed');
      await afterClose?.();
    } catch (error) {
      logger.error(`Shutdown failed: ${error instanceof Error ? error.message : String(error)}`);
      process.exit(FAILED_EXIT_CODE);
      return;
    }
    process.exit(CLEAN_EXIT_CODE);
  };

  for (const signal of Object.values(SHUTDOWN_SIGNAL)) {
    process.once(signal, () => void shutDown(signal));
  }
}
