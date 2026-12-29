import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { ORDER_LIST_LIMIT } from '../enums/orders.enum';

export class ListOrdersQueryDto {
  @ApiPropertyOptional({ default: ORDER_LIST_LIMIT.DEFAULT, maximum: ORDER_LIST_LIMIT.MAX })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(ORDER_LIST_LIMIT.MAX)
  limit?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number;
}
