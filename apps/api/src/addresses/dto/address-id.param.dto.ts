import { BigIntString } from '@utility/bigint';

export class AddressIdParamDto {
  @BigIntString()
  id!: number;
}
