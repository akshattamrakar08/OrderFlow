import { BigIntString } from '@utility/bigint';

export class InventoryIdParamDto {
  @BigIntString()
  id!: number;
}
