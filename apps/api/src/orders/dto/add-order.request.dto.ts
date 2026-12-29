import { ApiProperty } from '@nestjs/swagger';
import { BigIntString } from '@utility/bigint';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsInt,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { ORDER_LIMIT } from '../enums/orders.enum';

export class AddOrderItemRequestDto {
  @BigIntString()
  productId!: number;

  @ApiProperty({ example: 2, minimum: 1, maximum: ORDER_LIMIT.MAX_QUANTITY })
  @IsInt()
  @Min(1)
  @Max(ORDER_LIMIT.MAX_QUANTITY)
  quantity!: number;
}

export class AddOrderRequestDto {
  @ApiProperty({ type: AddOrderItemRequestDto, isArray: true })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(ORDER_LIMIT.MAX_ITEMS)
  @ArrayUnique((item: AddOrderItemRequestDto) => item?.productId, {
    message: 'each product can appear only once',
  })
  @ValidateNested({ each: true })
  @Type(() => AddOrderItemRequestDto)
  items!: AddOrderItemRequestDto[];
}
