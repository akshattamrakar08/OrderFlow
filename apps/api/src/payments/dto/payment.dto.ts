import { ApiProperty } from '@nestjs/swagger';
import { PAYMENT_STATUS } from '@datastore';
import { BigIntString } from '@utility/bigint';

export class StartPaymentRequestDto {
  @BigIntString()
  orderId!: number;
}

export class OrderPaymentParamDto {
  @BigIntString()
  orderId!: number;
}

export class PaymentResponseDto {
  @BigIntString()
  id!: number;

  @BigIntString()
  orderId!: number;

  @ApiProperty({ enum: PAYMENT_STATUS }) status!: PAYMENT_STATUS;

  @BigIntString()
  amount!: number;

  @ApiProperty({ example: 'INR' }) currency!: string;

  @ApiProperty({
    type: String,
    format: 'date-time',
    description: 'When the stock held for this payment is let go. Count down to this.',
  })
  expiresAt!: Date;
}

export class StartPaymentResponseDto extends PaymentResponseDto {
  @ApiProperty({ description: 'Give this to the payment form in the browser.' })
  clientSecret!: string;

  @ApiProperty({ description: 'The provider key the browser may use; it is not a secret.' })
  publishableKey!: string;
}
