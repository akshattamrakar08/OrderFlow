import { ApiProperty } from '@nestjs/swagger';
import { ORDER_STATUS } from '@datastore';
import { BigIntString } from '@utility/bigint';

export class OrderItemResponseDto {
  @BigIntString()
  productId!: number;

  @ApiProperty({ example: 2 }) quantity!: number;

  @BigIntString()
  unitPrice!: number;
}

export class OrderResponseDto {
  @BigIntString()
  id!: number;

  @ApiProperty({ enum: ORDER_STATUS }) status!: ORDER_STATUS;

  @BigIntString()
  totalAmount!: number;

  @ApiProperty({ type: OrderItemResponseDto, isArray: true }) items!: OrderItemResponseDto[];
  @ApiProperty({ type: String, format: 'date-time' }) createdAt!: Date;
}
