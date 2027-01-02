import { Controller, Param, Post } from '@nestjs/common';
import { ApiCookieAuth, ApiCreatedResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UpdateResponseDto, updated } from '@utility/response';
import { OrderPaymentParamDto } from '../payments/dto/payment.dto';
import { CurrentUser } from '../users/decorators/current-user.decorator';
import { COOKIE_NAME } from '../users/enums/auth.enum';
import type { SessionUser } from '../users/interfaces/users.interface';
import { WORKFLOW_ROUTE } from './enums/workflow.enum';
import { WorkflowService } from './workflow.service';

@ApiTags('orders')
@ApiCookieAuth(COOKIE_NAME.ACCESS_TOKEN)
@Controller(WORKFLOW_ROUTE.ORDERS)
export class WorkflowController {
  constructor(private readonly workflow: WorkflowService) {}

  @Post(WORKFLOW_ROUTE.ATTEMPT_PAYMENT)
  @ApiOperation({
    summary: 'Hold the stock before paying',
    description:
      'Call it when the customer presses the final Pay button, before the payment provider. ' +
      'Success means the stock is held and payment may go on. 409 means the stock is gone: the order ' +
      'is cancelled and nothing must be charged. Repeating it while the hold stands is safe.',
  })
  @ApiCreatedResponse({ type: UpdateResponseDto })
  async attempt(
    @CurrentUser() user: SessionUser,
    @Param() { orderId }: OrderPaymentParamDto,
  ): Promise<UpdateResponseDto> {
    await this.workflow.attemptPayment(user.identityId, orderId);
    return updated();
  }
}
