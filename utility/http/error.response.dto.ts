import { ApiProperty } from '@nestjs/swagger';
import { ERROR_CODE, ErrorDetail, SystemError } from '../errors';

export class ErrorDetailDto implements ErrorDetail {
  @ApiProperty({ required: false, example: 'quantity' })
  field?: string;

  @ApiProperty({ example: 'quantity must be a positive number' })
  message!: string;
}

export class SystemErrorDto implements SystemError {
  @ApiProperty({
    enum: ERROR_CODE,
    enumName: 'ErrorCode',
    description: 'Stable error number. Clients choose their text from it.',
    example: ERROR_CODE.NOT_FOUND,
  })
  code!: ERROR_CODE;

  @ApiProperty({ example: 404, description: 'The HTTP status of the failure.' })
  status!: number;

  @ApiProperty({ example: 'Order not found' })
  message!: string;

  @ApiProperty({
    required: false,
    type: [ErrorDetailDto],
    description: 'One entry per problem, for example one per invalid field.',
  })
  details?: ErrorDetailDto[];

  @ApiProperty({
    required: false,
    description: 'OpenTelemetry trace id of the failed request; find it in the logs.',
    example: '4bf92f3577b34da6a3ce929d0e0e4736',
  })
  traceId?: string;
}
