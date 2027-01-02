import { Module } from '@nestjs/common';
import { DatastoreModule } from '../datastore/datastore.module';
import { UsersModule } from '../users/users.module';
import { OrderUpdatesFeed } from './order-updates.feed';
import { OrderUpdatesGateway } from './order-updates.gateway';
import { OrderUpdatesService } from './order-updates.service';

/** Pushes order and payment changes to the browser over a WebSocket. */
@Module({
  imports: [DatastoreModule, UsersModule],
  providers: [OrderUpdatesFeed, OrderUpdatesService, OrderUpdatesGateway],
  exports: [OrderUpdatesFeed],
})
export class RealtimeModule {}
