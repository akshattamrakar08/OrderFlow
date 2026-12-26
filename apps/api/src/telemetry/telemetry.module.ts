import { Module, OnApplicationShutdown } from '@nestjs/common';
import { shutdownTelemetry } from './tracing';

@Module({})
export class TelemetryModule implements OnApplicationShutdown {
  async onApplicationShutdown(): Promise<void> {
    await shutdownTelemetry();
  }
}
