import { Module } from '@nestjs/common';
import { DatastoreModule } from '../datastore/datastore.module';
import { AddressesService } from './addresses.service';

@Module({
  imports: [DatastoreModule],
  providers: [AddressesService],
  exports: [AddressesService],
})
export class AddressesModule {}
