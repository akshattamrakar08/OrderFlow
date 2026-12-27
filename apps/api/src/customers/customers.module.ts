import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module';
import { ConfigModule } from '../config/config.module';
import { DatastoreModule } from '../datastore/datastore.module';
import { AddressesModule } from '../addresses/addresses.module';
import { CustomerAddressesController } from './customer-addresses.controller';
import { CustomersController } from './customers.controller';
import { CustomersService } from './customers.service';

@Module({
  imports: [ConfigModule, DatastoreModule, UsersModule, AddressesModule],
  controllers: [CustomersController, CustomerAddressesController],
  providers: [CustomersService],
})
export class CustomersModule {}
