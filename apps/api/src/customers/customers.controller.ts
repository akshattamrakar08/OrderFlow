import { Body, Controller, Get, HttpCode, HttpStatus, Post, Res } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import {
  added,
  AddResponseDto,
  deleted,
  DeleteResponseDto,
  updated,
  UpdateResponseDto,
} from '@utility/response';
import { COOKIE_NAME } from '../users/enums/auth.enum';
import { SessionCookies } from '../users/session-cookies.service';
import { CurrentCustomer } from './decorators/current-customer.decorator';
import type { AuthenticatedCustomer } from './interfaces/customers.interface';
import { CustomersService } from './customers.service';
import { ConfirmCustomerRequestDto } from './dto/confirm-customer.request.dto';
import { CustomerResponseDto } from './dto/customer.response.dto';
import { RegisterCustomerRequestDto } from './dto/register-customer.request.dto';
import { ResendConfirmationRequestDto } from './dto/resend-confirmation.request.dto';
import { UpdateCustomerRequestDto } from './dto/update-customer.request.dto';
import { CUSTOMER_ROUTE } from './enums/customers.enum';

@ApiTags('customers')
@Controller(CUSTOMER_ROUTE.BASE)
export class CustomersController {
  constructor(
    private readonly customersService: CustomersService,
    private readonly cookies: SessionCookies,
  ) {}

  @Post(CUSTOMER_ROUTE.REGISTER)
  @ApiOperation({ summary: 'Onboard a customer with an email (and optionally a phone number)' })
  @ApiCreatedResponse({ type: AddResponseDto })
  async register(@Body() body: RegisterCustomerRequestDto): Promise<AddResponseDto> {
    return added(await this.customersService.register(body));
  }

  @Post(CUSTOMER_ROUTE.CONFIRM)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Confirm a registration with the code that was sent' })
  @ApiNoContentResponse()
  confirm(@Body() body: ConfirmCustomerRequestDto): Promise<void> {
    return this.customersService.confirm(body);
  }

  @Post(CUSTOMER_ROUTE.RESEND_CONFIRMATION)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Send a new confirmation code' })
  @ApiNoContentResponse()
  resendConfirmation(@Body() body: ResendConfirmationRequestDto): Promise<void> {
    return this.customersService.resendConfirmation(body);
  }

  @Get(CUSTOMER_ROUTE.ME)
  @ApiCookieAuth(COOKIE_NAME.ACCESS_TOKEN)
  @ApiOperation({ summary: 'The signed-in customer' })
  @ApiOkResponse({ type: CustomerResponseDto })
  get(@CurrentCustomer() customer: AuthenticatedCustomer): Promise<CustomerResponseDto> {
    return this.customersService.get(customer);
  }

  @Post(`${CUSTOMER_ROUTE.ME}/${CUSTOMER_ROUTE.UPDATE}`)
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth(COOKIE_NAME.ACCESS_TOKEN)
  @ApiOperation({ summary: "Change the signed-in customer's details" })
  @ApiOkResponse({ type: UpdateResponseDto })
  async update(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Body() body: UpdateCustomerRequestDto,
  ): Promise<UpdateResponseDto> {
    await this.customersService.update(customer, body);
    return updated();
  }

  @Post(`${CUSTOMER_ROUTE.ME}/${CUSTOMER_ROUTE.DELETE}`)
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth(COOKIE_NAME.ACCESS_TOKEN)
  @ApiOperation({ summary: 'Delete the signed-in customer (a soft delete) and sign out' })
  @ApiOkResponse({ type: DeleteResponseDto })
  async delete(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Res({ passthrough: true }) response: Response,
  ): Promise<DeleteResponseDto> {
    await this.customersService.delete(customer);
    this.cookies.clear(response);
    return deleted();
  }
}
