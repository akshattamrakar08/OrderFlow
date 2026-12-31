import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BigIntString } from '@utility/bigint';

export class InventoryResponseDto {
  @BigIntString()
  id!: number;

  @ApiProperty({ example: 'TSHIRT-BLK-M' }) sku!: string;
  @ApiProperty() name!: string;
  @ApiPropertyOptional({ nullable: true }) description!: string | null;
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '1999',
    description: 'Minor currency units.',
  })
  @BigIntString()
  unitPrice!: number | null;

  @ApiProperty({ example: 'INR', description: 'ISO 4217 code of the price.' }) currency!: string;

  @ApiProperty({ description: 'Units on hand: available plus reserved.' }) quantity!: number;
  @ApiProperty({ description: 'Units that can still be sold.' }) available!: number;
  @ApiProperty({ description: 'Units held for orders in progress.' }) reserved!: number;
  @ApiProperty({ type: String, format: 'date-time' }) createdAt!: Date;
}

export class InventoryPageResponseDto {
  @ApiProperty({ type: InventoryResponseDto, isArray: true }) items!: InventoryResponseDto[];
  @ApiProperty({ description: 'All live items, not only this page.' }) total!: number;
  @ApiProperty() limit!: number;
  @ApiProperty() offset!: number;
}
