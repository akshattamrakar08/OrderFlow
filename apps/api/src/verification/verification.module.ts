import { Module } from '@nestjs/common';
import { ConfigModule } from '../config/config.module';
import { DatastoreModule } from '../datastore/datastore.module';
import { VerificationService } from './verification.service';

@Module({
  imports: [ConfigModule, DatastoreModule],
  providers: [VerificationService],
  exports: [VerificationService],
})
export class VerificationModule {}
