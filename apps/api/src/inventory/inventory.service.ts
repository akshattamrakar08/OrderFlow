import { Inject, Injectable } from '@nestjs/common';
import type { DatabaseConnection, InventoryRow } from '@datastore';
import { DatabaseError } from '@datastore';
import { DomainError, ERROR_CODE } from '@utility/errors';
import { DATASTORE_TOKEN } from '../datastore/enums/datastore.enum';
import type { AddInventoryRequestDto } from './dto/add-inventory.request.dto';
import type { UpdateInventoryRequestDto } from './dto/update-inventory.request.dto';
import { InventoryResponseDto } from './dto/inventory.response.dto';
import { INVENTORY_LIST_LIMIT } from './enums/inventory.enum';
import type { InventoryPage } from './interfaces/inventory.interface';

function toResponse(row: InventoryRow): InventoryResponseDto {
  return Object.assign(new InventoryResponseDto(), {
    id: row.id,
    sku: row.sku,
    name: row.name,
    description: row.description,
    unitPrice: row.unitPrice,
    quantity: row.quantity,
    available: row.available,
    reserved: row.reserved,
    createdAt: row.createdAt,
  });
}

@Injectable()
export class InventoryService {
  constructor(@Inject(DATASTORE_TOKEN.DATABASE) private readonly database: DatabaseConnection) {}

  async add(actorId: number, request: AddInventoryRequestDto): Promise<number> {
    const { inventory } = this.database.dao;
    if (await inventory.getBySku(request.sku)) {
      throw skuTaken();
    }
    try {
      const row = await inventory.add({
        sku: request.sku,
        name: request.name,
        description: request.description,
        unitPrice: request.unitPrice,
        quantity: request.quantity,
        available: request.quantity,
        reserved: 0,
        createdBy: actorId,
        updatedBy: actorId,
      });
      return row.id;
    } catch (error) {
      if (error instanceof DatabaseError && error.code === ERROR_CODE.DATABASE_DUPLICATE_ENTRY) {
        throw skuTaken();
      }
      throw error;
    }
  }

  async list(limit: number = INVENTORY_LIST_LIMIT.DEFAULT, offset = 0): Promise<InventoryPage> {
    const { inventory } = this.database.dao;
    const [rows, total] = await Promise.all([inventory.getAll(limit, offset), inventory.count()]);
    return { items: rows.map(toResponse), total, limit, offset };
  }

  async get(id: number): Promise<InventoryResponseDto> {
    return toResponse(await this.getOrFail(id));
  }

  async update(id: number, actorId: number, request: UpdateInventoryRequestDto): Promise<void> {
    const { inventory } = this.database.dao;
    const item = await this.getOrFail(id);
    if (request.quantity !== undefined && request.quantity < item.reserved) {
      throw quantityBelowReserved();
    }
    if (request.sku !== undefined && request.sku !== item.sku) {
      const owner = await inventory.getBySku(request.sku);
      if (owner && owner.id !== id) {
        throw skuTaken();
      }
    }

    const details = {
      ...(request.sku !== undefined && { sku: request.sku }),
      ...(request.name !== undefined && { name: request.name }),
      ...(request.description !== undefined && { description: request.description || null }),
      ...(request.unitPrice !== undefined && { unitPrice: request.unitPrice }),
    };
    await this.database.runInTransaction(async (transaction) => {
      try {
        if (Object.keys(details).length > 0) {
          await inventory.update(id, details, actorId, transaction);
        }
      } catch (error) {
        if (error instanceof DatabaseError && error.code === ERROR_CODE.DATABASE_DUPLICATE_ENTRY) {
          throw skuTaken();
        }
        throw error;
      }
      if (request.quantity !== undefined) {
        const changed = await inventory.updateQuantity(id, request.quantity, actorId, transaction);
        if (!changed) {
          throw quantityBelowReserved();
        }
      }
    });
  }

  async delete(id: number, actorId: number): Promise<void> {
    const item = await this.getOrFail(id);
    if (item.reserved > 0) {
      throw new DomainError(ERROR_CODE.INVENTORY_HAS_RESERVED_STOCK, 'Units are reserved');
    }
    await this.database.dao.inventory.delete(id, actorId);
  }

  private async getOrFail(id: number): Promise<InventoryRow> {
    const item = await this.database.dao.inventory.getById(id);
    if (!item) {
      throw new DomainError(ERROR_CODE.INVENTORY_NOT_FOUND, 'Item not found');
    }
    return item;
  }
}

function quantityBelowReserved(): DomainError {
  return new DomainError(ERROR_CODE.INVENTORY_QUANTITY_BELOW_RESERVED, 'Quantity below reserved');
}

function skuTaken(): DomainError {
  return new DomainError(ERROR_CODE.INVENTORY_SKU_TAKEN, 'SKU already in use');
}
