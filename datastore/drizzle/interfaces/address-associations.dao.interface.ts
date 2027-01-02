import type { ADDRESS_RESOURCE_TYPE, ADDRESS_TYPE } from '../../enums/database.enum';
import type { AddressAssociationRow, Changes, NewAddressAssociationRow } from '../types/row.type';
import type { Transaction } from '../types/transaction.type';

export interface AddressAssociationsDao {
  add(row: NewAddressAssociationRow, transaction?: Transaction): Promise<AddressAssociationRow>;
  getById(id: number, transaction?: Transaction): Promise<AddressAssociationRow | undefined>;
  getByResource(
    resourceType: ADDRESS_RESOURCE_TYPE,
    resourceId: number,
    transaction?: Transaction,
  ): Promise<AddressAssociationRow[]>;
  update(
    id: number,
    changes: Changes<NewAddressAssociationRow>,
    actorId: number,
    transaction?: Transaction,
  ): Promise<AddressAssociationRow | undefined>;
  getByAddressId(addressId: number, transaction?: Transaction): Promise<AddressAssociationRow[]>;
  updateDefaultOff(
    resourceType: ADDRESS_RESOURCE_TYPE,
    resourceId: number,
    addressType: ADDRESS_TYPE,
    actorId: number,
    transaction?: Transaction,
  ): Promise<void>;
  delete(id: number, actorId: number, transaction?: Transaction): Promise<boolean>;
}
