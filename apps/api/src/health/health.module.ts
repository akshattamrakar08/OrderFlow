import { Module } from '@nestjs/common';
import { DatastoreModule } from '../datastore/datastore.module';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';

@Module({
  imports: [DatastoreModule],
  controllers: [HealthController],
  providers: [HealthService],
})
export class HealthModule {}
