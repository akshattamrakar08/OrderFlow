import { BigIntString } from '@utility/bigint';

export class OrderIdParamDto {
  @BigIntString()
  id!: number;
}
