import { Body, Controller, Get, Headers, Param, Post, Query } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { DomainError, ERROR_CODE } from '@utility/errors';
import { HTTP_HEADER } from '@utility/http';
import { added, AddResponseDto } from '@utility/response';
import { COOKIE_NAME } from '../users/enums/auth.enum';
import { CurrentUser } from '../users/decorators/current-user.decorator';
import type { SessionUser } from '../users/interfaces/users.interface';
import { AddOrderRequestDto } from './dto/add-order.request.dto';
import { OrderIdParamDto } from './dto/order-id.param.dto';
import { ListOrdersQueryDto } from './dto/list-orders.query.dto';
import { OrderPageResponseDto, OrderResponseDto } from './dto/order.response.dto';
import { ORDER_LIMIT, ORDER_ROUTE } from './enums/orders.enum';
import { OrdersService } from './orders.service';

const IDEMPOTENCY_KEY_PATTERN = new RegExp(
  `^[A-Za-z0-9._:-]{1,${ORDER_LIMIT.MAX_IDEMPOTENCY_KEY_LENGTH}}$`,
);

function requireIdempotencyKey(value: string | undefined): string {
  if (!value || !IDEMPOTENCY_KEY_PATTERN.test(value)) {
    const message =
      'Idempotency-Key header is required: letters, digits, dot, colon, dash, underscore';
    throw new DomainError(ERROR_CODE.VALIDATION_FAILED, message, [
      { field: HTTP_HEADER.IDEMPOTENCY_KEY, message },
    ]);
  }
  return value;
}

@ApiTags('orders')
@ApiCookieAuth(COOKIE_NAME.ACCESS_TOKEN)
@Controller(ORDER_ROUTE.BASE)
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post()
  @ApiOperation({ summary: 'Place an order; it is processed in the background' })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    description: 'A new value per order, such as a UUID. Repeat it when retrying.',
  })
  @ApiCreatedResponse({ type: AddResponseDto })
  async add(
    @CurrentUser() user: SessionUser,
    @Headers(HTTP_HEADER.IDEMPOTENCY_KEY) key: string | undefined,
    @Body() body: AddOrderRequestDto,
  ): Promise<AddResponseDto> {
    return added(await this.orders.add(user.identityId, requireIdempotencyKey(key), body));
  }

  @Get()
  @ApiOperation({ summary: 'Your orders, newest first' })
  @ApiOkResponse({ type: OrderPageResponseDto })
  list(
    @CurrentUser() user: SessionUser,
    @Query() { limit, offset }: ListOrdersQueryDto,
  ): Promise<OrderPageResponseDto> {
    return this.orders.list(user.identityId, limit, offset);
  }

  @Get(':id')
  @ApiOperation({ summary: 'One of your orders, with its status' })
  @ApiOkResponse({ type: OrderResponseDto })
  get(
    @CurrentUser() user: SessionUser,
    @Param() { id }: OrderIdParamDto,
  ): Promise<OrderResponseDto> {
    return this.orders.get(id, user.identityId);
  }
}
