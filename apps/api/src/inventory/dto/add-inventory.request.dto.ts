import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { INVENTORY_QUANTITY_LIMIT } from '../enums/inventory.enum';

const SKU_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

export class AddInventoryRequestDto {
  @ApiProperty({ example: 'TSHIRT-BLK-M', description: 'Letters, digits, dot, dash, underscore.' })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(64)
  @Matches(SKU_PATTERN, { message: 'sku can only use letters, digits, dot, dash and underscore' })
  sku!: string;

  @ApiProperty({ example: 'Black T-shirt, medium' })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name!: string;

  @ApiPropertyOptional({ example: '100% cotton' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiProperty({ example: 25, description: 'Units on hand.' })
  @IsInt()
  @Min(0)
  @Max(INVENTORY_QUANTITY_LIMIT.MAX)
  quantity!: number;
}
