import { ADDRESS_RESOURCE_TYPE, ADDRESS_TYPE } from '@datastore';
import { ERROR_CODE } from '@utility/errors';
import { AddressesService } from './addresses.service';
import type { AddAddressRequestDto } from './dto/add-address.request.dto';

const OWNER = { resourceType: ADDRESS_RESOURCE_TYPE.CUSTOMER, resourceId: 90, actorId: 80 };
const TRANSACTION = { transaction: true };

function address(id: number) {
  return {
    id,
    recipientName: 'Ada King',
    phoneNumber: null,
    line1: '1 Market Street',
    line2: null,
    city: 'San Francisco',
    stateRegion: null,
    postalCode: null,
    countryCode: 'US',
  };
}

function link(id: number, addressId: number, over: Record<string, unknown> = {}) {
  return {
    id,
    addressId,
    resourceType: OWNER.resourceType,
    resourceId: OWNER.resourceId,
    addressType: ADDRESS_TYPE.SHIPPING,
    isDefault: false,
    ...over,
  };
}

const NEW_ADDRESS = {
  recipientName: 'Ada King',
  line1: '1 Market Street',
  city: 'San Francisco',
  countryCode: 'us',
  addressType: ADDRESS_TYPE.SHIPPING,
} as AddAddressRequestDto;

function setup() {
  const dao = {
    addresses: {
      add: jest.fn().mockResolvedValue(address(1)),
      getById: jest.fn().mockResolvedValue(address(1)),
      getByIds: jest.fn().mockResolvedValue([]),
      update: jest.fn().mockResolvedValue(address(1)),
      delete: jest.fn().mockResolvedValue(true),
    },
    addressAssociations: {
      add: jest.fn().mockResolvedValue(link(5, 1)),
      getByResource: jest.fn().mockResolvedValue([]),
      getByAddressId: jest.fn().mockResolvedValue([]),
      update: jest.fn().mockResolvedValue(link(5, 1)),
      updateDefaultOff: jest.fn().mockResolvedValue(undefined),
      delete: jest.fn().mockResolvedValue(true),
    },
  };
  const database = {
    dao,
    runInTransaction: jest.fn((work: (transaction: unknown) => Promise<unknown>) =>
      work(TRANSACTION),
    ),
  };
  const service = new AddressesService(database as never);
  return { dao, service };
}

describe('AddressesService', () => {
  describe('add', () => {
    it('makes the first address of a type the default and upper-cases the country', async () => {
      const { dao, service } = setup();
      await expect(service.add(OWNER, NEW_ADDRESS)).resolves.toBe(1);
      expect(dao.addresses.add).toHaveBeenCalledWith(
        expect.objectContaining({ countryCode: 'US', createdBy: 80 }),
        TRANSACTION,
      );
      expect(dao.addressAssociations.updateDefaultOff).toHaveBeenCalled();
      expect(dao.addressAssociations.add).toHaveBeenCalledWith(
        expect.objectContaining({ addressId: 1, resourceId: 90, isDefault: true }),
        TRANSACTION,
      );
    });

    it('does not take the default when the type already has one', async () => {
      const { dao, service } = setup();
      dao.addressAssociations.getByResource.mockResolvedValue([link(4, 2, { isDefault: true })]);
      await service.add(OWNER, NEW_ADDRESS);
      expect(dao.addressAssociations.updateDefaultOff).not.toHaveBeenCalled();
      expect(dao.addressAssociations.add).toHaveBeenCalledWith(
        expect.objectContaining({ isDefault: false }),
        TRANSACTION,
      );
    });

    it('moves the default when asked', async () => {
      const { dao, service } = setup();
      dao.addressAssociations.getByResource.mockResolvedValue([link(4, 2, { isDefault: true })]);
      await service.add(OWNER, { ...NEW_ADDRESS, isDefault: true });
      expect(dao.addressAssociations.updateDefaultOff).toHaveBeenCalledWith(
        OWNER.resourceType,
        OWNER.resourceId,
        ADDRESS_TYPE.SHIPPING,
        OWNER.actorId,
        TRANSACTION,
      );
    });

    it('refuses past the limit', async () => {
      const { dao, service } = setup();
      dao.addressAssociations.getByResource.mockResolvedValue(
        Array.from({ length: 20 }, (_, index) => link(index + 1, index + 1)),
      );
      await expect(service.add(OWNER, NEW_ADDRESS)).rejects.toMatchObject({
        code: ERROR_CODE.ADDRESS_LIMIT_REACHED,
      });
      expect(dao.addresses.add).not.toHaveBeenCalled();
    });
  });

  describe('list', () => {
    it('returns nothing without querying addresses', async () => {
      const { dao, service } = setup();
      await expect(service.list(OWNER)).resolves.toEqual([]);
      expect(dao.addresses.getByIds).not.toHaveBeenCalled();
    });

    it('puts defaults first, then by id', async () => {
      const { dao, service } = setup();
      dao.addressAssociations.getByResource.mockResolvedValue([
        link(1, 11),
        link(2, 12, { isDefault: true }),
        link(3, 10),
      ]);
      dao.addresses.getByIds.mockResolvedValue([address(10), address(11), address(12)]);
      const result = await service.list(OWNER);
      expect(result.map((item) => item.id)).toEqual([12, 10, 11]);
    });
  });

  describe('get, update and delete', () => {
    it('reports another owner’s address as not found', async () => {
      const { dao, service } = setup();
      dao.addressAssociations.getByAddressId.mockResolvedValue([link(5, 1, { resourceId: 91 })]);
      await expect(service.get(OWNER, 1)).rejects.toMatchObject({
        code: ERROR_CODE.ADDRESS_NOT_FOUND,
      });
      await expect(service.update(OWNER, 1, { city: 'Oakland' })).rejects.toMatchObject({
        code: ERROR_CODE.ADDRESS_NOT_FOUND,
      });
      await expect(service.delete(OWNER, 1)).rejects.toMatchObject({
        code: ERROR_CODE.ADDRESS_NOT_FOUND,
      });
      expect(dao.addresses.update).not.toHaveBeenCalled();
      expect(dao.addresses.delete).not.toHaveBeenCalled();
    });

    it('returns an owned address with its link', async () => {
      const { dao, service } = setup();
      dao.addressAssociations.getByAddressId.mockResolvedValue([link(5, 1, { isDefault: true })]);
      await expect(service.get(OWNER, 1)).resolves.toMatchObject({
        id: 1,
        addressType: ADDRESS_TYPE.SHIPPING,
        isDefault: true,
      });
    });

    it('updates only the fields that were sent', async () => {
      const { dao, service } = setup();
      dao.addressAssociations.getByAddressId.mockResolvedValue([link(5, 1)]);
      await service.update(OWNER, 1, { city: 'Oakland', countryCode: 'ca' });
      expect(dao.addresses.update).toHaveBeenCalledWith(
        1,
        { city: 'Oakland', countryCode: 'CA' },
        OWNER.actorId,
        TRANSACTION,
      );
      expect(dao.addressAssociations.update).not.toHaveBeenCalled();
    });

    it('changes type and default on the link', async () => {
      const { dao, service } = setup();
      dao.addressAssociations.getByAddressId.mockResolvedValue([link(5, 1)]);
      await service.update(OWNER, 1, { addressType: ADDRESS_TYPE.BILLING, isDefault: true });
      expect(dao.addresses.update).not.toHaveBeenCalled();
      expect(dao.addressAssociations.updateDefaultOff).toHaveBeenCalledWith(
        OWNER.resourceType,
        OWNER.resourceId,
        ADDRESS_TYPE.BILLING,
        OWNER.actorId,
        TRANSACTION,
      );
      expect(dao.addressAssociations.update).toHaveBeenCalledWith(
        5,
        { addressType: ADDRESS_TYPE.BILLING, isDefault: true },
        OWNER.actorId,
        TRANSACTION,
      );
    });

    it('drops the default when the type changes without asking for it', async () => {
      const { dao, service } = setup();
      dao.addressAssociations.getByAddressId.mockResolvedValue([link(5, 1, { isDefault: true })]);
      await service.update(OWNER, 1, { addressType: ADDRESS_TYPE.BILLING });
      expect(dao.addressAssociations.update).toHaveBeenCalledWith(
        5,
        { addressType: ADDRESS_TYPE.BILLING, isDefault: false },
        OWNER.actorId,
        TRANSACTION,
      );
    });

    it('soft-deletes the link and the address', async () => {
      const { dao, service } = setup();
      dao.addressAssociations.getByAddressId
        .mockResolvedValueOnce([link(5, 1)])
        .mockResolvedValueOnce([]);
      await service.delete(OWNER, 1);
      expect(dao.addressAssociations.delete).toHaveBeenCalledWith(5, OWNER.actorId, TRANSACTION);
      expect(dao.addresses.delete).toHaveBeenCalledWith(1, OWNER.actorId, TRANSACTION);
    });

    it('keeps the address while another link still uses it', async () => {
      const { dao, service } = setup();
      dao.addressAssociations.getByAddressId
        .mockResolvedValueOnce([link(5, 1)])
        .mockResolvedValueOnce([link(6, 1, { resourceId: 91 })]);
      await service.delete(OWNER, 1);
      expect(dao.addresses.delete).not.toHaveBeenCalled();
    });
  });
});
