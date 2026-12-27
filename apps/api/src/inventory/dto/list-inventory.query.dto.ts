import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { INVENTORY_LIST_LIMIT } from '../enums/inventory.enum';

export class ListInventoryQueryDto {
  @ApiPropertyOptional({
    default: INVENTORY_LIST_LIMIT.DEFAULT,
    maximum: INVENTORY_LIST_LIMIT.MAX,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(INVENTORY_LIST_LIMIT.MAX)
  limit?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number;
}
