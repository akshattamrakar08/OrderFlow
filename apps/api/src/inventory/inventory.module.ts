import { Module } from '@nestjs/common';
import { ConfigModule } from '../config/config.module';
import { DatastoreModule } from '../datastore/datastore.module';
import { MessagingModule } from '../messaging/messaging.module';
import { InventoryController } from './inventory.controller';
import { InventoryMessageHandler } from './inventory-message.handler';
import { InventoryReservationService } from './inventory-reservation.service';
import { InventoryService } from './inventory.service';

@Module({
  imports: [ConfigModule, DatastoreModule, MessagingModule],
  controllers: [InventoryController],
  providers: [InventoryService, InventoryReservationService, InventoryMessageHandler],
  exports: [InventoryReservationService],
})
export class InventoryModule {}
