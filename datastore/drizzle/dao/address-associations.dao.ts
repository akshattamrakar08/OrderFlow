import { and, eq, isNull, type SQL } from 'drizzle-orm';
import type { ADDRESS_RESOURCE_TYPE, ADDRESS_TYPE } from '../../enums/database.enum';
import type { AddressAssociationsDao } from '../interfaces/dao.interface';
import type { DatabaseLogger } from '../interfaces/database-logger.interface';
import { addressAssociations } from '../schema/address-associations.schema';
import type { AddressAssociationRow, Changes, NewAddressAssociationRow } from '../types/row.type';
import type { Transaction } from '../types/transaction.type';
import { DrizzleDatabase } from '../utils/transaction.util';
import { BaseDao } from './base.dao';
import { affectedRows, softDeleteValues } from './dao.util';

export class AddressAssociationsDrizzleDao extends BaseDao implements AddressAssociationsDao {
  constructor(db: DrizzleDatabase, logger: DatabaseLogger) {
    super(db, logger, 'address_associations');
  }

  add(row: NewAddressAssociationRow, transaction?: Transaction): Promise<AddressAssociationRow> {
    return this.run('add', {}, transaction, async () => {
      const [result] = await this.executor(transaction).insert(addressAssociations).values(row);
      const inserted = await this.getLive(eq(addressAssociations.id, result.insertId), transaction);
      if (!inserted) {
        throw new Error(`address_associations row ${result.insertId} not found right after insert`);
      }
      return inserted;
    });
  }

  update(
    id: number,
    changes: Changes<NewAddressAssociationRow>,
    actorId: number,
    transaction?: Transaction,
  ): Promise<AddressAssociationRow | undefined> {
    return this.run('update', { id, actorId }, transaction, async () => {
      await this.executor(transaction)
        .update(addressAssociations)
        .set({ ...changes, updatedBy: actorId })
        .where(and(eq(addressAssociations.id, id), isNull(addressAssociations.deletedAt)));
      return this.getLive(eq(addressAssociations.id, id), transaction);
    });
  }

  updateDefaultOff(
    resourceType: ADDRESS_RESOURCE_TYPE,
    resourceId: number,
    addressType: ADDRESS_TYPE,
    actorId: number,
    transaction?: Transaction,
  ): Promise<void> {
    return this.run(
      'updateDefaultOff',
      { resourceType, resourceId, addressType, actorId },
      transaction,
      async () => {
        await this.executor(transaction)
          .update(addressAssociations)
          .set({ isDefault: false, updatedBy: actorId })
          .where(
            and(
              eq(addressAssociations.resourceType, resourceType),
              eq(addressAssociations.resourceId, resourceId),
              eq(addressAssociations.addressType, addressType),
              eq(addressAssociations.isDefault, true),
              isNull(addressAssociations.deletedAt),
            ),
          );
      },
    );
  }

  delete(id: number, actorId: number, transaction?: Transaction): Promise<boolean> {
    return this.run('delete', { id, actorId }, transaction, async () => {
      const [result] = await this.executor(transaction)
        .update(addressAssociations)
        .set(softDeleteValues(actorId))
        .where(and(eq(addressAssociations.id, id), isNull(addressAssociations.deletedAt)));
      return affectedRows(result) > 0;
    });
  }

  getById(id: number, transaction?: Transaction): Promise<AddressAssociationRow | undefined> {
    return this.run('getById', { id }, transaction, () =>
      this.getLive(eq(addressAssociations.id, id), transaction),
    );
  }

  getByResource(
    resourceType: ADDRESS_RESOURCE_TYPE,
    resourceId: number,
    transaction?: Transaction,
  ): Promise<AddressAssociationRow[]> {
    return this.run('getByResource', { resourceType, resourceId }, transaction, () =>
      this.executor(transaction)
        .select()
        .from(addressAssociations)
        .where(
          and(
            eq(addressAssociations.resourceType, resourceType),
            eq(addressAssociations.resourceId, resourceId),
            isNull(addressAssociations.deletedAt),
          ),
        ),
    );
  }

  getByAddressId(addressId: number, transaction?: Transaction): Promise<AddressAssociationRow[]> {
    return this.run('getByAddressId', { addressId }, transaction, () =>
      this.executor(transaction)
        .select()
        .from(addressAssociations)
        .where(
          and(eq(addressAssociations.addressId, addressId), isNull(addressAssociations.deletedAt)),
        ),
    );
  }

  private async getLive(
    where: SQL | undefined,
    transaction?: Transaction,
  ): Promise<AddressAssociationRow | undefined> {
    const [row] = await this.executor(transaction)
      .select()
      .from(addressAssociations)
      .where(and(where, isNull(addressAssociations.deletedAt)))
      .limit(1);
    return row;
  }
}
