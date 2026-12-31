import { Controller, Headers, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { DomainError, ERROR_CODE } from '@utility/errors';
import type { Request } from 'express';
import { PAYMENT_HEADER, PAYMENT_ROUTE } from './enums/payments.enum';
import { PaymentsService } from './payments.service';

/** Called by the provider, not by a user: the signature is the proof, so the route is public. */
@ApiExcludeController()
@Controller(`${PAYMENT_ROUTE.BASE}/${PAYMENT_ROUTE.WEBHOOKS}`)
export class PaymentWebhooksController {
  constructor(private readonly payments: PaymentsService) {}

  @Post(PAYMENT_ROUTE.STRIPE_WEBHOOK)
  @HttpCode(HttpStatus.OK)
  async stripe(
    @Req() request: RawBodyRequest<Request>,
    @Headers(PAYMENT_HEADER.STRIPE_SIGNATURE) signature: string | undefined,
  ): Promise<{ received: true }> {
    if (!request.rawBody || !signature) {
      throw new DomainError(ERROR_CODE.PAYMENT_WEBHOOK_INVALID, 'Body or signature missing');
    }
    await this.payments.handleWebhook(request.rawBody, signature);
    return { received: true };
  }
}
