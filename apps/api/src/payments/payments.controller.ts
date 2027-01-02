import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { COOKIE_NAME } from '../users/enums/auth.enum';
import { CurrentUser } from '../users/decorators/current-user.decorator';
import type { SessionUser } from '../users/interfaces/users.interface';
import {
  ListPaymentsQueryDto,
  OrderPaymentParamDto,
  PaymentPageResponseDto,
  SavedMethodsResponseDto,
  PaymentResponseDto,
  StartPaymentRequestDto,
  StartPaymentResponseDto,
} from './dto/payment.dto';
import { PAYMENT_ROUTE } from './enums/payments.enum';
import { PaymentsService } from './payments.service';

@ApiTags('payments')
@ApiCookieAuth(COOKIE_NAME.ACCESS_TOKEN)
@Controller(PAYMENT_ROUTE.BASE)
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Post()
  @ApiOperation({
    summary: 'Start paying for one of your orders',
    description:
      'Holds the order stock until `expiresAt` and returns what the payment form needs. ' +
      'Repeating it returns the same payment while its time has not run out.',
  })
  @ApiCreatedResponse({ type: StartPaymentResponseDto })
  start(
    @CurrentUser() user: SessionUser,
    @Body() { orderId }: StartPaymentRequestDto,
  ): Promise<StartPaymentResponseDto> {
    return this.payments.start(user.identityId, orderId);
  }

  @Get()
  @ApiOperation({ summary: 'Your payments, newest first' })
  @ApiOkResponse({ type: PaymentPageResponseDto })
  list(
    @CurrentUser() user: SessionUser,
    @Query() { limit, offset }: ListPaymentsQueryDto,
  ): Promise<PaymentPageResponseDto> {
    return this.payments.list(user.identityId, limit, offset);
  }

  @Get(PAYMENT_ROUTE.METHODS)
  @ApiOperation({
    summary: 'Your saved cards',
    description: 'Only what identifies a card (brand, last four digits, expiry), never the number.',
  })
  @ApiOkResponse({ type: SavedMethodsResponseDto })
  methods(@CurrentUser() user: SessionUser): Promise<SavedMethodsResponseDto> {
    return this.payments.listMethods(user.identityId);
  }

  @Get(`${PAYMENT_ROUTE.ORDER}/:orderId`)
  @ApiOperation({ summary: 'The payment of one of your orders and its status' })
  @ApiOkResponse({ type: PaymentResponseDto })
  get(
    @CurrentUser() user: SessionUser,
    @Param() { orderId }: OrderPaymentParamDto,
  ): Promise<PaymentResponseDto> {
    return this.payments.getForOrder(user.identityId, orderId);
  }
}
