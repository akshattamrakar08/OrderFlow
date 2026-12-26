import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ENV_VAR, SHUTDOWN_SIGNAL } from './common/enums/runtime.enum';

const DEFAULT_PORT = 3000;
const DEFAULT_SHUTDOWN_TIMEOUT_MS = 25_000;
const FORCED_SHUTDOWN_EXIT_CODE = 1;

async function bootstrap(): Promise<void> {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);
  const signals = Object.values(SHUTDOWN_SIGNAL);

  // Nest closes the app on these signals: stops accepting connections,
  // waits for in-flight requests, then runs onModuleDestroy/onApplicationShutdown hooks.
  app.enableShutdownHooks(signals);

  const shutdownTimeoutMs = Number(
    process.env[ENV_VAR.SHUTDOWN_TIMEOUT_MS] ?? DEFAULT_SHUTDOWN_TIMEOUT_MS,
  );
  for (const signal of signals) {
    process.once(signal, () => {
      logger.log(`${signal} received, draining (timeout ${shutdownTimeoutMs}ms)`);
      setTimeout(() => {
        logger.error('Shutdown timed out, forcing exit');
        process.exit(FORCED_SHUTDOWN_EXIT_CODE);
      }, shutdownTimeoutMs).unref();
    });
  }

  await app.listen(Number(process.env[ENV_VAR.PORT] ?? DEFAULT_PORT));
}

void bootstrap();
