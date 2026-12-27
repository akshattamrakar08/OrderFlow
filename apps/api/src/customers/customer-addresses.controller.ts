import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ADDRESS_RESOURCE_TYPE } from '@datastore';
import {
  added,
  AddResponseDto,
  deleted,
  DeleteResponseDto,
  updated,
  UpdateResponseDto,
} from '@utility/response';
import { AddressesService } from '../addresses/addresses.service';
import { AddAddressRequestDto } from '../addresses/dto/add-address.request.dto';
import { AddressIdParamDto } from '../addresses/dto/address-id.param.dto';
import { AddressResponseDto } from '../addresses/dto/address.response.dto';
import { UpdateAddressRequestDto } from '../addresses/dto/update-address.request.dto';
import type { AddressOwner } from '../addresses/interfaces/addresses.interface';
import { COOKIE_NAME } from '../users/enums/auth.enum';
import { CurrentCustomer } from './decorators/current-customer.decorator';
import { CUSTOMER_ROUTE } from './enums/customers.enum';
import type { AuthenticatedCustomer } from './interfaces/customers.interface';

function ownerOf(customer: AuthenticatedCustomer): AddressOwner {
  return {
    resourceType: ADDRESS_RESOURCE_TYPE.CUSTOMER,
    resourceId: customer.customerId,
    actorId: customer.identityId,
  };
}

@ApiTags('customer addresses')
@ApiCookieAuth(COOKIE_NAME.ACCESS_TOKEN)
@Controller(`${CUSTOMER_ROUTE.BASE}/${CUSTOMER_ROUTE.ME}/${CUSTOMER_ROUTE.ADDRESSES}`)
export class CustomerAddressesController {
  constructor(private readonly addresses: AddressesService) {}

  @Post()
  @ApiOperation({ summary: 'Save an address' })
  @ApiCreatedResponse({ type: AddResponseDto })
  async add(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Body() body: AddAddressRequestDto,
  ): Promise<AddResponseDto> {
    return added(await this.addresses.add(ownerOf(customer), body));
  }

  @Get()
  @ApiOperation({ summary: 'List saved addresses, the defaults first' })
  @ApiOkResponse({ type: AddressResponseDto, isArray: true })
  list(@CurrentCustomer() customer: AuthenticatedCustomer): Promise<AddressResponseDto[]> {
    return this.addresses.list(ownerOf(customer));
  }

  @Get(':id')
  @ApiOperation({ summary: 'One saved address' })
  @ApiOkResponse({ type: AddressResponseDto })
  get(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Param() { id }: AddressIdParamDto,
  ): Promise<AddressResponseDto> {
    return this.addresses.get(ownerOf(customer), id);
  }

  @Post(`${CUSTOMER_ROUTE.UPDATE}/:id`)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Change a saved address' })
  @ApiOkResponse({ type: UpdateResponseDto })
  async update(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Param() { id }: AddressIdParamDto,
    @Body() body: UpdateAddressRequestDto,
  ): Promise<UpdateResponseDto> {
    await this.addresses.update(ownerOf(customer), id, body);
    return updated();
  }

  @Post(`${CUSTOMER_ROUTE.DELETE}/:id`)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete a saved address (a soft delete)' })
  @ApiOkResponse({ type: DeleteResponseDto })
  async delete(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @Param() { id }: AddressIdParamDto,
  ): Promise<DeleteResponseDto> {
    await this.addresses.delete(ownerOf(customer), id);
    return deleted();
  }
}
