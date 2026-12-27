import { Inject, Injectable } from '@nestjs/common';
import type {
  AddressAssociationRow,
  AddressRow,
  DatabaseConnection,
  Transaction,
} from '@datastore';
import { DomainError, ERROR_CODE } from '@utility/errors';
import { DATASTORE_TOKEN } from '../datastore/enums/datastore.enum';
import type { AddAddressRequestDto } from './dto/add-address.request.dto';
import { AddressResponseDto } from './dto/address.response.dto';
import type { UpdateAddressRequestDto } from './dto/update-address.request.dto';
import { ADDRESS_LIMIT } from './enums/addresses.enum';
import type { AddressOwner } from './interfaces/addresses.interface';

type Defined<T> = { [K in keyof T as T[K] extends undefined ? never : K]: T[K] };

function definedOnly<T extends object>(values: T): Defined<T> {
  return Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== undefined),
  ) as Defined<T>;
}

function toResponse(address: AddressRow, link: AddressAssociationRow): AddressResponseDto {
  return Object.assign(new AddressResponseDto(), {
    id: address.id,
    recipientName: address.recipientName,
    phoneNumber: address.phoneNumber,
    line1: address.line1,
    line2: address.line2,
    city: address.city,
    stateRegion: address.stateRegion,
    postalCode: address.postalCode,
    countryCode: address.countryCode,
    addressType: link.addressType,
    isDefault: link.isDefault,
  });
}

/**
 * Saved addresses of any owner (today a customer). One address has one live link to its owner,
 * and a link carries the address type and whether it is the default of that type.
 */
@Injectable()
export class AddressesService {
  constructor(@Inject(DATASTORE_TOKEN.DATABASE) private readonly database: DatabaseConnection) {}

  async add(owner: AddressOwner, request: AddAddressRequestDto): Promise<number> {
    const { dao } = this.database;
    return this.database.runInTransaction(async (transaction) => {
      const links = await dao.addressAssociations.getByResource(
        owner.resourceType,
        owner.resourceId,
        transaction,
      );
      if (links.length >= ADDRESS_LIMIT.MAX_PER_RESOURCE) {
        throw new DomainError(ERROR_CODE.ADDRESS_LIMIT_REACHED, 'Address limit reached');
      }
      const firstOfType = !links.some((link) => link.addressType === request.addressType);
      const isDefault = request.isDefault ?? firstOfType;

      const address = await dao.addresses.add(
        {
          recipientName: request.recipientName,
          phoneNumber: request.phoneNumber,
          line1: request.line1,
          line2: request.line2,
          city: request.city,
          stateRegion: request.stateRegion,
          postalCode: request.postalCode,
          countryCode: request.countryCode.toUpperCase(),
          createdBy: owner.actorId,
          updatedBy: owner.actorId,
        },
        transaction,
      );
      if (isDefault) {
        await dao.addressAssociations.updateDefaultOff(
          owner.resourceType,
          owner.resourceId,
          request.addressType,
          owner.actorId,
          transaction,
        );
      }
      await dao.addressAssociations.add(
        {
          addressId: address.id,
          resourceType: owner.resourceType,
          resourceId: owner.resourceId,
          addressType: request.addressType,
          isDefault,
          createdBy: owner.actorId,
          updatedBy: owner.actorId,
        },
        transaction,
      );
      return address.id;
    });
  }

  async list(owner: AddressOwner): Promise<AddressResponseDto[]> {
    const { dao } = this.database;
    const links = await dao.addressAssociations.getByResource(owner.resourceType, owner.resourceId);
    if (links.length === 0) {
      return [];
    }
    const addresses = await dao.addresses.getByIds(links.map((link) => link.addressId));
    const byId = new Map(addresses.map((address) => [address.id, address]));
    return links
      .flatMap((link) => {
        const address = byId.get(link.addressId);
        return address ? [toResponse(address, link)] : [];
      })
      .sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || a.id - b.id);
  }

  async get(owner: AddressOwner, addressId: number): Promise<AddressResponseDto> {
    const { address, link } = await this.getOwned(owner, addressId);
    return toResponse(address, link);
  }

  async update(
    owner: AddressOwner,
    addressId: number,
    request: UpdateAddressRequestDto,
  ): Promise<void> {
    const { dao } = this.database;
    await this.database.runInTransaction(async (transaction) => {
      const { link } = await this.getOwned(owner, addressId, transaction);
      const changes = definedOnly({
        recipientName: request.recipientName,
        phoneNumber: request.phoneNumber,
        line1: request.line1,
        line2: request.line2,
        city: request.city,
        stateRegion: request.stateRegion,
        postalCode: request.postalCode,
        countryCode: request.countryCode?.toUpperCase(),
      });
      if (Object.keys(changes).length > 0) {
        await dao.addresses.update(addressId, changes, owner.actorId, transaction);
      }

      const addressType = request.addressType ?? link.addressType;
      const isDefault = request.isDefault ?? (addressType === link.addressType && link.isDefault);
      if (addressType === link.addressType && isDefault === link.isDefault) {
        return;
      }
      if (isDefault) {
        await dao.addressAssociations.updateDefaultOff(
          owner.resourceType,
          owner.resourceId,
          addressType,
          owner.actorId,
          transaction,
        );
      }
      await dao.addressAssociations.update(
        link.id,
        { addressType, isDefault },
        owner.actorId,
        transaction,
      );
    });
  }

  async delete(owner: AddressOwner, addressId: number): Promise<void> {
    const { dao } = this.database;
    await this.database.runInTransaction(async (transaction) => {
      const { link } = await this.getOwned(owner, addressId, transaction);
      await dao.addressAssociations.delete(link.id, owner.actorId, transaction);
      const stillLinked = await dao.addressAssociations.getByAddressId(addressId, transaction);
      if (stillLinked.length === 0) {
        await dao.addresses.delete(addressId, owner.actorId, transaction);
      }
    });
  }

  // An address that exists but belongs to someone else is reported as not found, so ids can't be probed.
  private async getOwned(
    owner: AddressOwner,
    addressId: number,
    transaction?: Transaction,
  ): Promise<{ address: AddressRow; link: AddressAssociationRow }> {
    const { dao } = this.database;
    const links = await dao.addressAssociations.getByAddressId(addressId, transaction);
    const link = links.find(
      (candidate) =>
        candidate.resourceType === owner.resourceType && candidate.resourceId === owner.resourceId,
    );
    const address = link ? await dao.addresses.getById(addressId, transaction) : undefined;
    if (!link || !address) {
      throw new DomainError(ERROR_CODE.ADDRESS_NOT_FOUND, 'Address not found');
    }
    return { address, link };
  }
}
