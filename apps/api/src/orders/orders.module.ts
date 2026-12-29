import { Module } from '@nestjs/common';
import { DatastoreModule } from '../datastore/datastore.module';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';

@Module({
  imports: [DatastoreModule],
  controllers: [OrdersController],
  providers: [OrdersService],
})
export class OrdersModule {}
