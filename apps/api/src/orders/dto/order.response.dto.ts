import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ORDER_STATUS } from '@datastore';
import { BigIntString } from '@utility/bigint';

export class OrderItemResponseDto {
  @BigIntString()
  productId!: number;

  @ApiPropertyOptional({ nullable: true, description: 'Null once the item is removed.' })
  name!: string | null;

  @ApiProperty({ example: 2 }) quantity!: number;

  @BigIntString()
  unitPrice!: number;
}

export class OrderSummaryResponseDto {
  @BigIntString()
  id!: number;

  @ApiProperty({ enum: ORDER_STATUS }) status!: ORDER_STATUS;

  @BigIntString()
  totalAmount!: number;

  @ApiProperty({ example: 'INR', description: 'ISO 4217 code; amounts are in its minor unit.' })
  currency!: string;

  @ApiProperty({ type: String, format: 'date-time' }) createdAt!: Date;
}

export class OrderResponseDto extends OrderSummaryResponseDto {
  @ApiProperty({ type: OrderItemResponseDto, isArray: true }) items!: OrderItemResponseDto[];
}

export class OrderPageResponseDto {
  @ApiProperty({ type: OrderSummaryResponseDto, isArray: true }) items!: OrderSummaryResponseDto[];
  @ApiProperty({ description: 'All your orders, not only this page.' }) total!: number;
  @ApiProperty() limit!: number;
  @ApiProperty() offset!: number;
}
