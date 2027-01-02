import { Module } from '@nestjs/common';
import { ConfigModule } from '../config/config.module';
import { DatastoreModule } from '../datastore/datastore.module';
import { MessagingModule } from '../messaging/messaging.module';
import { SystemActorService } from '../users/system-actor.service';
import { OutboxPublisher } from './outbox-publisher.service';

@Module({
  imports: [ConfigModule, DatastoreModule, MessagingModule],
  providers: [SystemActorService, OutboxPublisher],
  exports: [OutboxPublisher],
})
export class OutboxModule {}
