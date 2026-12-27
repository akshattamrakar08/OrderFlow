import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  added,
  AddResponseDto,
  deleted,
  DeleteResponseDto,
  updated,
  UpdateResponseDto,
} from '@utility/response';
import { COOKIE_NAME } from '../users/enums/auth.enum';
import { CurrentUser } from '../users/decorators/current-user.decorator';
import type { SessionUser } from '../users/interfaces/users.interface';
import { AddInventoryRequestDto } from './dto/add-inventory.request.dto';
import { InventoryIdParamDto } from './dto/inventory-id.param.dto';
import { InventoryPageResponseDto, InventoryResponseDto } from './dto/inventory.response.dto';
import { UpdateInventoryRequestDto } from './dto/update-inventory.request.dto';
import { ListInventoryQueryDto } from './dto/list-inventory.query.dto';
import { INVENTORY_ROUTE } from './enums/inventory.enum';
import type { InventoryPage } from './interfaces/inventory.interface';
import { InventoryService } from './inventory.service';

@ApiTags('inventory')
@ApiCookieAuth(COOKIE_NAME.ACCESS_TOKEN)
@Controller(INVENTORY_ROUTE.BASE)
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Post()
  @ApiOperation({ summary: 'Add an item with its quantity' })
  @ApiCreatedResponse({ type: AddResponseDto })
  async add(
    @CurrentUser() user: SessionUser,
    @Body() body: AddInventoryRequestDto,
  ): Promise<AddResponseDto> {
    return added(await this.inventory.add(user.identityId, body));
  }

  @Get()
  @ApiOperation({ summary: 'List items, newest first' })
  @ApiOkResponse({ type: InventoryPageResponseDto })
  list(@Query() { limit, offset }: ListInventoryQueryDto): Promise<InventoryPage> {
    return this.inventory.list(limit, offset);
  }

  @Get(':id')
  @ApiOperation({ summary: 'One item with its stock details' })
  @ApiOkResponse({ type: InventoryResponseDto })
  get(@Param() { id }: InventoryIdParamDto): Promise<InventoryResponseDto> {
    return this.inventory.get(id);
  }

  @Post(`${INVENTORY_ROUTE.UPDATE}/:id`)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Change an item; the quantity cannot go below the reserved units' })
  @ApiOkResponse({ type: UpdateResponseDto })
  async update(
    @CurrentUser() user: SessionUser,
    @Param() { id }: InventoryIdParamDto,
    @Body() body: UpdateInventoryRequestDto,
  ): Promise<UpdateResponseDto> {
    await this.inventory.update(id, user.identityId, body);
    return updated();
  }

  @Post(`${INVENTORY_ROUTE.DELETE}/:id`)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remove an item (a soft delete)' })
  @ApiOkResponse({ type: DeleteResponseDto })
  async delete(
    @CurrentUser() user: SessionUser,
    @Param() { id }: InventoryIdParamDto,
  ): Promise<DeleteResponseDto> {
    await this.inventory.delete(id, user.identityId);
    return deleted();
  }
}
