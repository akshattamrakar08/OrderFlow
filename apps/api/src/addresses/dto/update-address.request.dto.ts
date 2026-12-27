import { PartialType } from '@nestjs/swagger';
import { AddAddressRequestDto } from './add-address.request.dto';

export class UpdateAddressRequestDto extends PartialType(AddAddressRequestDto) {}
