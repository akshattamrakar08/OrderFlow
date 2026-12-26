import { Module } from '@nestjs/common';
import { ConfigModule } from '../config/config.module';
import { DatastoreModule } from '../datastore/datastore.module';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';
import { ShutdownCoordinator } from './shutdown.coordinator';

@Module({
  imports: [ConfigModule, DatastoreModule],
  controllers: [HealthController],
  providers: [HealthService, ShutdownCoordinator],
})
export class HealthModule {}
