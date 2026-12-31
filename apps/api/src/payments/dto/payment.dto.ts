import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { PAYMENT_STATUS } from '@datastore';
import { BigIntString } from '@utility/bigint';
import { PAYMENT_LIST_LIMIT } from '../enums/payments.enum';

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

  @ApiProperty({ description: 'Lets the form offer to save a new card for next time.' })
  customerSessionSecret!: string;
}

export class SavedMethodResponseDto {
  @ApiProperty({ description: 'Pay with it by giving this to the payment form.' }) id!: string;
  @ApiProperty({ example: 'visa' }) brand!: string;
  @ApiProperty({ example: '4242' }) last4!: string;
  @ApiProperty() expiryMonth!: number;
  @ApiProperty() expiryYear!: number;
}

export class SavedMethodsResponseDto {
  @ApiProperty({ type: SavedMethodResponseDto, isArray: true }) items!: SavedMethodResponseDto[];
}

export class ListPaymentsQueryDto {
  @ApiPropertyOptional({ default: PAYMENT_LIST_LIMIT.DEFAULT, maximum: PAYMENT_LIST_LIMIT.MAX })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(PAYMENT_LIST_LIMIT.MAX)
  limit?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number;
}

export class PaymentSummaryResponseDto extends PaymentResponseDto {
  @ApiProperty({ type: String, format: 'date-time' }) createdAt!: Date;
}

export class PaymentPageResponseDto {
  @ApiProperty({ type: PaymentSummaryResponseDto, isArray: true })
  items!: PaymentSummaryResponseDto[];
  @ApiProperty({ description: 'All your payments, not only this page.' }) total!: number;
  @ApiProperty() limit!: number;
  @ApiProperty() offset!: number;
}
