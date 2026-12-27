import { PartialType } from '@nestjs/swagger';
import { AddInventoryRequestDto } from './add-inventory.request.dto';

export class UpdateInventoryRequestDto extends PartialType(AddInventoryRequestDto) {}
