import { Module } from '@nestjs/common';
import { DatastoreModule } from '../datastore/datastore.module';
import { InventoryController } from './inventory.controller';
import { InventoryService } from './inventory.service';

@Module({
  imports: [DatastoreModule],
  controllers: [InventoryController],
  providers: [InventoryService],
})
export class InventoryModule {}
